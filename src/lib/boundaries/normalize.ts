/**
 * Clean-up steps applied to raw boundary geometry before any measurement. Positions are
 * [longitude, latitude] in degrees. See DECISIONS.md ("Boundary data") for the reasoning.
 */
import type { MultiPolygon, Polygon, Position } from 'geojson'

/** Treat every state as a MultiPolygon so downstream code has one shape to handle. */
export function toMultiPolygon(geometry: Polygon | MultiPolygon): MultiPolygon {
  return geometry.type === 'Polygon'
    ? { type: 'MultiPolygon', coordinates: [geometry.coordinates] }
    : geometry
}

function mapPositions(g: MultiPolygon, fn: (p: Position) => Position): MultiPolygon {
  return {
    type: 'MultiPolygon',
    coordinates: g.coordinates.map((poly) => poly.map((ring) => ring.map(fn))),
  }
}

export function longitudeRange(g: MultiPolygon): [min: number, max: number] {
  let min = Infinity
  let max = -Infinity
  for (const poly of g.coordinates)
    for (const ring of poly)
      for (const [lon] of ring) {
        if (lon! < min) min = lon!
        if (lon! > max) max = lon!
      }
  return [min, max]
}

/**
 * If a shape straddles the antimeridian (longitudes spanning more than 180°), shift the eastern
 * longitudes down by 360° so the shape is contiguous, e.g. Alaska's western Aleutians at +179°
 * become −181°. No-op for every other state.
 *
 * Longitudes outside [−180, 180] are fine for spherical math (they're just angles), and keep
 * lat/long bounding boxes meaningful.
 */
export function unwrapLongitudes(g: MultiPolygon): MultiPolygon {
  const [min, max] = longitudeRange(g)
  if (max - min <= 180) return g
  return mapPositions(g, ([lon, lat, ...rest]) => [lon! > 0 ? lon! - 360 : lon!, lat!, ...rest])
}

/**
 * Insert points so no edge spans more than `maxStep` degrees of longitude or latitude.
 *
 * Census edges are straight lines in lat/long (e.g. the 49th parallel), while d3-geo treats every
 * edge as a great-circle arc. On a long east–west edge the two differ (≈50 m for the longest
 * 1:500k edge). Interpolating in lat/long first makes both readings agree to within ≈0.3 m at
 * 0.05°.
 */
export function densify(g: MultiPolygon, maxStep: number): MultiPolygon {
  return {
    type: 'MultiPolygon',
    coordinates: g.coordinates.map((poly) =>
      poly.map((ring) => {
        const out: Position[] = []
        for (let i = 0; i < ring.length - 1; i++) {
          const [x0, y0] = ring[i] as [number, number]
          const [x1, y1] = ring[i + 1] as [number, number]
          const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / maxStep)
          out.push([x0, y0])
          for (let k = 1; k < n; k++) out.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n])
        }
        out.push(ring[ring.length - 1]!.slice(0, 2))
        return out
      }),
    ),
  }
}

/** Twice the signed planar area of a ring in lon/lat space; positive = counter-clockwise. */
export function signedArea2(ring: Position[]): number {
  let s = 0
  for (let i = 0; i < ring.length - 1; i++) {
    const [x0, y0] = ring[i] as [number, number]
    const [x1, y1] = ring[i + 1] as [number, number]
    s += x0 * y1 - x1 * y0
  }
  return s
}

/**
 * Orient rings the way d3-geo expects: exterior rings clockwise, holes counter-clockwise (viewed
 * with north up). This is the opposite of the GeoJSON RFC 7946 convention, and getting it wrong
 * makes d3 treat a state as "the whole globe except the state".
 *
 * Uses planar orientation in lon/lat, which is reliable for shapes that don't contain a pole.
 */
export function rewindForD3(g: MultiPolygon): MultiPolygon {
  return {
    type: 'MultiPolygon',
    coordinates: g.coordinates.map((poly) =>
      poly.map((ring, i) => {
        const wantClockwise = i === 0
        const isClockwise = signedArea2(ring) < 0
        return isClockwise === wantClockwise ? ring : [...ring].reverse()
      }),
    ),
  }
}

export function countPositions(g: MultiPolygon): number {
  let n = 0
  for (const poly of g.coordinates) for (const ring of poly) n += ring.length
  return n
}
