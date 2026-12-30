/**
 * The WGS 84 ellipsoid's closed-form lengths and areas along parallels, without GeographicLib, so
 * the page can use them without loading it (it's only needed in the worker; see `ellipsoid.ts`).
 */

/** Semi-major axis, m, and flattening. */
export const WGS84_A = 6_378_137
export const WGS84_F = 1 / 298.257223563

const RAD = Math.PI / 180
const E2 = WGS84_F * (2 - WGS84_F)
const E = Math.sqrt(E2)
const B = WGS84_A * (1 - WGS84_F)

/** Radius of curvature along a parallel (prime vertical), m, at latitude φ degrees. */
const primeVertical = (φ: number) => WGS84_A / Math.sqrt(1 - E2 * Math.sin(φ * RAD) ** 2)

/** Length, m, along the parallel at latitude φ for a longitude span of Δλ degrees. */
export function parallelLength(φ: number, Δλ: number): number {
  return primeVertical(φ) * Math.cos(φ * RAD) * Δλ * RAD
}

/** The longitude span, degrees, covering `length` m along the parallel at φ. */
export function parallelSpan(φ: number, length: number): number {
  return length / (primeVertical(φ) * Math.cos(φ * RAD) * RAD)
}

/** Area per radian of longitude between the equator and latitude φ degrees, m² (signed). */
function zone(φ: number): number {
  const s = Math.sin(φ * RAD)
  return ((B * B) / 2) * (s / (1 - E2 * s * s) + Math.atanh(E * s) / E)
}

/** Area, m², of the lat/long box spanning latitudes φ0 to φ1 and Δλ degrees of longitude. */
export function latLongBoxArea(φ0: number, φ1: number, Δλ: number): number {
  return Math.abs(zone(φ1) - zone(φ0)) * Δλ * RAD
}
