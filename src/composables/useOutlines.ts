import { onScopeDispose, shallowRef, watch } from 'vue'
import type { MultiPolygon } from 'geojson'
import {
  DEFAULT_BOUNDARY,
  getBoundarySet,
  parseBoundarySet,
  type BoundaryId,
  type BoundaryTopology,
} from '@/lib'

/**
 * Edge length for display outlines. Simplification leaves long straight edges (e.g. the 49th
 * parallel), which would be drawn as chords in conic or azimuthal projections without this.
 */
const DISPLAY_MAX_SEGMENT_DEGREES = 0.25

const loaded = new Map<BoundaryId, Promise<Map<string, MultiPolygon>>>()
/** A boundary set's outlines, fetched once per page load; a failed fetch is retried on next use. */
function load(id: BoundaryId): Promise<Map<string, MultiPolygon>> {
  let p = loaded.get(id)
  if (!p) {
    const set = getBoundarySet(id)
    const url = new URL(import.meta.env.BASE_URL + set.displayPath, location.href)
    p = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
        return res.json() as Promise<BoundaryTopology>
      })
      .then((topology) => {
        const parsed = parseBoundarySet(set, topology, {
          maxSegmentDegrees: DISPLAY_MAX_SEGMENT_DEGREES,
        })
        return new Map(parsed.map((b) => [b.state.code, b.geometry]))
      })
    loaded.set(id, p)
    p.catch(() => loaded.delete(id))
  }
  return p
}

/**
 * The small simplified outlines of a boundary set (land territory by default), parsed on the main
 * thread for drawing; shared by every page and fetched once per set. When `boundary` changes, the
 * previous set's outlines stay until the new ones arrive. Failure is non-fatal: rankings still
 * work, just without outlines (`error` says why). Nothing is set if the caller's scope ends first.
 */
export function useOutlines(boundary: () => BoundaryId = () => DEFAULT_BOUNDARY) {
  const outlines = shallowRef(new Map<string, MultiPolygon>())
  /** The set `outlines` are from, once loaded. */
  const outlinesBoundary = shallowRef<BoundaryId>()
  const error = shallowRef<string>()
  let active = true
  let latest = 0
  onScopeDispose(() => (active = false))
  watch(
    boundary,
    (id) => {
      const request = ++latest
      load(id).then(
        (map) => {
          if (!active || request !== latest) return
          outlines.value = map
          outlinesBoundary.value = id
          error.value = undefined
        },
        (err) => {
          if (active && request === latest)
            error.value = err instanceof Error ? err.message : String(err)
        },
      )
    },
    { immediate: true },
  )
  return { outlines, outlinesBoundary, error }
}
