import { readonly, shallowRef } from 'vue'
import { parseRoute, routePath, type Route } from '@/ui/routes'

const base = import.meta.env.BASE_URL
const current = shallowRef<Route>(parseRoute(location.pathname, base))
/**
 * Counts visits: links followed and Back or Forward, but not `replaceUrl`. A page that reads its
 * URL only when it starts (the ranking page) is keyed by it, so a link to the page it's on (the
 * Rankings tab) starts it afresh.
 */
const visits = shallowRef(0)
let listening = false

/**
 * The current page, from the address bar, kept in step with Back and Forward. Links between pages
 * go through `navigate` (or `followLink` on a link's click) so the page changes without a reload.
 */
export function useRoute() {
  if (!listening) {
    listening = true
    addEventListener('popstate', () => {
      current.value = parseRoute(location.pathname, base)
      visits.value++
    })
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
  visits.value++
  scrollTo(0, 0)
}

/** The visit count (see `visits`), for keying a page by it. */
export const useVisits = () => readonly(visits)

/**
 * Change the address bar to a URL of the same page (path and query) without a new history entry,
 * as the ranking page does when its options change; the route, and so the title, follow.
 */
export function replaceUrl(href: string) {
  const url = new URL(href, location.href)
  history.replaceState(history.state, '', url.pathname + url.search + url.hash)
  current.value = parseRoute(url.pathname, base)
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
