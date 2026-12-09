import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useStoredChoice, useStoredFlag } from '../storedFlag'

const KEY = 'square-states:test'

/** In-memory Storage. Node's own (experimental) web storage globals hide jsdom's in tests. */
function memoryStorage(): Storage {
  const m = new Map<string, string>()
  return {
    get length() {
      return m.size
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  }
}

describe('useStoredFlag', () => {
  beforeEach(() => {
    vi.stubGlobal('sessionStorage', memoryStorage())
    vi.stubGlobal('localStorage', memoryStorage())
  })
  afterEach(() => vi.unstubAllGlobals())

  it('writes to both storages', async () => {
    const flag = useStoredFlag('test')
    flag.value = true
    await nextTick()
    expect(sessionStorage.getItem(KEY)).toBe('1')
    expect(localStorage.getItem(KEY)).toBe('1')
  })

  it('prefers the session value, falling back to local for a new tab', () => {
    localStorage.setItem(KEY, '1')
    expect(useStoredFlag('test').value).toBe(true)
    sessionStorage.setItem(KEY, '0')
    expect(useStoredFlag('test').value).toBe(false)
  })

  it('stores a choice, ignoring values that are no longer options', async () => {
    localStorage.setItem(KEY, 'furlongs')
    const units = useStoredChoice('test', ['metric', 'us'] as const, 'metric')
    expect(units.value).toBe('metric')
    units.value = 'us'
    await nextTick()
    expect(sessionStorage.getItem(KEY)).toBe('us')
    expect(useStoredChoice('test', ['metric', 'us'] as const, 'metric').value).toBe('us')
  })
})
