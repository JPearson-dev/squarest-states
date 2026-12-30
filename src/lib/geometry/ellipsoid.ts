/**
 * Measurements on the WGS 84 ellipsoid (the `ellipsoid` projection), with GeographicLib's
 * geodesics. Coordinates are [lon, lat] degrees, as everywhere else; latitudes are geodetic, which
 * is what the Census data uses (NAD 83, whose GRS 80 ellipsoid matches WGS 84 to 0.1 mm).
 */
import * as geographiclib from 'geographiclib-geodesic'
import type { MultiPolygon } from 'geojson'
import { WGS84_A, WGS84_F } from './wgs84'

// A CommonJS module: bundlers give its exports as named ones, Node only as the default.
type Lib = typeof geographiclib
const lib = (): Lib => (geographiclib as unknown as { default?: Lib }).default ?? geographiclib
// Made on first use, so the page (which imports this module but only measures in the worker)
// can leave GeographicLib out.
let wgs84: InstanceType<Lib['Geodesic']['Geodesic']> | undefined
const geod = () => (wgs84 ??= new (lib().Geodesic.Geodesic)(WGS84_A, WGS84_F))

type LonLat = readonly [number, number] | readonly number[]

/** Geodesic distance, m. */
export function ellipsoidDistance(a: LonLat, b: LonLat): number {
  return geod().Inverse(a[1]!, a[0]!, b[1]!, b[0]!).s12!
}

/** [lon, lat] halfway along the geodesic from a to b. */
export function ellipsoidMidpoint(a: LonLat, b: LonLat): [number, number] {
  const line = geod().InverseLine(a[1]!, a[0]!, b[1]!, b[0]!)
  const p = line.Position(line.s13 / 2, lib().Geodesic.STANDARD | lib().Geodesic.LONG_UNROLL)
  return [p.lon2!, p.lat2!]
}

/** The angle at corner b between the geodesics to a and c, degrees (0 to 180). */
export function ellipsoidAngle(a: LonLat, b: LonLat, c: LonLat): number {
  const toA = geod().Inverse(b[1]!, b[0]!, a[1]!, a[0]!).azi1!
  const toC = geod().Inverse(b[1]!, b[0]!, c[1]!, c[0]!).azi1!
  const d = Math.abs(toA - toC) % 360
  return d > 180 ? 360 - d : d
}

/** A ring's signed area, m² (positive counterclockwise), and its length with the closing edge. */
function ring(points: readonly LonLat[]): { area: number; perimeter: number } {
  const p = geod().Polygon(false)
  // The ring's closing point repeats its first; the polygon closes itself.
  const last = points.length > 1 && samePoint(points[0]!, points[points.length - 1]!) ? -1 : 0
  for (const [lon, lat] of points.slice(0, points.length + last)) p.AddPoint(lat!, lon!)
  const r = p.Compute(false, true)
  return { area: r.area ?? 0, perimeter: r.perimeter }
}
const samePoint = (a: LonLat, b: LonLat) => a[0] === b[0] && a[1] === b[1]

/** Area, m²: each polygon's exterior less its holes, edges as geodesics. */
export function ellipsoidArea(geometry: MultiPolygon): number {
  let total = 0
  for (const poly of geometry.coordinates)
    poly.forEach((r, i) => {
      const a = Math.abs(ring(r).area)
      total += i === 0 ? a : -a
    })
  return total
}

/** Total boundary length, m, holes included (as on the sphere). */
export function ellipsoidPerimeter(geometry: MultiPolygon): number {
  let total = 0
  for (const poly of geometry.coordinates) for (const r of poly) total += ring(r).perimeter
  return total
}

/** Area, m², of a closed [lon, lat] ring of geodesic edges, either way round. */
export function ellipsoidRingArea(points: readonly LonLat[]): number {
  return Math.abs(ring(points).area)
}

/** Length, m, along a meridian between latitudes φ0 and φ1 degrees. */
export function meridianLength(φ0: number, φ1: number): number {
  return geod().Inverse(φ0, 0, φ1, 0).s12!
}

/**
 * The latitude half-span h, degrees, for which the meridian from φm − h to φm + h is `length` m
 * long (squaring a lat/long box by widening its height about its middle parallel).
 */
export function meridianHalfSpan(φm: number, length: number): number {
  let lo = 0
  let hi = 90
  for (let i = 0; i < 60; i++) {
    const h = (lo + hi) / 2
    if (meridianLength(φm - h, φm + h) < length) lo = h
    else hi = h
  }
  return (lo + hi) / 2
}

export { latLongBoxArea, parallelLength, parallelSpan } from './wgs84'
