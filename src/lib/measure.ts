/**
 * Per-state measurements under a given projection, cached so metrics and option changes reuse the
 * projected geometry, hull and boxes. Everything is returned in meters / m² as measured in that
 * projection (for non-equal-area projections such as Mercator these aren't true ground values,
 * but ratios between them are what the metrics use).
 */
import {
  EARTH_RADIUS_M,
  axisAlignedBox,
  greatCircleBox,
  latLongBox,
  sphericalHull,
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
  sphericalPerimeter,
  squareOf,
  type Box,
  type Point,
} from './geometry'
import { projectionOptions } from './projections'
import type { BoxSides, ParamValues, ProjectionId, ResultBox, StateBoundary } from './types'

export interface MeasuredBox {
  width: number
  height: number
  /** True area and perimeter where width × height and 2 × (width + height) aren't (3D boxes). */
  area?: number
  perimeter?: number
  /** The box's outline for drawing (see `ResultBox`). */
  shape: ResultBox
}

/** Which bounding box to measure. `sides` only applies in 3D (flat boxes have straight sides). */
export interface BoxSpec {
  rotated: boolean
  square: boolean
  sides: BoxSides
}

export interface Measured {
  /** [lon, lat] the state's projection is centered on. */
  readonly center: [number, number]
  /** m² */
  area: number
  /** m */
  perimeter: number
  /** The bounding box, or a reason it isn't defined under these options. */
  box(spec: BoxSpec): MeasuredBox | { unavailable: string }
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

  box({ rotated, square }: BoxSpec): MeasuredBox {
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
  private _center?: [number, number]
  private _hull?: [number, number][]
  private readonly boxes = new Map<string, MeasuredBox>()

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

  box({ rotated, square, sides }: BoxSpec): MeasuredBox {
    // Squares are only defined for boxes with two lines of symmetry.
    if (sides !== 'latlong' && sides !== 'rectangle') square = false
    const key = `${sides}|${rotated}|${square}`
    let cached = this.boxes.get(key)
    if (!cached) {
      const rings = this.geometry.coordinates.map((poly) => poly[0] ?? []) as [number, number][][]
      cached =
        sides === 'latlong'
          ? this.latLong(rings, rotated, square)
          : this.greatCircle(rings, sides, rotated, square)
      this.boxes.set(key, cached)
    }
    return cached
  }

  private latLong(rings: [number, number][][], rotated: boolean, square: boolean): MeasuredBox {
    const b = latLongBox(rings, this.center, { rotated, square })
    return {
      width: b.width * R,
      height: b.height * R,
      area: b.area * R * R,
      perimeter: b.perimeter * R,
      shape: {
        kind: 'lonlat',
        ring: b.ring,
        corners: b.corners,
        ...(b.truePole
          ? {}
          : {
              pole: {
                at: b.pole,
                latRange: b.latRange.map((φ) => (φ * 180) / Math.PI) as [number, number],
                swapped: b.swapped,
              },
            }),
      },
    }
  }

  private greatCircle(
    rings: [number, number][][],
    sides: Exclude<BoxSides, 'latlong'>,
    rotated: boolean,
    square: boolean,
  ): MeasuredBox {
    // Only the convex hull can touch great-circle sides.
    this._hull ??= sphericalHull(rings.flat(), this.center)
    const b = greatCircleBox(this._hull, this.center, { sides, rotated, square })
    return {
      width: b.width * R,
      height: b.height * R,
      area: b.area * R * R,
      perimeter: b.perimeter * R,
      shape: {
        kind: 'spherical',
        sides,
        ring: b.ring,
        corners: b.corners,
        center: b.center,
        angles: b.angles.map((a) => (a * 180) / Math.PI),
        lengths: b.lengths.map((l) => l * R),
        widthAlongFirst: b.widthAlongFirst,
      },
    }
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
