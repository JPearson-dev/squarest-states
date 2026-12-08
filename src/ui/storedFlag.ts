import { ref, watch, type Ref } from 'vue'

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
 * A boolean preference kept in both sessionStorage and localStorage. Reads prefer the session
 * copy, so each tab keeps its own value across reloads without being changed by other tabs; the
 * local copy only seeds new tabs, so a preference isn't lost when a tab closes. Writes go to
 * both. Not synced live between open tabs (no `storage` event listener), on purpose.
 */
export function useStoredFlag(key: string, initial = false): Ref<boolean> {
  const storageKey = `square-states:${key}`
  const stored = read(() => sessionStorage, storageKey) ?? read(() => localStorage, storageKey)
  const flag = ref(stored === null ? initial : stored === '1')
  watch(flag, (v) => {
    write(() => sessionStorage, storageKey, v ? '1' : '0')
    write(() => localStorage, storageKey, v ? '1' : '0')
  })
  return flag
}
