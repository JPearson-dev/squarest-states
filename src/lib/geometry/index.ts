export {
  EARTH_RADIUS_M,
  makeProjection,
  projectionCenter,
  projectShape,
  albersDistortion,
  type FlatProjectionId,
  type ProjectionOptions,
} from './projection'
export {
  planarArea,
  planarPerimeter,
  isRotated,
  exteriorPoints,
  type Point,
  type PlanarShape,
} from './planar'
export {
  convexHull,
  boxAtAngle,
  axisAlignedBox,
  minAreaRect,
  minSquare,
  squareOf,
  type Box,
} from './bbox'
export { sphericalArea, sphericalPerimeter, sphericalBounds, type LonLatBounds } from './spherical'
export {
  greatCircleBox,
  sphericalHull,
  type GreatCircleBox,
  type GreatCircleSides,
} from './greatCircleBoxes'
export { latLongBox, type LatLongBox } from './latLongBox'
export { widestBox, rotatedWidestBox, type WidestBox } from './widest'
export { sphericalWidest, type SphericalWidest } from './widestSphere'
export { planarDiagonals, sphericalDiagonals, diagonalParts, type Diagonals } from './diagonals'
