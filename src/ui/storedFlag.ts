import { ref, watch, type Ref } from 'vue'
import type { ParamValues } from '@/lib'

function read(storage: () => Storage, key: string): string | null {
  try {
    return storage().getItem(key)
  } catch {
    return null // storage disabled or unavailable
  }
}

function write(storage: () => Storage, key: string, value: string) {
  try {
    storage().setItem(key, value)
  } catch {
    // ignore
  }
}

/**
 * A preference kept in both sessionStorage and localStorage. Reads prefer the session copy, so
 * each tab keeps its own value across reloads without being changed by other tabs; the local copy
 * only seeds new tabs, so a preference isn't lost when a tab closes. Writes go to both. Not synced
 * live between open tabs (no `storage` event listener), on purpose. Stored values that don't
 * parse fall back to `initial`.
 */
function useStored<T>(
  key: string,
  initial: T,
  parse: (s: string) => T | undefined,
  serialize: (v: T) => string,
): Ref<T> {
  const storageKey = `squarest-states:${key}`
  const stored = read(() => sessionStorage, storageKey) ?? read(() => localStorage, storageKey)
  const value = ref(stored === null ? initial : (parse(stored) ?? initial)) as Ref<T>
  watch(value, (v) => {
    write(() => sessionStorage, storageKey, serialize(v))
    write(() => localStorage, storageKey, serialize(v))
  })
  return value
}

/** A boolean preference (see `useStored`). */
export function useStoredFlag(key: string, initial = false): Ref<boolean> {
  return useStored(
    key,
    initial,
    (s) => (s === '1' ? true : s === '0' ? false : undefined),
    (v) => (v ? '1' : '0'),
  )
}

/** A preference that's one of `options` (see `useStored`). */
export function useStoredChoice<T extends string>(
  key: string,
  options: readonly T[],
  initial: T,
): Ref<T> {
  return useStored(
    key,
    initial,
    (s) => options.find((o) => o === s),
    (v) => v,
  )
}

/**
 * Option values kept for this tab only (sessionStorage), so they survive reloads but don't follow
 * the user into new tabs or outlive the session. Booleans and strings only; anything else stored
 * is dropped.
 */
export function useSessionValues(key: string): Ref<ParamValues> {
  const storageKey = `squarest-states:${key}`
  let initial: ParamValues = {}
  try {
    const parsed: unknown = JSON.parse(read(() => sessionStorage, storageKey) ?? '{}')
    if (parsed && typeof parsed === 'object')
      initial = Object.fromEntries(
        Object.entries(parsed).filter(([, v]) => typeof v === 'string' || typeof v === 'boolean'),
      ) as ParamValues
  } catch {
    // unparseable: start empty
  }
  const value = ref(initial)
  watch(value, (v) => write(() => sessionStorage, storageKey, JSON.stringify(v)), { deep: true })
  return value
}
