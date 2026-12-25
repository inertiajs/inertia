import { expect, it, vi } from 'vitest'
import { eventHandler } from '../src/eventHandler'
import { useInfiniteScrollQueryString } from '../src/infiniteScroll/queryString'

it('does not retain an InfiniteScroll listener across server renders', () => {
  const on = vi.spyOn(eventHandler, 'on')
  try {
    useInfiniteScrollQueryString({
      getPageName: () => 'page',
      getItemsElement: () => document.body,
      shouldPreserveUrl: () => false,
    })
    expect(on).not.toHaveBeenCalled()
  } finally {
    on.mockRestore()
  }
})
