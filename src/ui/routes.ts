/**
 * The site's pages and their paths. Paths are relative to the site's base (`/` or `/<repo>/` on
 * GitHub Pages) and end in a slash, matching the `index.html` copies the build writes for each
 * page (see `build/pages.ts`), so a page can be loaded or linked directly.
 */
import {
  getMetric,
  getProjection,
  stateBySlug,
  stateSlug,
  type MetricId,
  type ProjectionId,
  type State,
} from '@/lib'
import { METRIC_SLUGS, PROJECTION_SLUGS, metricBySlug, projectionBySlug } from './publicNames'
import { DEFAULT_STATE } from './urlState'

/**
 * The ranking page is at `rankings/<metric>/<projection>/`, by public names. Without them (the
 * site's root, `rankings/`, or a metric alone), the page fills in the defaults and moves to its
 * full path.
 */
export type Route =
  | { page: 'rankings'; metricId?: MetricId; projection?: ProjectionId }
  | { page: 'states' }
  | { page: 'state'; state: State }
  | { page: 'not-found' }

/** The page for a path under `base` (both as in `location.pathname` and `BASE_URL`). */
export function parseRoute(pathname: string, base: string): Route {
  const root = base.endsWith('/') ? base : `${base}/`
  // The base without its slash is the same page (`/repo` for `/repo/`).
  if (pathname === root.slice(0, -1)) return { page: 'rankings' }
  if (!pathname.startsWith(root)) return { page: 'not-found' }
  const parts = pathname.slice(root.length).split('/').filter(Boolean)
  if (parts.length === 0 || (parts.length === 1 && parts[0] === 'index.html'))
    return { page: 'rankings' }
  if (parts[0] === 'rankings') return rankingsRoute(parts.slice(1).map(decodeURIComponent))
  if (parts[0] !== 'states' || parts.length > 2) return { page: 'not-found' }
  if (parts.length === 1) return { page: 'states' }
  const state = stateBySlug(decodeURIComponent(parts[1]!))
  return state ? { page: 'state', state } : { page: 'not-found' }
}

function rankingsRoute([m, p, ...rest]: string[]): Route {
  const metricId = m === undefined ? undefined : metricBySlug(m)
  const projection = p === undefined ? undefined : projectionBySlug(p)
  if (rest.length || (m !== undefined && !metricId) || (p !== undefined && !projection))
    return { page: 'not-found' }
  return {
    page: 'rankings',
    ...(metricId && { metricId }),
    ...(projection && { projection }),
  }
}

/**
 * The path of a page under `base`, with a query string if given. The ranking page's always has its
 * metric and projection, defaults filling in for any not given.
 */
export function routePath(route: Exclude<Route, { page: 'not-found' }>, base: string, query = '') {
  const root = base.endsWith('/') ? base : `${base}/`
  const path =
    route.page === 'rankings'
      ? `${root}rankings/${METRIC_SLUGS[route.metricId ?? DEFAULT_STATE.metricId]}/${PROJECTION_SLUGS[route.projection ?? DEFAULT_STATE.projection]}/`
      : route.page === 'states'
        ? `${root}states/`
        : `${root}states/${stateSlug(route.state)}/`
  return query ? `${path}?${query}` : path
}

/** The browser tab's title for a page. `build/pages.ts` writes the same titles into each page. */
export function routeTitle(route: Route): string {
  const site = 'Squarest States'
  if (route.page === 'states') return `States · ${site}`
  if (route.page === 'state') return `${route.state.name} · ${site}`
  if (route.page === 'not-found') return `Page not found · ${site}`
  if (route.metricId && route.projection)
    return rankingsTitle(getMetric(route.metricId).name, getProjection(route.projection).name)
  return site
}

/** A ranking page's title, from its metric's and projection's names. */
export const rankingsTitle = (metric: string, projection: string) =>
  `${metric} · ${projection} · Squarest States`
