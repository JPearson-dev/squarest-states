import { onScopeDispose, shallowRef } from 'vue'
import type { MultiPolygon } from 'geojson'
import { BOUNDARY_SOURCE, parseBoundaries, type BoundaryTopology } from '@/lib'

/**
 * Edge length for display outlines. Simplification leaves long straight edges (e.g. the 49th
 * parallel), which would be drawn as chords in conic or azimuthal projections without this.
 */
const DISPLAY_MAX_SEGMENT_DEGREES = 0.25

/**
 * Loads the small simplified outlines on the main thread for drawing. Failure is non-fatal: rankings
 * still work, just without outlines (`error` says why). The request is dropped if the caller's
 * scope ends first.
 */
export function useOutlines() {
  const outlines = shallowRef(new Map<string, MultiPolygon>())
  const error = shallowRef<string>()

  const url = new URL(import.meta.env.BASE_URL + BOUNDARY_SOURCE.display.path, location.href)
  const abort = new AbortController()
  onScopeDispose(() => abort.abort())
  fetch(url, { signal: abort.signal })
    .then((res) => {
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
      return res.json() as Promise<BoundaryTopology>
    })
    .then((topology) => {
      const parsed = parseBoundaries(topology, { maxSegmentDegrees: DISPLAY_MAX_SEGMENT_DEGREES })
      outlines.value = new Map(parsed.map((b) => [b.state.code, b.geometry]))
    })
    .catch((err) => {
      if (abort.signal.aborted) return
      error.value = err instanceof Error ? err.message : String(err)
    })

  return { outlines, error }
}
