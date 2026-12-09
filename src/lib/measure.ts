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
  latLonBoxRing,
  minSphericalRect,
  makeProjection,
  minAreaRect,
  minSquare,
  planarArea,
  planarPerimeter,
  projectShape,
  projectionCenter,
  sphericalArea,
  sphericalBounds,
  sphericalExtent,
  sphericalPerimeter,
  squareOf,
  type Box,
  type Point,
} from './geometry'
import { projectionOptions } from './projections'
import type { ParamValues, ProjectionId, ResultBox, StateBoundary } from './types'

export interface MeasuredBox {
  width: number
  height: number
  /** True area and perimeter where width × height and 2 × (width + height) aren't (on the globe). */
  area?: number
  perimeter?: number
  /** The box's outline for drawing (see `ResultBox`). */
  shape: ResultBox
}

export interface Measured {
  /** [lon, lat] the state's projection is centered on. */
  readonly center: [number, number]
  /** m² */
  area: number
  /** m */
  perimeter: number
  /** The bounding box, or a reason it isn't defined under these options. */
  box(rotated: boolean, square: boolean): MeasuredBox | { unavailable: string }
}

const R = EARTH_RADIUS_M

class FlatMeasured implements Measured {
  readonly center: [number, number]
  private readonly shape
  private _area?: number
  private _perimeter?: number
  private _hull?: Point[]
  private readonly boxes = new Map<string, MeasuredBox>()

  constructor(
    geometry: StateBoundary['geometry'],
    id: Exclude<ProjectionId, 'geodesic'>,
    params: ParamValues,
  ) {
    this.center = projectionCenter(geometry)
    this.shape = projectShape(
      makeProjection(id, this.center, projectionOptions(id, params)),
      geometry,
    )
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
        shape: { kind: 'planar', corners: b.corners.map(([x, y]) => [x, y]) },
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
  private _center?: [number, number]
  private readonly rects = new Map<boolean, MeasuredBox>()

  constructor(private readonly geometry: StateBoundary['geometry']) {}

  get center() {
    return (this._center ??= projectionCenter(this.geometry))
  }

  get area() {
    return (this._area ??= sphericalArea(this.geometry))
  }

  get perimeter() {
    return (this._perimeter ??= sphericalPerimeter(this.geometry))
  }

  box(rotated: boolean, square: boolean) {
    if (rotated) return this.rect(square)
    const e = (this._extent ??= sphericalExtent(this.geometry))
    const side = Math.max(e.width, e.height)
    const shape: ResultBox = {
      kind: 'lonlat',
      ring: latLonBoxRing(sphericalBounds(this.geometry), square),
    }
    return square ? { width: side, height: side, shape } : { ...e, shape }
  }

  /** The smallest spherical rectangle or square at any orientation (see `minSphericalRect`). */
  private rect(square: boolean): MeasuredBox {
    let cached = this.rects.get(square)
    if (!cached) {
      const points = this.geometry.coordinates.flatMap((poly) => poly[0] ?? []) as [number, number][]
      const r = minSphericalRect(points, this.center, square)
      cached = {
        width: r.width * R,
        height: r.height * R,
        area: r.area * R * R,
        perimeter: 2 * (r.widthSide + r.heightSide) * R,
        shape: {
          kind: 'spherical',
          ring: r.ring,
          center: r.center,
          cornerAngle: (r.cornerAngle * 180) / Math.PI,
          widthSide: r.widthSide * R,
          heightSide: r.heightSide * R,
        },
      }
      this.rects.set(square, cached)
    }
    return cached
  }
}

export class MeasureCache {
  private readonly entries = new Map<string, Measured>()

  get(boundary: StateBoundary, projection: ProjectionId, projectionParams: ParamValues): Measured {
    const options = projectionOptions(projection, projectionParams)
    const key = `${boundary.state.code}|${projection}|${JSON.stringify(options)}`
    let m = this.entries.get(key)
    if (!m) {
      m =
        projection === 'geodesic'
          ? new SphericalMeasured(boundary.geometry)
          : new FlatMeasured(boundary.geometry, projection, projectionParams)
      this.entries.set(key, m)
    }
    return m
  }
}
