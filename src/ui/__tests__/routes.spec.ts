import { describe, expect, it } from 'vitest'
import { STATES, stateBySlug, stateSlug } from '@/lib'
import { parseRoute, routePath, routeTitle } from '../routes'

const ohio = STATES.find((s) => s.code === 'OH')!
const nh = STATES.find((s) => s.code === 'NH')!

describe('state slugs', () => {
  it('are lowercase names joined by hyphens, and unique', () => {
    expect(stateSlug(nh)).toBe('new-hampshire')
    expect(new Set(STATES.map(stateSlug)).size).toBe(STATES.length)
  })

  it('find their state, in any case', () => {
    expect(stateBySlug('new-hampshire')).toBe(nh)
    expect(stateBySlug('New-Hampshire')).toBe(nh)
    expect(stateBySlug('oh')).toBeUndefined()
  })
})

describe.each(['/', '/square-states/'])('routes under base %s', (base) => {
  it('round-trips every page through its path', () => {
    for (const route of [
      { page: 'rankings' } as const,
      { page: 'states' } as const,
      ...STATES.map((state) => ({ page: 'state', state }) as const),
    ])
      expect(parseRoute(routePath(route, base), base)).toEqual(route)
  })

  it('accepts paths without the trailing slash, and index.html for the rankings', () => {
    expect(parseRoute(`${base}states`, base)).toEqual({ page: 'states' })
    expect(parseRoute(`${base}states/ohio`, base)).toEqual({ page: 'state', state: ohio })
    expect(parseRoute(`${base}index.html`, base)).toEqual({ page: 'rankings' })
  })

  it('finds no page for unknown paths', () => {
    for (const path of ['states/atlantis/', 'states/ohio/more/', 'about/', 'states/OH/x'])
      expect(parseRoute(base + path, base)).toEqual({ page: 'not-found' })
  })

  it('adds a query string when given', () => {
    expect(routePath({ page: 'rankings' }, base, 'state=OH')).toBe(`${base}?state=OH`)
  })
})

describe('routes', () => {
  it('treat the base without its slash as the rankings, and paths outside it as not found', () => {
    expect(parseRoute('/square-states', '/square-states/')).toEqual({ page: 'rankings' })
    expect(parseRoute('/other/states/', '/square-states/')).toEqual({ page: 'not-found' })
  })

  it('give each page a title', () => {
    expect(routeTitle({ page: 'rankings' })).toBe('Squarest States')
    expect(routeTitle({ page: 'state', state: ohio })).toBe('Ohio · Squarest States')
  })
})
