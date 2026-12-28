import { onScopeDispose, shallowRef } from 'vue'
import type { MultiPolygon } from 'geojson'
import { BOUNDARY_SOURCE, parseBoundaries, type BoundaryTopology } from '@/lib'

/**
 * Edge length for display outlines. Simplification leaves long straight edges (e.g. the 49th
 * parallel), which would be drawn as chords in conic or azimuthal projections without this.
 */
const DISPLAY_MAX_SEGMENT_DEGREES = 0.25

let loaded: Promise<Map<string, MultiPolygon>> | undefined
/** The outlines, fetched once per page load; a failed fetch is retried on next use. */
function load(): Promise<Map<string, MultiPolygon>> {
  const url = new URL(import.meta.env.BASE_URL + BOUNDARY_SOURCE.display.path, location.href)
  loaded ??= fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
      return res.json() as Promise<BoundaryTopology>
    })
    .then((topology) => {
      const parsed = parseBoundaries(topology, { maxSegmentDegrees: DISPLAY_MAX_SEGMENT_DEGREES })
      return new Map(parsed.map((b) => [b.state.code, b.geometry]))
    })
  loaded.catch(() => (loaded = undefined))
  return loaded
}

/**
 * The small simplified outlines, parsed on the main thread for drawing; shared by every page and
 * fetched once. Failure is non-fatal: rankings still work, just without outlines (`error` says
 * why). Nothing is set if the caller's scope ends first.
 */
export function useOutlines() {
  const outlines = shallowRef(new Map<string, MultiPolygon>())
  const error = shallowRef<string>()
  let active = true
  onScopeDispose(() => (active = false))
  load().then(
    (map) => {
      if (active) outlines.value = map
    },
    (err) => {
      if (active) error.value = err instanceof Error ? err.message : String(err)
    },
  )
  return { outlines, error }
}
