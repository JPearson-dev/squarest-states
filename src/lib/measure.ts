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
  widestBox,
  rotatedWidestBox,
  type Box,
  type Point,
} from './geometry'
import { projectionOptions } from './projections'
import type {
  BoxType,
  GreatCircleType,
  ParamValues,
  ProjectionId,
  ResultBox,
  StateBoundary,
  WidestType,
} from './types'

export interface MeasuredBox {
  width: number
  height: number
  /** True area and perimeter where width × height and 2 × (width + height) aren't (3D boxes). */
  area?: number
  perimeter?: number
  /** The box's outline for drawing (see `ResultBox`). */
  shape: ResultBox
}

/**
 * Which box to measure. Great-circle types only apply in 3D (flat maps measure the bounding box
 * instead); squares only for bounding boxes and 3D rectangles; widest boxes in 3D are never
 * rotated.
 */
export interface BoxSpec {
  rotated: boolean
  square: boolean
  type: BoxType
}

/**
 * A [lon, lat] ring with points added along its constant-latitude edges (a band's top and bottom),
 * at most 0.25° apart: they're parallels, which curve on the drawing, and a single straight chord
 * between their ends would cut inside the state (North Dakota's and Montana's southern borders).
 */
function alongParallels(ring: readonly Point[]): [number, number][] {
  const out: [number, number][] = []
  ring.forEach(([λ, φ], i) => {
    const prev = ring[i - 1]
    if (prev && prev[1] === φ) {
      const n = Math.ceil(Math.abs(λ - prev[0]) / 0.25)
      for (let k = 1; k < n; k++) out.push([prev[0] + ((λ - prev[0]) * k) / n, φ])
    }
    out.push([λ, φ])
  })
  return out
}

const isWidest = (t: BoxType): t is WidestType => t === 'widest' || t === 'widest-both'
const RAD = Math.PI / 180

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

  box({ rotated, square, type }: BoxSpec): MeasuredBox {
    if (isWidest(type)) return this.widest(type, rotated)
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

  /** Rows along the map's horizontal, or at whichever angle gives the smallest area. */
  private widest(type: WidestType, rotated: boolean): MeasuredBox {
    const key = `${type}|${rotated}`
    let cached = this.boxes.get(key)
    if (!cached) {
      const rings = this.shape.map((poly) => poly[0] ?? [])
      const both = type === 'widest-both'
      const b = rotated ? rotatedWidestBox(rings, both) : { ...widestBox(rings, { both }), angle: 0 }
      cached = {
        width: b.width * R,
        height: b.height * R,
        ...(both ? {} : { area: b.width * b.height * R * R }),
        shape: {
          kind: 'band',
          type,
          flat: true,
          ring: b.ring?.map(([x, y]) => [x, y]),
          lines: b.lines.map((l) => l.map(([x, y]) => [x, y] as [number, number])),
          angle: b.angle,
        },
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

  box({ rotated, square, type }: BoxSpec): MeasuredBox {
    // Squares are only defined for boxes with two lines of symmetry; widest boxes follow the
    // real parallels.
    if (type !== 'bounds' && type !== 'rectangle') square = false
    if (isWidest(type)) rotated = false
    const key = `${type}|${rotated}|${square}`
    let cached = this.boxes.get(key)
    if (!cached) {
      const rings = this.geometry.coordinates.map((poly) => poly[0] ?? []) as [number, number][][]
      cached =
        type === 'bounds'
          ? this.latLong(rings, rotated, square)
          : isWidest(type)
            ? this.widest(rings, type)
            : this.greatCircle(rings, type, rotated, square)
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

  /**
   * Along the real parallels: widths along a parallel (degrees of longitude × cos latitude),
   * heights along a meridian. The band's area is exactly width × height on the sphere.
   */
  private widest(rings: [number, number][][], type: WidestType): MeasuredBox {
    const both = type === 'widest-both'
    const b = widestBox(rings, {
      both,
      scale: (φ) => Math.cos(φ * RAD) * RAD,
      unscale: (w, φ) => w / RAD / Math.cos(φ * RAD),
    })
    const width = b.width
    const height = b.height * RAD
    // Parallels curve on the drawing, so the widest row is densified; meridians stay straight
    // in the local projection's center but are densified too for other views.
    const densify = ([a, z]: [Point, Point]) =>
      Array.from({ length: 33 }, (_, k) => {
        const t = k / 32
        return [a[0] + (z[0] - a[0]) * t, a[1] + (z[1] - a[1]) * t] as [number, number]
      })
    return {
      width: width * R,
      height: height * R,
      ...(both ? {} : { area: width * height * R * R }),
      shape: {
        kind: 'band',
        type,
        flat: false,
        ring: b.ring && alongParallels(b.ring),
        lines: b.lines.map(densify),
        angle: 0,
      },
    }
  }

  private greatCircle(
    rings: [number, number][][],
    sides: GreatCircleType,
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
