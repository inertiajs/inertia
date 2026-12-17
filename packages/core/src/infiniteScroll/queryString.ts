import { hrefToUrl, router, urlHasProtocol, urlToString } from '..'
import debounce from '../debounce'
import { getElementsInViewportFromCollection } from '../domUtils'
import { eventHandler } from '../eventHandler'
import { page as currentPage } from '../page'
import { getPageFromElement } from './elements'

// Batch the latest visible page from each list into a single replacement.
const updates = new Map<(params: URLSearchParams, item: HTMLElement) => void, HTMLElement>()
let waiting = false

const syncUrl = debounce(async () => {
  if (waiting) {
    return
  }

  // A visit can start another visit. Don't yield between the final check and replace().
  waiting = true
  while (currentPage.pendingUpdates.size) {
    await Promise.allSettled(currentPage.pendingUpdates)
  }
  waiting = false

  if (currentPage.isCleared()) {
    updates.clear()
    return
  }

  const currentUrl = currentPage.get().url
  const url = hrefToUrl(currentUrl)
  const initialUrl = url.href

  try {
    updates.forEach((item, update) => update(url.searchParams, item))
  } finally {
    updates.clear()
  }

  if (url.href !== initialUrl) {
    router.replace({ url: urlToString(url, urlHasProtocol(currentUrl)), preserveScroll: true, preserveState: true })
  }
}, 0)

/**
 * As users scroll through infinite content, this system updates the URL to reflect
 * which page they're currently viewing. It uses a "most visible page" calculation
 * so that the URL reflects whichever page has the most visible items.
 */
export const useInfiniteScrollQueryString = (options: {
  getPageName: () => string
  getItemsElement: () => HTMLElement
  shouldPreserveUrl: () => boolean
}) => {
  let enabled = true

  const updateQueryString = (params: URLSearchParams, itemElement: HTMLElement) => {
    const itemsElement = options.getItemsElement()

    if (options.shouldPreserveUrl() || !itemsElement?.contains(itemElement)) {
      return
    }

    // Count how many items from each page are currently visible in the viewport
    const pageMap = new Map<string, number>()
    const elements = [...itemsElement.children] as HTMLElement[]

    getElementsInViewportFromCollection(elements, itemElement).forEach((element) => {
      const page = getPageFromElement(element) ?? '1'

      if (pageMap.has(page)) {
        pageMap.set(page, pageMap.get(page)! + 1)
      } else {
        pageMap.set(page, 1)
      }
    })

    // Find the page with the most visible items - this becomes the "current" page
    const sortedPages = Array.from(pageMap.entries()).sort((a, b) => b[1] - a[1])
    const mostVisiblePage = sortedPages[0]?.[0]

    if (mostVisiblePage === '1') {
      params.delete(options.getPageName())
    } else if (mostVisiblePage !== undefined) {
      params.set(options.getPageName(), mostVisiblePage)
    }
  }

  const onItemIntersected = debounce((itemElement: HTMLElement) => {
    if (enabled && !options.shouldPreserveUrl()) {
      updates.set(updateQueryString, itemElement)
      syncUrl()
    }
  }, 250)

  const discard = () => {
    onItemIntersected.cancel()
    updates.delete(updateQueryString)
  }

  const unsubscribe = typeof window !== 'undefined' ? eventHandler.on('popstate', discard) : undefined

  return {
    onItemIntersected,
    cancel: () => {
      enabled = false
      discard()
      unsubscribe?.()
    },
  }
}
