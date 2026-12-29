#!/usr/bin/env node
/**
 * Download US Census boundary files and convert them to the TopoJSON files the app loads from
 * `public/data/`. Run with `npm run data:boundaries`.
 *
 * The output is committed so builds don't depend on census.gov being reachable. Re-run this when
 * changing the year, resolution, fields or quantization below, and record why in DECISIONS.md.
 *
 * Three boundary sets (see `BOUNDARY_SETS` in `src/lib/boundaries/source.ts`; "mainland only" is
 * derived from the land territory in the app):
 * - land: the cartographic boundary file, clipped at the coastline.
 * - water: land plus each state's water out to its TIGER/Line boundary: the territorial sea (3 nmi;
 *   9 nmi for Texas and Florida's Gulf coast) and its part of the Great Lakes.
 * - lakes: land plus its part of the Great Lakes only.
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
const USER_AGENT = 'squarest-states boundary build (automated, via Claude Code)'

/** 50 states: FIPS codes up to 56, excluding DC (11). Territories are 60+. */
const FILTER = '+STATEFP <= 56 && STATEFP != "11"'
const FIELDS = 'STUSPS,NAME,ALAND,AWATER'

/**
 * TIGER/Line boundaries are far more detailed than the 1:500k land file (a few meters against
 * ~250 m); only their water edges are used, simplified to points at least this far apart.
 */
const TIGER_INTERVAL_M = 100
/**
 * Water between TIGER/Line's states and the land file's is the Great Lakes if its centroid is in
 * this box (longitude and latitude). Every other piece is ocean: Atlantic and Gulf (one piece from
 * Maine to Texas), Pacific, Alaska's and Hawaii's.
 */
const GREAT_LAKES_BOX = { west: -93, east: -75.5, south: 41, north: 49.5 }

/** Quantization 1e7 over the full lon range (Alaska spans -180..180) is a grid of about 4 m. */
const CALCULATION = { quantization: 1e7 }
/**
 * Drawing outlines: the same data simplified, so outlines have the same parts as the calculation
 * (Census's own 1:20m file drops small islands such as the Northwestern Hawaiian Islands).
 * keep-shapes only protects whole features, so each island is split into its own feature while
 * simplifying and merged back afterwards. Quantization 3e5 (~130 m grid across Alaska's full
 * longitude range) is the coarsest that doesn't collapse the smallest islets.
 */
const DISPLAY = { quantization: 3e5, simplify: '3%' }

const OUTPUTS = [
  { set: 'land', file: 'states-500k.topo.json', ...CALCULATION },
  { set: 'land', file: 'states-display.topo.json', ...DISPLAY },
  { set: 'water', file: 'states-water-500k.topo.json', ...CALCULATION },
  { set: 'water', file: 'states-water-display.topo.json', ...DISPLAY },
  { set: 'lakes', file: 'states-lakes-500k.topo.json', ...CALCULATION },
  { set: 'lakes', file: 'states-lakes-display.topo.json', ...DISPLAY },
]

async function download(name, url) {
  const path = join(CACHE, name)
  if (existsSync(path)) return path
  console.log(`Downloading ${url}`)
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } })
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`)
  await writeFile(path, Buffer.from(await res.arrayBuffer()))
  return path
}
const landFile = () => {
  const name = `cb_${YEAR}_us_state_500k.zip`
  return download(name, `https://www2.census.gov/geo/tiger/GENZ${YEAR}/shp/${name}`)
}
const tigerFile = () => {
  const name = `tl_${YEAR}_us_state.zip`
  return download(name, `https://www2.census.gov/geo/tiger/TIGER${YEAR}/STATE/${name}`)
}

/**
 * Commands leaving the states with water added in a layer named `states`: the water between the
 * TIGER/Line states and the land file's, outside the land file's coastline, split into pieces
 * (all of them, or only the Great Lakes), and each state's share of it (cut by its TIGER/Line
 * boundary) merged with its land.
 */
function withWater(land, tiger, lakesOnly) {
  const { west, east, south, north } = GREAT_LAKES_BOX
  return [
    `-i "${land}" name=land`,
    `-filter '${FILTER}'`,
    `-filter-fields ${FIELDS}`,
    `-dissolve + name=landAll`,
    `-i "${tiger}" name=tiger`,
    `-filter '${FILTER}'`,
    `-filter-fields STUSPS`,
    `-simplify interval=${TIGER_INTERVAL_M} keep-shapes`,
    `-join land keys=STUSPS,STUSPS fields=NAME,ALAND,AWATER`,
    `-dissolve + name=water`,
    `-erase landAll target=water`,
    lakesOnly
      ? [
          `-explode target=water`,
          `-filter target=water 'this.centroidX > ${west} && this.centroidX < ${east} && this.centroidY > ${south} && this.centroidY < ${north}'`,
          `-dissolve target=water`,
        ].join(' ')
      : '',
    `-clip water target=tiger name=stateWater`,
    `-merge-layers target=land,stateWater name=states force`,
    `-dissolve2 STUSPS copy-fields=NAME,ALAND,AWATER target=states`,
  ].join(' ')
}

await mkdir(CACHE, { recursive: true })
await mkdir(OUT, { recursive: true })

for (const { set, file, quantization, simplify } of OUTPUTS) {
  const land = await landFile()
  const out = join(OUT, file)
  const input =
    set === 'land'
      ? [`-i "${land}" name=states`, `-filter '${FILTER}'`, `-filter-fields ${FIELDS}`].join(' ')
      : withWater(land, await tigerFile(), set === 'lakes')
  await mapshaper.runCommands(
    [
      input,
      simplify
        ? `-explode target=states -simplify ${simplify} keep-shapes -dissolve STUSPS copy-fields=NAME,ALAND,AWATER`
        : '',
      `-o target=states "${out}" format=topojson quantization=${quantization}`,
    ].join(' '),
  )
  console.log(`Wrote ${file} (${((await stat(out)).size / 1e6).toFixed(2)} MB)`)
}
