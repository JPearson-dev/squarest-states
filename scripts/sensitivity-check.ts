/**
 * Sensitivity check: does the boundary data's resolution change the rankings? Computes every
 * metric, under every combination of its options and the projections', from the Census 1:500k
 * file the site uses and from the simplified display outlines and the Census 1:5m and 1:20m files, and reports how far each state's rank
 * moves. Run with `npm run data:sensitivity > out.md` (under a minute).
 *
 * The 1:500k data is the committed `public/data/states-500k.topo.json`. The other two are
 * downloaded into `.cache/census/` (gitignored) and converted the same way as
 * `scripts/build-boundaries.mjs` does, without writing anything to `public/`.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import mapshaper from 'mapshaper'
import {
  CALCULATION_MAX_SEGMENT_DEGREES,
  parseBoundaries,
  type BoundaryTopology,
} from '../src/lib/boundaries'
import { MeasureCache } from '../src/lib/measure'
import { METRICS, availableOptions, computeMetric } from '../src/lib/metrics'
import { PROJECTIONS } from '../src/lib/projections'
import { rank } from '../src/lib/ranking'
import type { Param, ParamValues, ProjectionId, StateBoundary } from '../src/lib/types'

const YEAR = 2024
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const CACHE = join(ROOT, '.cache', 'census')
/** Same selection and quantization as build-boundaries.mjs's calculation file. */
const FILTER = '+STATEFP <= 56 && STATEFP != "11"'
const FIELDS = 'STUSPS,NAME,ALAND,AWATER'
const QUANTIZATION = 1e7

const BASE = '500k'
/**
 * Compared against 1:500k. The Census 1:5m and 1:20m files have less detail and also drop parts
 * (Hawaii's Northwestern islands; at 1:20m, Mississippi's barrier islands and more), so the
 * display outlines, 1:500k simplified with every part kept, separate the two effects.
 */
const DATASETS = [
  { id: 'display', label: '1:500k simplified' },
  { id: '5m', label: '1:5m' },
  { id: '20m', label: '1:20m' },
] as const
const committed = async (file: string): Promise<BoundaryTopology> =>
  JSON.parse(await readFile(join(ROOT, 'public', 'data', file), 'utf8'))

async function download(scale: string): Promise<string> {
  const name = `cb_${YEAR}_us_state_${scale}.zip`
  const path = join(CACHE, name)
  if (existsSync(path)) return path
  const url = `https://www2.census.gov/geo/tiger/GENZ${YEAR}/shp/${name}`
  console.error(`Downloading ${url}`)
  const res = await fetch(url, {
    headers: { 'User-Agent': 'squarest-states sensitivity check (automated, via Claude Code)' },
  })
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`)
  await mkdir(CACHE, { recursive: true })
  await writeFile(path, Buffer.from(await res.arrayBuffer()))
  return path
}

async function topology(scale: string): Promise<BoundaryTopology> {
  if (scale === BASE) return committed('states-500k.topo.json')
  if (scale === 'display') return committed('states-display.topo.json')
  const zip = await download(scale)
  const out = await mapshaper.applyCommands(
    [
      `-i "${zip}" name=states`,
      `-filter '${FILTER}'`,
      `-filter-fields ${FIELDS}`,
      `-o out.json format=topojson quantization=${QUANTIZATION}`,
    ].join(' '),
  )
  return JSON.parse(String(out['out.json']))
}

/**
 * Every combination of a group's options that the UI can show, without duplicates: hidden
 * options keep their default, and choices offer only the options available here.
 */
function combinations(defs: readonly Param[], projection: ProjectionId): ParamValues[] {
  let combos: ParamValues[] = [{}]
  for (const def of defs) {
    const next: ParamValues[] = []
    for (const values of combos) {
      const ctx = { projection, values }
      const choices =
        def.visible && !def.visible(ctx)
          ? [def.default]
          : def.kind === 'boolean'
            ? [false, true]
            : availableOptions(def, ctx).map((o) => o.value)
      for (const v of choices) next.push({ ...values, [def.key]: v })
    }
    combos = next
  }
  return combos
}

const describe = (values: ParamValues) =>
  Object.entries(values)
    .map(([k, v]) => `${k}=${v}`)
    .join(', ')

interface Ranks {
  rank: Map<string, number>
  score: Map<string, number>
  unavailable: Set<string>
}

function ranksOf(
  boundaries: StateBoundary[],
  cache: MeasureCache,
  metricId: (typeof METRICS)[number],
  ctx: Parameters<typeof computeMetric>[2],
): Ranks {
  const results = computeMetric(metricId.id, boundaries, ctx, cache)
  const ranked = rank(results, metricId.higherIsBetter)
  return {
    rank: new Map(ranked.map((r) => [r.state.code, r.rank])),
    score: new Map(ranked.map((r) => [r.state.code, r.score])),
    unavailable: new Set(results.filter((r) => r.score === null).map((r) => r.state.code)),
  }
}

/** Spearman's rank correlation over the states ranked in both. */
function spearman(a: Map<string, number>, b: Map<string, number>): number {
  const codes = [...a.keys()].filter((c) => b.has(c))
  const n = codes.length
  if (n < 2) return NaN
  const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length
  const xs = codes.map((c) => a.get(c)!)
  const ys = codes.map((c) => b.get(c)!)
  const mx = mean(xs)
  const my = mean(ys)
  let sxy = 0
  let sxx = 0
  let syy = 0
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my)
    sxx += (xs[i]! - mx) ** 2
    syy += (ys[i]! - my) ** 2
  }
  return sxy / Math.sqrt(sxx * syy)
}

interface Row {
  metric: string
  projection: string
  options: string
  scale: string
  rho: number
  maxScoreChange: number
  moved: number
  maxMove: number
  biggest: string
  top10: string
  unavailable: string
}

function compare(
  base: Ranks,
  other: Ranks,
  scale: string,
): Omit<Row, 'metric' | 'projection' | 'options'> {
  const moves = [...base.rank]
    .filter(([c]) => other.rank.has(c))
    .map(([c, r]) => ({ code: c, from: r, to: other.rank.get(c)!, d: other.rank.get(c)! - r }))
  const maxMove = Math.max(0, ...moves.map((m) => Math.abs(m.d)))
  const biggest = moves
    .filter((m) => maxMove > 0 && Math.abs(m.d) === maxMove)
    .map((m) => `${m.code} ${m.from}→${m.to}`)
    .join(', ')
  const top = (r: Ranks) =>
    [...r.rank]
      .filter(([, n]) => n <= 10)
      .map(([c]) => c)
      .sort()
  const baseTop = top(base)
  const otherTop = top(other)
  const left = baseTop.filter((c) => !otherTop.includes(c))
  const joined = otherTop.filter((c) => !baseTop.includes(c))
  const diff = (a: Set<string>, b: Set<string>) => [...a].filter((c) => !b.has(c))
  const unavail = [
    ...diff(other.unavailable, base.unavailable).map((c) => `+${c}`),
    ...diff(base.unavailable, other.unavailable).map((c) => `−${c}`),
  ]
  return {
    scale,
    rho: spearman(base.rank, other.rank),
    maxScoreChange: Math.max(
      0,
      ...[...base.score]
        .filter(([c]) => other.score.has(c))
        .map(([c, v]) => Math.abs(other.score.get(c)! - v)),
    ),
    moved: moves.filter((m) => m.d !== 0).length,
    maxMove,
    biggest,
    top10: left.length ? `out ${left.join(' ')}; in ${joined.join(' ')}` : 'same',
    unavailable: unavail.join(' '),
  }
}

const t0 = performance.now()
const data = new Map<string, { boundaries: StateBoundary[]; cache: MeasureCache }>()
for (const scale of [BASE, ...DATASETS.map((d) => d.id)]) {
  const boundaries = parseBoundaries(await topology(scale), {
    maxSegmentDegrees: CALCULATION_MAX_SEGMENT_DEGREES,
  })
  data.set(scale, { boundaries, cache: new MeasureCache() })
}

const rows: Row[] = []
for (const projection of PROJECTIONS) {
  for (const projectionParams of combinations(projection.params, projection.id)) {
    for (const metric of METRICS) {
      for (const params of combinations(metric.params, projection.id)) {
        const ctx = { projection: projection.id, projectionParams, params }
        const label = {
          metric: metric.id,
          projection: [projection.id, describe(projectionParams)].filter(Boolean).join(': '),
          options: describe(params),
        }
        const base = data.get(BASE)!
        const baseRanks = ranksOf(base.boundaries, base.cache, metric, ctx)
        for (const { id, label: scale } of DATASETS) {
          const d = data.get(id)!
          rows.push({
            ...label,
            ...compare(baseRanks, ranksOf(d.boundaries, d.cache, metric, ctx), scale),
          })
        }
        console.error(`${label.metric} · ${label.projection} · ${label.options}`)
      }
    }
  }
}

const cell = (s: string | number) => String(s).replace(/\|/g, '\\|')
const table = (head: string[], body: (string | number)[][]) =>
  [head, head.map(() => '---'), ...body].map((r) => `| ${r.map(cell).join(' | ')} |`).join('\n')
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}

console.log(`# Sensitivity check: 1:500k vs ${DATASETS.map((d) => d.label).join(', ')}\n`)
console.log(
  'Each configuration’s ranking (metric, its options, projection and the projection’s options) is compared against the one from 1:500k data. ρ is Spearman’s rank correlation; “max Δscore” is the largest change in any state’s score; “moved” counts states whose rank changed; “top 10” lists states that left or joined the top ten; “unavailable” lists states that became unrankable (+) or rankable (−).\n',
)
console.log('## Summary\n')
const summary: (string | number)[][] = []
for (const metric of METRICS)
  for (const { label: scale } of DATASETS) {
    const group = rows.filter((r) => r.metric === metric.id && r.scale === scale)
    const worst = group.reduce((a, b) => (b.maxMove > a.maxMove ? b : a))
    summary.push([
      metric.id,
      scale,
      group.length,
      median(group.map((r) => r.rho)).toFixed(4),
      Math.min(...group.map((r) => r.rho)).toFixed(4),
      median(group.map((r) => r.moved)),
      `${worst.maxMove} (${worst.biggest || '—'}; ${worst.projection}; ${worst.options || 'no options'})`,
      group.filter((r) => r.top10 !== 'same').length,
    ])
  }
console.log(
  table(
    [
      'Metric',
      'Data',
      'Configs',
      'Median ρ',
      'Min ρ',
      'Median moved',
      'Worst max move',
      'Top 10 changed',
    ],
    summary,
  ),
)
console.log('\n## Every configuration\n')
console.log(
  table(
    [
      'Metric',
      'Projection',
      'Options',
      'Data',
      'ρ',
      'Max Δscore',
      'Moved',
      'Max move',
      'Biggest',
      'Top 10',
      'Unavailable',
    ],
    rows.map((r) => [
      r.metric,
      r.projection,
      r.options,
      r.scale,
      r.rho.toFixed(4),
      r.maxScoreChange.toFixed(4),
      r.moved,
      r.maxMove,
      r.biggest,
      r.top10,
      r.unavailable,
    ]),
  ),
)
console.error(`Done in ${((performance.now() - t0) / 1000).toFixed(0)} s`)
