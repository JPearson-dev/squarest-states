#!/usr/bin/env node
/**
 * Download US Census cartographic boundary files and convert them to the TopoJSON files the app
 * loads from `public/data/`. Run with `npm run data:boundaries`.
 *
 * The output is committed so builds don't depend on census.gov being reachable. Re-run this when
 * changing the year, resolution, fields or quantization below, and record why in DECISIONS.md.
 */
import { mkdir, writeFile, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import mapshaper from 'mapshaper'

const YEAR = 2024
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const CACHE = join(ROOT, '.cache', 'census')
const OUT = join(ROOT, 'public', 'data')

/** 50 states: FIPS codes up to 56, excluding DC (11). Territories are 60+. */
const FILTER = '+STATEFP <= 56 && STATEFP != "11"'
const FIELDS = 'STUSPS,NAME,ALAND,AWATER'

const OUTPUTS = [
  // Used for calculations. Quantization 1e7 over the full lon range (Alaska spans -180..180) gives
  // a grid of about 4 m, well under the source's ~250 m detail.
  { scale: '500k', file: 'states-500k.topo.json', quantization: 1e7 },
  // Used only for drawing outlines: the same data simplified, so outlines have the same parts as
  // the calculation (Census's own 1:20m file drops small islands such as the Northwestern Hawaiian
  // Islands). keep-shapes only protects whole features, so each island is split into its own
  // feature while simplifying and merged back afterwards. Quantization 3e5 (~130 m grid across
  // Alaska's full longitude range) is the coarsest that doesn't collapse the smallest islets.
  {
    scale: '500k',
    file: 'states-display.topo.json',
    quantization: 3e5,
    simplify: '3%',
  },
]

async function download(scale) {
  const name = `cb_${YEAR}_us_state_${scale}.zip`
  const path = join(CACHE, name)
  if (existsSync(path)) return path
  const url = `https://www2.census.gov/geo/tiger/GENZ${YEAR}/shp/${name}`
  console.log(`Downloading ${url}`)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`)
  await writeFile(path, Buffer.from(await res.arrayBuffer()))
  return path
}

await mkdir(CACHE, { recursive: true })
await mkdir(OUT, { recursive: true })

for (const { scale, file, quantization, simplify } of OUTPUTS) {
  const zip = await download(scale)
  const out = join(OUT, file)
  await mapshaper.runCommands(
    [
      `-i "${zip}" name=states`,
      `-filter '${FILTER}'`,
      `-filter-fields ${FIELDS}`,
      simplify
        ? `-explode -simplify ${simplify} keep-shapes -dissolve STUSPS copy-fields=NAME,ALAND,AWATER`
        : '',
      `-o "${out}" format=topojson quantization=${quantization}`,
    ].join(' '),
  )
  console.log(`Wrote ${file} (${((await stat(out)).size / 1e6).toFixed(2)} MB)`)
}
