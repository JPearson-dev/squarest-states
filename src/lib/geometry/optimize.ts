/**
 * Small numerical minimizers for the box searches: a coarse grid to find the right region, then
 * local refinement. The objectives (box areas) are continuous but have kinks where the points
 * touching the box change, so these avoid derivatives.
 */

/** Golden-section search for a minimum of `f` on [lo, hi]. */
export function golden(f: (x: number) => number, lo: number, hi: number, iterations = 40) {
  const g = (Math.sqrt(5) - 1) / 2
  let a = hi - g * (hi - lo)
  let b = lo + g * (hi - lo)
  let fa = f(a)
  let fb = f(b)
  for (let k = 0; k < iterations; k++) {
    if (fa < fb) {
      hi = b
      b = a
      fb = fa
      a = hi - g * (hi - lo)
      fa = f(a)
    } else {
      lo = a
      a = b
      fa = fb
      b = lo + g * (hi - lo)
      fb = f(b)
    }
  }
  return fa < fb ? { x: a, value: fa } : { x: b, value: fb }
}

/** `f` on `steps` evenly spaced points of [lo, hi), then refined around the best. */
export function gridGolden(f: (x: number) => number, lo: number, hi: number, steps: number) {
  const step = (hi - lo) / steps
  let best = { x: lo, value: f(lo) }
  for (let i = 1; i < steps; i++) {
    const x = lo + i * step
    const value = f(x)
    if (value < best.value) best = { x, value }
  }
  const refined = golden(f, best.x - step, best.x + step)
  return refined.value < best.value ? refined : best
}

/** Nelder–Mead in two dimensions, from `start` with an initial simplex of size `scale`. */
export function nelderMead(
  f: (x: number, y: number) => number,
  start: [number, number],
  scale: [number, number],
  iterations = 150,
  tolerance = 1e-8,
): { x: [number, number]; value: number } {
  type P = { x: [number, number]; value: number }
  const at = (x: [number, number]): P => ({ x, value: f(x[0], x[1]) })
  const s: P[] = [
    at(start),
    at([start[0] + scale[0], start[1]]),
    at([start[0], start[1] + scale[1]]),
  ]
  const comb = (a: P, b: P, t: number): [number, number] => [
    a.x[0] + t * (b.x[0] - a.x[0]),
    a.x[1] + t * (b.x[1] - a.x[1]),
  ]
  for (let k = 0; k < iterations; k++) {
    s.sort((a, b) => a.value - b.value)
    const [best, mid, worst] = s as [P, P, P]
    const size = Math.max(
      Math.abs(mid.x[0] - best.x[0]) + Math.abs(worst.x[0] - best.x[0]),
      Math.abs(mid.x[1] - best.x[1]) + Math.abs(worst.x[1] - best.x[1]),
    )
    if (size < tolerance) break
    const centroid: P = { x: comb(best, mid, 0.5), value: NaN }
    const reflected = at(comb(centroid, worst, -1))
    if (reflected.value < best.value) {
      const expanded = at(comb(centroid, worst, -2))
      s[2] = expanded.value < reflected.value ? expanded : reflected
    } else if (reflected.value < mid.value) {
      s[2] = reflected
    } else {
      const contracted = at(comb(centroid, worst, 0.5))
      if (contracted.value < worst.value) s[2] = contracted
      else {
        s[1] = at(comb(best, mid, 0.5))
        s[2] = at(comb(best, worst, 0.5))
      }
    }
  }
  s.sort((a, b) => a.value - b.value)
  return s[0]!
}

/**
 * Minimize `f` over a 2D box: a grid of `nx` × `ny` points, then Nelder–Mead from the best few
 * grid points that are local minima (no lower neighbor), so the starts explore separate dips
 * rather than cells next to each other in one; if there are fewer such points, the best of the
 * rest that aren't next to a start. `refine`, if given, replaces `f` for the Nelder–Mead stage
 * (e.g. a more exact version).
 */
export function gridNelderMead(
  f: (x: number, y: number) => number,
  [x0, x1]: [number, number],
  [y0, y1]: [number, number],
  nx: number,
  ny: number,
  starts = 3,
  refine = f,
  tolerance = 1e-6,
): { x: [number, number]; value: number } {
  const dx = (x1 - x0) / nx
  const dy = (y1 - y0) / ny
  const grid: { x: [number, number]; value: number; i: number; j: number }[] = []
  const values: number[][] = []
  for (let i = 0; i < nx; i++) {
    values.push([])
    for (let j = 0; j < ny; j++) {
      const x: [number, number] = [x0 + (i + 0.5) * dx, y0 + (j + 0.5) * dy]
      const value = f(x[0], x[1])
      values[i]!.push(value)
      grid.push({ x, value, i, j })
    }
  }
  const neighbors = (i: number, j: number) =>
    [-1, 0, 1].flatMap((a) =>
      [-1, 0, 1]
        .filter((b) => (a || b) && i + a >= 0 && i + a < nx && j + b >= 0 && j + b < ny)
        .map((b) => [i + a, j + b] as const),
    )
  const isMinimum = (g: (typeof grid)[number]) =>
    neighbors(g.i, g.j).every(([a, b]) => values[a]![b]! >= g.value)
  grid.sort((a, b) => a.value - b.value)
  const chosen: typeof grid = []
  const near = (g: (typeof grid)[number]) =>
    chosen.some((c) => Math.abs(c.i - g.i) <= 1 && Math.abs(c.j - g.j) <= 1)
  // Minima first (tied neighbors in a flat dip count once), then the best of the rest.
  for (const pass of [isMinimum, () => true])
    for (const g of grid) {
      if (chosen.length >= starts) break
      if (pass(g) && !near(g)) chosen.push(g)
    }
  let best = { x: grid[0]!.x, value: refine === f ? grid[0]!.value : Infinity }
  for (const g of chosen) {
    if (!Number.isFinite(g.value)) continue
    const r = nelderMead(refine, g.x, [dx / 2, dy / 2], 100, tolerance)
    if (r.value < best.value) best = r
  }
  return best
}
