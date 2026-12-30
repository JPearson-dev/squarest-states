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
  sphericalWidest,
  planarDiagonals,
  sphericalDiagonals,
  type Diagonals,
  type Box,
  type Point,
} from './geometry'
import {
  ellipsoidAngle,
  ellipsoidArea,
  ellipsoidDistance,
  ellipsoidMidpoint,
  ellipsoidPerimeter,
  ellipsoidRingArea,
  latLongBoxArea,
  meridianHalfSpan,
  meridianLength,
  parallelLength,
  parallelSpan,
} from './geometry/ellipsoid'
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
 * instead); squares only for bounding boxes and 3D rectangles.
 */
export interface BoxSpec {
  rotated: boolean
  square: boolean
  type: BoxType
}

const isWidest = (t: BoxType): t is WidestType => t === 'widest' || t === 'widest-both'

export interface Measured {
  /** [lon, lat] the state's projection is centered on. */
  readonly center: [number, number]
  /** m² */
  area: number
  /** m */
  perimeter: number
  /** The bounding box, or a reason it isn't defined under these options. */
  box(spec: BoxSpec): MeasuredBox | { unavailable: string }
  /** The diagonal test's lines. */
  diagonals(): MeasuredDiagonals
}

/** The diagonal test's lines (see `Diagonals`), lengths in meters, with their drawing. */
export type MeasuredDiagonals = Omit<Diagonals, 'lines'> & { shape: ResultBox }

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
    id: Exclude<ProjectionId, 'geodesic' | 'ellipsoid'>,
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

  private _diagonals?: MeasuredDiagonals
  diagonals(): MeasuredDiagonals {
    if (!this._diagonals) {
      const d = planarDiagonals(
        this.shape.map((poly) => poly[0] ?? []),
        this.hull,
      )
      this._diagonals = {
        ...d,
        long: d.long * R,
        short: d.short * R,
        shape: {
          kind: 'lines',
          flat: true,
          crossOnLong: d.crossOnLong,
          crossOnShort: d.crossOnShort,
          lines: d.lines.map((l) => l.map(([x, y]) => [x, y])),
        },
      }
    }
    return this._diagonals!
  }

  /** Rows along the map's horizontal, or at whichever angle gives the smallest area. */
  private widest(type: WidestType, rotated: boolean): MeasuredBox {
    const key = `${type}|${rotated}`
    let cached = this.boxes.get(key)
    if (!cached) {
      const rings = this.shape.map((poly) => poly[0] ?? [])
      const both = type === 'widest-both'
      const b = rotated
        ? rotatedWidestBox(rings, both)
        : { ...widestBox(rings, { both }), angle: 0 }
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
    // Squares are only defined for boxes with two lines of symmetry.
    if (type !== 'bounds' && type !== 'rectangle') square = false
    const key = `${type}|${rotated}|${square}`
    let cached = this.boxes.get(key)
    if (!cached) {
      const rings = this.geometry.coordinates.map((poly) => poly[0] ?? []) as [number, number][][]
      cached =
        type === 'bounds'
          ? this.latLong(rings, rotated, square)
          : isWidest(type)
            ? this.widest(rings, type, rotated)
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
   * Along a pole's parallels (the real ones, or rotated those of a pole 90° from the centroid):
   * widths along a parallel, heights along a meridian. The band's area is exactly width × height
   * on the sphere.
   */
  private widest(rings: [number, number][][], type: WidestType, rotated: boolean): MeasuredBox {
    const both = type === 'widest-both'
    const b = sphericalWidest(rings, this.center, { both, rotated })
    return {
      width: b.width * R,
      height: b.height * R,
      ...(both ? {} : { area: b.width * b.height * R * R }),
      shape: {
        kind: 'band',
        type,
        flat: false,
        ring: b.ring,
        lines: b.lines,
        angle: b.pole?.turn ?? 0,
        ...(b.pole && { pole: b.pole.at }),
        ...(rotated && { rotated }),
      },
    }
  }

  private _diagonals?: MeasuredDiagonals
  diagonals(): MeasuredDiagonals {
    if (!this._diagonals) {
      const rings = this.geometry.coordinates.map((poly) => poly[0] ?? []) as [number, number][][]
      this._hull ??= sphericalHull(rings.flat(), this.center)
      const d = sphericalDiagonals(rings, this._hull, this.center[0])
      this._diagonals = {
        ...d,
        long: d.long * R,
        short: d.short * R,
        shape: {
          kind: 'lines',
          flat: false,
          crossOnLong: d.crossOnLong,
          crossOnShort: d.crossOnShort,
          lines: d.lines.map((l) => l.map(([x, y]) => [x, y])),
        },
      }
    }
    return this._diagonals!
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

/**
 * Measured on the WGS 84 ellipsoid. Lat/long boxes and widest boxes along the real parallels are
 * found on it directly: their sides are the same meridians and parallels, measured with the
 * ellipsoid's lengths (and squares squared with them). Great-circle boxes and the diagonal test's
 * lines are found on the sphere, then measured on the ellipsoid between the same corners and ends
 * with its geodesics: finding them there would move them by far less than the outline's detail.
 * A moved pole has no counterpart on the ellipsoid, so boxes that move it count as aligned, the
 * option's default (the UI doesn't offer it here).
 */
class EllipsoidMeasured implements Measured {
  private _area?: number
  private _perimeter?: number
  private readonly boxes = new Map<string, MeasuredBox>()

  constructor(
    private readonly geometry: StateBoundary['geometry'],
    private readonly sphere: SphericalMeasured,
  ) {}

  get center() {
    return this.sphere.center
  }

  get area() {
    return (this._area ??= ellipsoidArea(this.geometry))
  }

  get perimeter() {
    return (this._perimeter ??= ellipsoidPerimeter(this.geometry))
  }

  box({ rotated, square, type }: BoxSpec): MeasuredBox {
    if (type === 'bounds' || isWidest(type)) rotated = false
    if (type !== 'bounds' && type !== 'rectangle') square = false
    const key = `${type}|${rotated}|${square}`
    let cached = this.boxes.get(key)
    if (!cached) {
      cached =
        type === 'bounds'
          ? this.latLong(square)
          : isWidest(type)
            ? this.widest(type)
            : this.greatCircle(type, rotated, square)
      this.boxes.set(key, cached)
    }
    return cached
  }

  private get rings() {
    return this.geometry.coordinates.map((poly) => poly[0] ?? []) as [number, number][][]
  }

  /** The sphere's aligned box has the same extent; only lengths (and squaring) differ. */
  private latLong(square: boolean): MeasuredBox {
    const found = this.sphere.box({ rotated: false, square: false, type: 'bounds' }).shape
    if (found.kind !== 'lonlat') throw new Error('Expected a lat/long box')
    const [nw, ne, se] = found.corners as [[number, number], [number, number], [number, number]]
    let [λ0, λ1, φ0, φ1] = [nw[0], ne[0], se[1], nw[1]]
    const φm = (φ0 + φ1) / 2
    if (square) {
      const width = parallelLength(φm, λ1 - λ0)
      const height = meridianLength(φ0, φ1)
      const λm = (λ0 + λ1) / 2
      if (width < height) {
        const half = parallelSpan(φm, height) / 2
        ;[λ0, λ1] = [λm - half, λm + half]
      } else {
        const half = meridianHalfSpan(φm, width)
        ;[φ0, φ1] = [φm - half, φm + half]
      }
    }
    const Δλ = λ1 - λ0
    const height = meridianLength(φ0, φ1)
    const ring: [number, number][] = []
    const steps = 32
    for (let i = 0; i <= steps; i++) ring.push([λ0 + (Δλ * i) / steps, φ1])
    for (let i = 1; i < 8; i++) ring.push([λ1, φ1 - ((φ1 - φ0) * i) / 8])
    for (let i = 0; i <= steps; i++) ring.push([λ1 - (Δλ * i) / steps, φ0])
    for (let i = 1; i < 8; i++) ring.push([λ0, φ0 + ((φ1 - φ0) * i) / 8])
    ring.push(ring[0]!)
    return {
      width: parallelLength(φm, Δλ),
      height,
      area: latLongBoxArea(φ0, φ1, Δλ),
      perimeter: 2 * height + parallelLength(φ0, Δλ) + parallelLength(φ1, Δλ),
      shape: {
        kind: 'lonlat',
        ring,
        corners: [
          [λ0, φ1],
          [λ1, φ1],
          [λ1, φ0],
          [λ0, φ0],
        ],
      },
    }
  }

  /**
   * Rows weighted by the ellipsoid's parallel lengths, so the widest row and the band's width are
   * the ellipsoid's; heights along its meridians. The band's area is width × height here too, as
   * it's equally wide (on the ground) at every latitude.
   */
  private widest(type: WidestType): MeasuredBox {
    const both = type === 'widest-both'
    const rings = this.rings
    const b = sphericalWidest(rings, this.center, {
      both,
      rotated: false,
      rows: {
        scale: (φ) => parallelLength(φ, 1),
        unscale: (w, φ) => parallelSpan(φ, w),
      },
    })
    let height: number
    if (both) {
      const column = b.lines[1]!
      height = meridianLength(column[0]![1], column[column.length - 1]![1])
    } else {
      let [lo, hi] = [Infinity, -Infinity]
      for (const r of rings) for (const [, φ] of r) [lo, hi] = [Math.min(lo, φ), Math.max(hi, φ)]
      height = meridianLength(lo, hi)
    }
    return {
      width: b.width,
      height,
      ...(both ? {} : { area: b.width * height }),
      shape: { kind: 'band', type, flat: false, ring: b.ring, lines: b.lines, angle: 0 },
    }
  }

  /** The sphere's box, with sides as the ellipsoid's geodesics between its corners. */
  private greatCircle(type: GreatCircleType, rotated: boolean, square: boolean): MeasuredBox {
    const found = this.sphere.box({ rotated, square, type })
    const shape = found.shape
    if (shape.kind !== 'spherical') throw new Error('Expected a great-circle box')
    const c = shape.corners
    const next = (i: number) => c[(i + 1) % 4]!
    const lengths = c.map((p, i) => ellipsoidDistance(p, next(i)))
    const mid = c.map((p, i) => ellipsoidMidpoint(p, next(i)))
    // Width joins the midpoints of the sides it doesn't run alongside.
    const across = (i: number) => ellipsoidDistance(mid[i]!, mid[i + 2]!)
    const [width, height] = shape.widthAlongFirst ? [across(1), across(0)] : [across(0), across(1)]
    return {
      width,
      height,
      area: ellipsoidRingArea(c),
      perimeter: lengths.reduce((a, b) => a + b, 0),
      shape: {
        ...shape,
        angles: c.map((p, i) => ellipsoidAngle(c[(i + 3) % 4]!, p, next(i))),
        lengths,
      },
    }
  }

  private _diagonals?: MeasuredDiagonals
  /** The sphere's lines, measured between the same ends. */
  diagonals(): MeasuredDiagonals {
    if (!this._diagonals) {
      const d = this.sphere.diagonals()
      const length = (l: [number, number][]) => ellipsoidDistance(l[0]!, l[l.length - 1]!)
      const [long, short] = (d.shape as Extract<ResultBox, { kind: 'lines' }>).lines
      this._diagonals = { ...d, long: length(long!), short: length(short!) }
    }
    return this._diagonals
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
          : projection === 'ellipsoid'
            ? new EllipsoidMeasured(
                boundary.geometry,
                this.get(boundary, 'geodesic', {}) as SphericalMeasured,
              )
            : new FlatMeasured(boundary.geometry, projection, projectionParams)
      this.entries.set(key, m)
    }
    return m
  }
}
