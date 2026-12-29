import { parseRoute } from '../routes'
import { readState } from '../urlState'

/** The picker state a ranking page URL (under the test base, `/`) opens with. */
export function readHref(href: string) {
  const url = new URL(href, 'https://example.test')
  const route = parseRoute(url.pathname, '/')
  if (route.page !== 'rankings') throw new Error(`Not a ranking page: ${href}`)
  return readState(url.searchParams, route)
}
