/**
 * Per-state measurements under a given projection, cached so metrics and option changes reuse the
 * projected geometry, hull and boxes. Everything is returned in meters / m² as measured in that
 * projection (for non-equal-area projections such as Mercator these aren't true ground values,
 * but ratios between them are what the metrics use).
 */
import {
  EARTH_RADIUS_M,
  axisAlignedBox,
  convexHull,
  exteriorPoints,
  makeProjection,
  minAreaRect,
  minSquare,
  planarArea,
  planarPerimeter,
  projectShape,
  projectionCenter,
  sphericalArea,
  sphericalExtent,
  sphericalPerimeter,
  squareOf,
  type Box,
  type Point,
  type ProjectionOptions,
} from './geometry'
import type { ParamValues, ProjectionId, StateBoundary } from './types'

export interface MeasuredBox {
  width: number
  height: number
  /** Projected corners (Earth radii) and projection center, for drawing; flat projections only. */
  corners?: [number, number][]
  center?: [number, number]
}

export interface Measured {
  /** m² */
  area: number
  /** m */
  perimeter: number
  /** The bounding box, or a reason it isn't defined under these options. */
  box(rotated: boolean, square: boolean): MeasuredBox | { unavailable: string }
}

const R = EARTH_RADIUS_M

class FlatMeasured implements Measured {
  private readonly center: [number, number]
  private readonly shape
  private _area?: number
  private _perimeter?: number
  private _hull?: Point[]
  private readonly boxes = new Map<string, MeasuredBox>()

  constructor(
    geometry: StateBoundary['geometry'],
    id: Exclude<ProjectionId, 'geodesic'>,
    options: ProjectionOptions,
  ) {
    this.center = projectionCenter(geometry)
    this.shape = projectShape(makeProjection(id, this.center, options), geometry)
  }

  get area() {
    return (this._area ??= planarArea(this.shape) * R * R)
  }

  get perimeter() {
    return (this._perimeter ??= planarPerimeter(this.shape) * R)
  }

  private get hull() {
    return (this._hull ??= convexHull(exteriorPoints(this.shape)))
  }

  box(rotated: boolean, square: boolean): MeasuredBox {
    const key = `${rotated}|${square}`
    let cached = this.boxes.get(key)
    if (!cached) {
      let b: Box
      if (!rotated) b = square ? squareOf(axisAlignedBox(this.hull)) : axisAlignedBox(this.hull)
      else b = square ? minSquare(this.hull) : minAreaRect(this.hull)
      cached = {
        width: b.width * R,
        height: b.height * R,
        corners: b.corners.map(([x, y]) => [x, y]),
        center: this.center,
      }
      this.boxes.set(key, cached)
    }
    return cached
  }
}

class SphericalMeasured implements Measured {
  private _area?: number
  private _perimeter?: number
  private _extent?: { width: number; height: number }

  constructor(private readonly geometry: StateBoundary['geometry']) {}

  get area() {
    return (this._area ??= sphericalArea(this.geometry))
  }

  get perimeter() {
    return (this._perimeter ??= sphericalPerimeter(this.geometry))
  }

  box(rotated: boolean, square: boolean) {
    if (rotated) return { unavailable: 'Rotated bounding boxes are not defined in 3D yet.' }
    const e = (this._extent ??= sphericalExtent(this.geometry))
    const side = Math.max(e.width, e.height)
    return square ? { width: side, height: side } : { ...e }
  }
}

export class MeasureCache {
  private readonly entries = new Map<string, Measured>()

  get(boundary: StateBoundary, projection: ProjectionId, projectionParams: ParamValues): Measured {
    const options: ProjectionOptions =
      projection === 'equirectangular' && projectionParams.standardParallel === 'center'
        ? { standardParallel: 'center' }
        : {}
    const key = `${boundary.state.code}|${projection}|${JSON.stringify(options)}`
    let m = this.entries.get(key)
    if (!m) {
      m =
        projection === 'geodesic'
          ? new SphericalMeasured(boundary.geometry)
          : new FlatMeasured(boundary.geometry, projection, options)
      this.entries.set(key, m)
    }
    return m
  }
}
