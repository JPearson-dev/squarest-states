import { readonly, shallowRef } from 'vue'
import { parseRoute, routePath, type Route } from '@/ui/routes'

const base = import.meta.env.BASE_URL
const current = shallowRef<Route>(parseRoute(location.pathname, base))
let listening = false

/**
 * The current page, from the address bar, kept in step with Back and Forward. Links between pages
 * go through `navigate` (or `followLink` on a link's click) so the page changes without a reload.
 */
export function useRoute() {
  if (!listening) {
    listening = true
    addEventListener('popstate', () => (current.value = parseRoute(location.pathname, base)))
  }
  return readonly(current)
}

/** Go to a page's URL (path and query) without reloading, scrolled to the top. */
export function navigate(href: string) {
  const url = new URL(href, location.href)
  if (url.origin !== location.origin) {
    location.href = url.href
    return
  }
  history.pushState(null, '', url.pathname + url.search + url.hash)
  current.value = parseRoute(url.pathname, base)
  scrollTo(0, 0)
}

/**
 * Click handler for a link to another page of the site: navigates in place for a plain click,
 * leaving modified clicks (new tab or window) and other buttons to the browser.
 */
export function followLink(e: MouseEvent) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
    return
  const href = (e.currentTarget as Element).getAttribute('href')
  if (!href) return
  e.preventDefault()
  navigate(href)
}

/** The URL of a page of the site (see `routePath`). */
export const hrefOf = (route: Exclude<Route, { page: 'not-found' }>, query = '') =>
  routePath(route, base, query)
