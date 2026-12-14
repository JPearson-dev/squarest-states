import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { forgetStored, useSessionValues, useStoredChoice, useStoredFlag } from '../storedFlag'

const KEY = 'squarest-states:test'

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
  afterEach(() => {
    forgetStored()
    vi.unstubAllGlobals()
  })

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
    forgetStored() // a reload
    sessionStorage.setItem(KEY, '0')
    expect(useStoredFlag('test').value).toBe(false)
  })

  it('shares one value between callers', () => {
    const a = useStoredFlag('test')
    const b = useStoredFlag('test')
    a.value = true
    expect(b.value).toBe(true)
  })

  it('stores a choice, ignoring values that are no longer options', async () => {
    localStorage.setItem(KEY, 'furlongs')
    const units = useStoredChoice('test', ['metric', 'us'] as const, 'metric')
    expect(units.value).toBe('metric')
    units.value = 'us'
    await nextTick()
    expect(sessionStorage.getItem(KEY)).toBe('us')
    forgetStored()
    expect(useStoredChoice('test', ['metric', 'us'] as const, 'metric').value).toBe('us')
  })
})

describe('useSessionValues', () => {
  beforeEach(() => {
    vi.stubGlobal('sessionStorage', memoryStorage())
    vi.stubGlobal('localStorage', memoryStorage())
  })
  afterEach(() => {
    forgetStored()
    vi.unstubAllGlobals()
  })

  it('keeps values in this session only', async () => {
    const values = useSessionValues('test')
    values.value = { ...values.value, orientation: 'rotated' }
    await nextTick()
    expect(JSON.parse(sessionStorage.getItem(KEY)!)).toEqual({ orientation: 'rotated' })
    expect(localStorage.getItem(KEY)).toBeNull()
    forgetStored()
    expect(useSessionValues('test').value).toEqual({ orientation: 'rotated' })
  })

  it('drops values that are not strings or booleans, and unparseable data', () => {
    sessionStorage.setItem(KEY, JSON.stringify({ a: 'x', b: true, c: 3, d: null }))
    expect(useSessionValues('test').value).toEqual({ a: 'x', b: true })
    for (const bad of ['{not json', '["x"]']) {
      forgetStored()
      sessionStorage.setItem(KEY, bad)
      expect(useSessionValues('test').value).toEqual({})
    }
  })
})
