import { expect, Page, Route, test } from '@playwright/test'
import { consoleMessages, requests } from './support'

const isPrefetchPage = async (page: Page, id: number) => {
  await page.waitForURL(`prefetch/${id}`)
  await expect(page.getByText(`This is page ${id}`)).toBeVisible()
}

const isPrefetchSwrPage = async (page: Page, id: number) => {
  await page.waitForURL(`prefetch/swr/${id}`)
  await expect(page.getByText(`This is page ${id}`)).toBeVisible()
}

const hoverAndClick = async (page: Page, buttonText: string, id: number) => {
  const prefetchPromise = page.waitForResponse(`prefetch/swr/${id}`)
  await page.getByRole('link', { name: buttonText, exact: true }).hover()
  await prefetchPromise
  await page.getByRole('link', { name: buttonText, exact: true }).click()
  await isPrefetchSwrPage(page, id)
}

test('will not prefetch current page', async ({ page }) => {
  // These three prefetch requests should be made on mount
  const prefetch2 = page.waitForResponse('prefetch/2')
  const prefetch4 = page.waitForResponse('prefetch/4')
  const prefetch5 = page.waitForResponse('prefetch/5')

  await page.goto('prefetch/1')

  const request2 = await prefetch2
  const request4 = await prefetch4
  const request5 = await prefetch5

  expect(request2.request().headers().purpose).toBe('prefetch')
  expect(request4.request().headers().purpose).toBe('prefetch')
  expect(request5.request().headers().purpose).toBe('prefetch')

  requests.listen(page)
  await page.getByRole('link', { name: 'On Hover (Default)' }).hover()
  await page.waitForTimeout(100)
  // This is the page we're already on, so it shouldn't make a request
  await expect(requests.requests.length).toBe(0)
})

test('removes single-use prefetch from cache when cacheFor is 0', async ({ page }) => {
  const prefetch5 = page.waitForResponse('prefetch/5')

  await page.goto('prefetch/1')
  await prefetch5

  requests.listen(page)
  await page.getByRole('link', { name: 'On Mount (Once)' }).click()
  await isPrefetchPage(page, 5)
  await expect(requests.requests.length).toBe(0)

  // Now that we've used it, it should be removed from the cache
  await page.getByRole('link', { name: 'On Mount (Once)' }).click()
  await expect.poll(() => requests.requests.length).toBe(1)
})

test('can prefetch using link props', async ({ page }) => {
  // These two prefetch requests should be made on mount
  const prefetch2 = page.waitForResponse('prefetch/2')
  const prefetch4 = page.waitForResponse('prefetch/4')

  await page.goto('prefetch/1')

  // These two prefetch requests should be made on mount
  await prefetch2
  await prefetch4

  requests.listen(page)

  await page.getByRole('link', { name: 'On Mount', exact: true }).click()
  await isPrefetchPage(page, 2)
  await expect(requests.requests.length).toBe(0)

  await page.getByRole('link', { name: 'On Hover + Mount' }).click()
  await isPrefetchPage(page, 4)
  await expect(requests.requests.length).toBe(0)

  await page.getByRole('link', { name: 'On Click' }).hover()
  const prefetch3 = page.waitForResponse('prefetch/3')
  await page.mouse.down()
  await prefetch3
  await expect(page).toHaveURL('prefetch/4')
  requests.listen(page)
  await page.mouse.up()
  await isPrefetchPage(page, 3)
  await expect(requests.requests.length).toBe(0)

  // Wait for mount-based prefetches to settle before testing hover behavior
  await page.waitForLoadState('networkidle')

  requests.listen(page)
  await page.getByRole('link', { name: 'On Hover (Default)' }).hover()
  await page.getByRole('link', { name: 'On Click' }).hover()
  // If they just do a quick hover, it shouldn't make the request
  await expect(requests.requests.length).toBe(0)

  const prefetch1 = page.waitForResponse('prefetch/1')
  await page.getByRole('link', { name: 'On Hover (Default)' }).hover()
  await prefetch1
  await expect(page).toHaveURL('prefetch/3')

  requests.listen(page)
  await page.getByRole('link', { name: 'On Hover (Default)' }).click()
  await isPrefetchPage(page, 1)
  await expect(requests.requests.length).toBe(0)

  // Wait for the cache to timeout on the combo link
  await page.waitForTimeout(1200)

  const prefetch4b = page.waitForResponse('prefetch/4')
  await page.getByRole('link', { name: 'On Hover + Mount' }).hover()
  await prefetch4b
  await expect(page).toHaveURL('prefetch/1')

  requests.listen(page)
  await page.getByRole('link', { name: 'On Hover + Mount' }).click()
  await isPrefetchPage(page, 4)
  await expect(requests.requests.length).toBe(0)
})

test('can prefetch using link props with keyboard events', async ({ page }) => {
  // These two prefetch requests should be made on mount
  const prefetch2 = page.waitForResponse('prefetch/2')
  const prefetch4 = page.waitForResponse('prefetch/4')

  await page.goto('prefetch/1')

  // These two prefetch requests should be made on mount
  await prefetch2
  await prefetch4

  // Keyboard activation with Enter
  await page.getByRole('link', { name: 'On Enter' }).focus()
  const prefetch6 = page.waitForResponse('prefetch/6')
  await page.keyboard.down('Enter')
  await prefetch6
  await expect(page).toHaveURL('prefetch/1')
  requests.listen(page)
  await page.keyboard.up('Enter')
  await isPrefetchPage(page, 6)
  await expect(requests.requests.length).toBe(0)

  // Keyboard activation with Spacebar on link (nothing happens)
  await page.getByRole('link', { name: 'On Click' }).focus()
  await page.keyboard.down(' ')
  await expect(page).toHaveURL('prefetch/6')
  requests.listen(page)
  await page.keyboard.up(' ')
  await expect(requests.requests.length).toBe(0)

  // Keyboard activation with Spacebar on button
  await page.getByRole('button', { name: 'On Spacebar' }).focus()
  const prefetch7 = page.waitForResponse('prefetch/7')
  await page.keyboard.down(' ')
  await prefetch7
  await expect(page).toHaveURL('prefetch/6')
  requests.listen(page)
  await page.keyboard.up(' ')
  await isPrefetchPage(page, 7)
  await expect(requests.requests.length).toBe(0)

  // Keyboard activation with Enter on button
  await page.goto('prefetch/1')
  await page.getByRole('button', { name: 'On Spacebar' }).focus()
  const prefetch7b = page.waitForResponse('prefetch/7')
  await page.keyboard.down('Enter')
  await prefetch7b
  await expect(page).toHaveURL('prefetch/1')
  requests.listen(page)
  await page.keyboard.up('Enter')
  await isPrefetchPage(page, 7)
  await expect(requests.requests.length).toBe(0)
})

test('does not navigate or prefetch on secondary button click when using prefetch="click"', async ({
  page,
  browserName,
}) => {
  // Skip on WebKit
  if (browserName === 'webkit') {
    return test.skip('Bug in Playwright + WebKit causing the context menu to stick around')
  }

  // These two prefetch requests should be made on mount
  const prefetch2 = page.waitForResponse('prefetch/2')
  const prefetch4 = page.waitForResponse('prefetch/4')

  await page.goto('prefetch/1')

  await prefetch2
  await prefetch4

  const link = page.getByRole('link', { name: 'On Click', exact: true })
  await expect(link).toBeVisible()

  requests.listen(page)

  // Right-click (secondary button) should not trigger navigation or prefetch
  await link.click({ button: 'right' })
  await page.waitForTimeout(100)
  await expect(requests.requests.length).toBe(0)
  await expect(page).toHaveURL('prefetch/1')

  // Middle-click should also not trigger navigation or prefetch
  await link.click({ button: 'middle' })
  await page.waitForTimeout(100)
  await expect(requests.requests.length).toBe(0)
  await expect(page).toHaveURL('prefetch/1')

  // Left-click should work normally (mousedown prefetches, mouseup navigates)
  await link.hover()
  const prefetch3b = page.waitForResponse('prefetch/3')
  await page.mouse.down()
  await prefetch3b
  await expect(page).toHaveURL('prefetch/1')
  requests.listen(page)
  await page.mouse.up()
  await isPrefetchPage(page, 3)
  await expect(requests.requests.length).toBe(0)
})

test('can cache links with single cache value', async ({ page }) => {
  await page.goto('prefetch/swr/1')

  requests.listen(page)

  // Click back and forth a couple of times to ensure no requests go out
  await hoverAndClick(page, '1s Expired (Number)', 3)
  await expect(requests.requests.length).toBe(1)
  const lastLoaded1 = await page.locator('#last-loaded').textContent()

  await hoverAndClick(page, '1s Expired', 2)
  await isPrefetchSwrPage(page, 2)
  await expect(requests.requests.length).toBe(2)
  const lastLoaded2 = await page.locator('#last-loaded').textContent()

  requests.listen(page)

  await page.getByRole('link', { exact: true, name: '1s Expired (Number)' }).click()
  await isPrefetchSwrPage(page, 3)
  await expect(requests.requests.length).toBe(0)
  const lastLoaded1New = await page.locator('#last-loaded').textContent()
  await expect(lastLoaded1).toBe(lastLoaded1New)

  await page.getByRole('link', { exact: true, name: '1s Expired' }).click()
  await isPrefetchSwrPage(page, 2)
  await expect(requests.requests.length).toBe(0)
  const lastLoaded2New = await page.locator('#last-loaded').textContent()
  await expect(lastLoaded2).toBe(lastLoaded2New)

  // Wait for cache to expire
  await page.waitForTimeout(1200)

  requests.listenForFinished(page)

  await hoverAndClick(page, '1s Expired (Number)', 3)
  await expect.poll(() => requests.finished.length).toBe(1)
  const lastLoaded1Fresh = await page.locator('#last-loaded').textContent()
  await expect(lastLoaded1).not.toBe(lastLoaded1Fresh)

  await hoverAndClick(page, '1s Expired', 2)
  await expect.poll(() => requests.finished.length).toBe(2)
  const lastLoaded2Fresh = await page.locator('#last-loaded').textContent()
  await expect(lastLoaded2).not.toBe(lastLoaded2Fresh)
})

test.describe('UrlMethodPair prefetch support', () => {
  test.beforeEach(async ({ page }) => {
    // Clear any existing cache before each test
    await page.goto('prefetch/wayfinder')
    await page.locator('#flush-all').click()
    await page.waitForTimeout(100)

    // Verify the cache is actually cleared
    await expect(page.locator('#is-prefetched')).toHaveText('false')
    await expect(page.locator('#is-prefetching')).toHaveText('false')
  })

  test('can prefetch with UrlMethodPair', async ({ page }) => {
    await expect(page.locator('#is-prefetched')).toHaveText('false')
    await expect(page.locator('#is-prefetching')).toHaveText('false')

    const prefetchPromise = page.waitForResponse((response) => response.url().includes('prefetch/swr/4'))
    await page.locator('#test-prefetch').click()

    await expect(page.locator('#is-prefetching')).toHaveText('true')
    await expect(page.locator('#is-prefetched')).toHaveText('false')

    await prefetchPromise

    await expect(page.locator('#is-prefetched')).toHaveText('true')
    await expect(page.locator('#is-prefetching')).toHaveText('false')
  })

  test('can use flush with UrlMethodPair', async ({ page }) => {
    const swrResponse = page.waitForResponse((response) => response.url().includes('prefetch/swr/4'))
    await page.locator('#test-prefetch').click()
    await swrResponse

    await expect(page.locator('#is-prefetched')).toHaveText('true')

    await page.locator('#test-flush').click()
    await expect(page.locator('#is-prefetched')).toHaveText('false')
  })
})

test('can prefetch QUERY links to the current page keyed by their data', async ({ page }) => {
  await page.goto('prefetch/query')
  await expect(page.locator('#results')).toHaveText('Results for: nothing')

  requests.listen(page)

  const applePrefetch = page.waitForResponse((response) => response.request().method() === 'QUERY')
  await page.getByRole('button', { name: 'Search Apple' }).hover()
  const appleResponse = await applePrefetch

  expect(appleResponse.request().headers().purpose).toBe('prefetch')
  expect(appleResponse.request().postDataJSON()).toEqual({ term: 'apple' })

  const bananaPrefetch = page.waitForResponse((response) => response.request().method() === 'QUERY')
  await page.getByRole('button', { name: 'Search Banana' }).hover()
  const bananaResponse = await bananaPrefetch

  expect(bananaResponse.request().postDataJSON()).toEqual({ term: 'banana' })
  await expect(page.locator('#results')).toHaveText('Results for: nothing')

  await page.getByRole('button', { name: 'Search Apple' }).click()
  await expect(page.locator('#results')).toHaveText('Results for: apple')

  await page.getByRole('button', { name: 'Search Banana' }).click()
  await expect(page.locator('#results')).toHaveText('Results for: banana')

  await expect(requests.requests).toHaveLength(2)
})

test.describe('cancelled prefetches', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.addEventListener('unhandledrejection', () => {
        throw new Error('Unhandled promise rejection')
      })
    })
  })

  const holdPrefetchResponses = (page: Page) =>
    page.route('**/prefetch/swr/1', (route) => {
      if (route.request().headers().purpose !== 'prefetch') {
        return route.continue()
      }
    })

  for (const flush of ['Flush', 'Flush By Cache Tags', 'Flush All'] as const) {
    test(`can visit after cancellation and ${flush.toLowerCase()}`, async ({ page }) => {
      await page.goto('prefetch/cancelled')
      consoleMessages.listen(page)
      requests.listen(page)
      await holdPrefetchResponses(page)

      const cancelAndFlush = async () => {
        await page.getByRole('button', { name: 'Prefetch', exact: true }).click()
        await expect(page.locator('#prefetch-status')).toHaveText('yes')

        await page.getByRole('button', { name: 'Cancel Prefetch' }).click()
        await page.getByRole('button', { name: flush, exact: true }).click()

        await expect(page.locator('#prefetch-status')).toHaveText('no')
        await expect(page.locator('#cache-status')).toHaveText('no')
      }

      await cancelAndFlush()

      // A second round proves the first cancellation didn't leave the URL unprefetchable
      await cancelAndFlush()

      await page.getByRole('button', { name: 'Visit', exact: true }).click()
      await isPrefetchSwrPage(page, 1)
      expect(requests.requests.filter((request) => request.headers().purpose !== 'prefetch')).toHaveLength(1)
      expect(consoleMessages.errors).toEqual([])
    })
  }

  test('can cancel synchronously from onCancelToken', async ({ page }) => {
    await page.goto('prefetch/cancelled')
    consoleMessages.listen(page)

    await page.getByRole('button', { name: 'Prefetch And Cancel', exact: true }).click()
    await expect(page.locator('#prefetch-status')).toHaveText('no')

    await page.getByRole('button', { name: 'Visit', exact: true }).click()
    await isPrefetchSwrPage(page, 1)
    expect(consoleMessages.errors).toEqual([])
  })

  test('keeps a replacement prefetch after cancellation', async ({ page }) => {
    await page.goto('prefetch/cancelled')
    consoleMessages.listen(page)
    await holdPrefetchResponses(page)

    await page.getByRole('button', { name: 'Prefetch With Replacement' }).click()
    await expect(page.locator('#prefetch-status')).toHaveText('yes')
    const original = await page.locator('#prefetch-id').textContent()

    await page.getByRole('button', { name: 'Cancel Prefetch' }).click()

    await expect(page.locator('#prefetch-status')).toHaveText('yes')
    await expect(page.locator('#prefetch-id')).not.toHaveText(original!)
    expect(consoleMessages.errors).toEqual([])
  })

  test('can replace a prefetch cancelled synchronously from onCancelToken', async ({ page }) => {
    await page.goto('prefetch/cancelled')
    consoleMessages.listen(page)

    await page.getByRole('button', { name: 'Prefetch And Cancel With Replacement' }).click()
    await expect(page.locator('#cache-status')).toHaveText('yes')

    await page.getByRole('button', { name: 'Visit', exact: true }).click()
    await isPrefetchSwrPage(page, 1)
    expect(consoleMessages.errors).toEqual([])
  })

  test('handles cancellation after a visit starts using the prefetch', async ({ page }) => {
    await page.goto('prefetch/cancelled')
    consoleMessages.listen(page)
    await holdPrefetchResponses(page)

    await page.getByRole('button', { name: 'Prefetch', exact: true }).click()
    await expect(page.locator('#prefetch-status')).toHaveText('yes')

    await page.getByRole('button', { name: 'Visit', exact: true }).click()
    await page.getByRole('button', { name: 'Cancel Prefetch' }).click()

    await expect(page.locator('#visit-events')).toHaveText('cancel,finish')
    expect(consoleMessages.errors).toEqual([])

    await page.getByRole('button', { name: 'Visit', exact: true }).click()
    await isPrefetchSwrPage(page, 1)
    expect(consoleMessages.errors).toEqual([])
  })
})

test.describe('unexpected prefetch response errors', () => {
  for (const visit of [false, true]) {
    test(`reports the error ${visit ? 'with' : 'without'} a waiting visit`, async ({ page }) => {
      await page.goto('prefetch/cancelled')
      consoleMessages.listen(page)

      let releaseResponse: () => void = () => {}
      const responseReady = new Promise<void>((resolve) => {
        releaseResponse = resolve
      })

      await page.route('**/prefetch/swr/1', async (route) => {
        await responseReady
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'X-Inertia': 'true' },
          body: 'null',
        })
      })

      await page.getByRole('button', { name: 'Prefetch', exact: true }).click()
      await expect(page.locator('#prefetch-status')).toHaveText('yes')

      if (visit) {
        await page.getByRole('button', { name: 'Visit', exact: true }).click()
      }

      releaseResponse()

      await expect.poll(() => consoleMessages.errors.length).toBeGreaterThan(0)
      await expect(page.locator('#prefetch-status')).toHaveText('no')
    })
  }
})

test('can visit the page when prefetching has failed due to network error', async ({ page, browser }) => {
  await page.goto('prefetch/after-error')

  page.context().setOffline(true)
  await page.getByRole('button', { name: 'Prefetch Page' }).click()

  page.context().setOffline(false)

  requests.listen(page)
  await page.getByRole('button', { name: 'Visit Page' }).click()

  await isPrefetchSwrPage(page, 1)
})

test('displays the error modal correctly when prefetching a non-Inertia response', async ({ page }) => {
  await page.goto('prefetch/after-error')

  const prefetchPromise = page.waitForResponse('/non-inertia')
  await page.getByRole('button', { name: 'Prefetch Non-Inertia' }).click()
  await prefetchPromise

  await page.getByRole('button', { name: 'Visit Non-Inertia' }).click()

  await expect(page.frameLocator('iframe').getByText('This is a page that does not')).toBeVisible()
  await expect(page.frameLocator('iframe').locator('body')).toContainText(
    'This is a page that does not have the Inertia app loaded.',
  )
})

const submitButtonTexts = ['Submit to Same URL', 'Submit to Other URL']

submitButtonTexts.forEach((buttonText) => {
  test.describe('prefetch cache is invalidated after form submission redirect', () => {
    test(buttonText, async ({ page }) => {
      await page.goto('prefetch/test-page')

      const prefetchPromise = page.waitForResponse('/prefetch/form')
      await page.getByRole('link', { name: 'Go to Prefetch Form' }).hover()
      await prefetchPromise

      requests.listen(page)
      await page.getByRole('link', { name: 'Go to Prefetch Form' }).click()
      await page.waitForURL('/prefetch/form')
      await expect(requests.requests.length).toBe(0)

      const firstRandomValue = await page.locator('.random-value').textContent()
      expect(firstRandomValue).toBeTruthy()

      await page.getByRole('button', { name: buttonText }).click()
      await page.waitForURL('/prefetch/form')

      await page.waitForTimeout(100)
      const secondRandomValue = await page.locator('.random-value').textContent()
      expect(secondRandomValue).not.toBe(firstRandomValue)

      await page.getByRole('link', { name: 'Back to Test Page' }).click()
      await page.waitForURL('/prefetch/test-page')

      requests.listen(page)
      await page.getByRole('link', { name: 'Go to Prefetch Form' }).click()
      await page.waitForURL('/prefetch/form')

      const thirdRandomValue = await page.locator('.random-value').textContent()
      expect(thirdRandomValue).not.toBe(firstRandomValue)
    })
  })
})

test.skip('can do SWR when the link cacheFor prop has two values', async ({ page }) => {
  await page.goto('prefetch/swr/1')

  requests.listen(page)

  await hoverAndClick(page, '1s Stale, 2s Expired (Number)', 5)
  await expect(requests.requests.length).toBe(1)
  const lastLoaded1 = await page.locator('#last-loaded').textContent()

  await hoverAndClick(page, '1s Stale, 2s Expired', 4)
  await expect(requests.requests.length).toBe(2)
  const lastLoaded2 = await page.locator('#last-loaded').textContent()

  requests.listen(page)

  // Click back and forth a couple of times to ensure no requests go out
  await page.getByRole('link', { exact: true, name: '1s Stale, 2s Expired (Number)' }).click()
  await isPrefetchSwrPage(page, 5)
  await expect(requests.requests.length).toBe(0)
  const lastLoaded1New = await page.locator('#last-loaded').textContent()
  await expect(lastLoaded1).toBe(lastLoaded1New)

  await page.getByRole('link', { exact: true, name: '1s Stale, 2s Expired' }).click()
  await isPrefetchSwrPage(page, 4)
  await expect(requests.requests.length).toBe(0)
  const lastLoaded2New = await page.locator('#last-loaded').textContent()
  await expect(lastLoaded2).toBe(lastLoaded2New)

  // Wait for stale time to pass
  await page.waitForTimeout(1200)

  requests.listenForFinished(page)

  const promiseFor5 = page.waitForResponse('prefetch/swr/5')
  await page.getByRole('link', { exact: true, name: '1s Stale, 2s Expired (Number)' }).hover()
  await page.waitForTimeout(75)
  await page.getByRole('link', { exact: true, name: '1s Stale, 2s Expired (Number)' }).click()
  await isPrefetchSwrPage(page, 5)
  const lastLoaded1Stale = await page.locator('#last-loaded').textContent()
  await expect(lastLoaded1).toBe(lastLoaded1Stale)
  await promiseFor5

  //   await expect(requests.finished.length).toBe(1)
  await page.waitForTimeout(600)
  const lastLoaded1Fresh = await page.locator('#last-loaded').textContent()
  await expect(lastLoaded1).not.toBe(lastLoaded1Fresh)

  const promiseFor4 = page.waitForResponse('prefetch/swr/4')
  await page.getByRole('link', { exact: true, name: '1s Stale, 2s Expired' }).click()
  await isPrefetchSwrPage(page, 4)
  const lastLoaded2Stale = await page.locator('#last-loaded').textContent()
  await expect(lastLoaded2).toBe(lastLoaded2Stale)

  await promiseFor4
  //   await expect(requests.finished.length).toBe(2)
  await page.waitForTimeout(100)
  const lastLoaded2Fresh = await page.locator('#last-loaded').textContent()
  await expect(lastLoaded2).not.toBe(lastLoaded2Fresh)
})

test.describe('tags', () => {
  const isTagsPage = async (page: Page, id: number) => {
    await page.waitForURL(`prefetch/tags/${id}`)
    await expect(page.getByText(`This is tags page ${id}`)).toBeVisible()
  }

  test('can flush prefetch cache by tags', async ({ page }) => {
    await page.goto('prefetch/tags/1')

    const prefetch2 = page.waitForResponse('prefetch/tags/2')
    await page.getByRole('link', { name: 'User Page 2' }).hover()
    await page.waitForTimeout(75)
    await prefetch2

    const prefetch3 = page.waitForResponse('prefetch/tags/3')
    await page.getByRole('link', { name: 'Product Page 3' }).hover()
    await page.waitForTimeout(75)
    await prefetch3

    const prefetch6 = page.waitForResponse('prefetch/tags/6')
    await page.getByRole('link', { name: 'Untagged Page 6' }).hover()
    await page.waitForTimeout(75)
    await prefetch6

    requests.listen(page)
    await page.getByRole('link', { name: 'User Page 2' }).click()
    await isTagsPage(page, 2)
    await expect(requests.requests.length).toBe(0)

    requests.listen(page)
    await page.getByRole('link', { name: 'Product Page 3' }).click()
    await isTagsPage(page, 3)
    await expect(requests.requests.length).toBe(0)

    await page.getByRole('button', { name: 'Flush User Tags' }).click()

    requests.listen(page)
    await page.getByRole('link', { name: 'User Page 2' }).click()
    await isTagsPage(page, 2)
    await expect.poll(() => requests.requests.length).toBeGreaterThanOrEqual(1)

    requests.listen(page)
    await page.getByRole('link', { name: 'Product Page 3' }).click()
    await isTagsPage(page, 3)
    await expect(requests.requests.length).toBe(0)

    requests.listen(page)
    await page.getByRole('link', { name: 'Untagged Page 6' }).click()
    await isTagsPage(page, 6)
    await expect(requests.requests.length).toBe(0)
  })

  test('can flush multiple tags simultaneously', async ({ page }) => {
    await page.goto('prefetch/tags/1')

    const prefetch2 = page.waitForResponse('prefetch/tags/2')
    await page.getByRole('link', { name: 'User Page 2' }).hover()
    await page.waitForTimeout(75)
    await prefetch2

    const prefetch3 = page.waitForResponse('prefetch/tags/3')
    await page.getByRole('link', { name: 'Product Page 3' }).hover()
    await page.waitForTimeout(75)
    await prefetch3

    const prefetch5 = page.waitForResponse('prefetch/tags/5')
    await page.getByRole('link', { name: 'Admin Page 5' }).hover()
    await page.waitForTimeout(75)
    await prefetch5

    const prefetch6 = page.waitForResponse('prefetch/tags/6')
    await page.getByRole('link', { name: 'Untagged Page 6' }).hover()
    await page.waitForTimeout(75)
    await prefetch6

    requests.listen(page)
    await page.getByRole('link', { name: 'User Page 2' }).click()
    await isTagsPage(page, 2)
    await expect(requests.requests.length).toBe(0)

    requests.listen(page)
    await page.getByRole('link', { name: 'Product Page 3' }).click()
    await isTagsPage(page, 3)
    await expect(requests.requests.length).toBe(0)

    requests.listen(page)
    await page.getByRole('link', { name: 'Admin Page 5' }).click()
    await isTagsPage(page, 5)
    await expect(requests.requests.length).toBe(0)

    requests.listen(page)
    await page.getByRole('link', { name: 'Untagged Page 6' }).click()
    await isTagsPage(page, 6)
    await expect(requests.requests.length).toBe(0)

    await page.getByRole('button', { name: 'Flush User + Product Tags' }).click()

    requests.listen(page)
    await page.getByRole('link', { name: 'User Page 2' }).click()
    await isTagsPage(page, 2)
    await expect.poll(() => requests.requests.length).toBeGreaterThanOrEqual(1)

    requests.listen(page)
    await page.getByRole('link', { name: 'Product Page 3' }).click()
    await isTagsPage(page, 3)
    await expect.poll(() => requests.requests.length).toBeGreaterThanOrEqual(1)

    requests.listen(page)
    await page.getByRole('link', { name: 'Admin Page 5' }).click()
    await isTagsPage(page, 5)
    await expect(requests.requests.length).toBe(0)

    requests.listen(page)
    await page.getByRole('link', { name: 'Untagged Page 6' }).click()
    await isTagsPage(page, 6)
    await expect(requests.requests.length).toBe(0)
  })

  const cacheTagPropTypes = ['string', 'array']

  cacheTagPropTypes.forEach((propType) => {
    test.describe(`(using ${propType})`, () => {
      test('can use programmatic router.prefetch with tags', async ({ page }) => {
        await page.goto(`prefetch/tags/1/${propType}`)

        const prefetch2 = page.waitForResponse('/prefetch/tags/2')
        const prefetch3 = page.waitForResponse('/prefetch/tags/3')
        const prefetch6 = page.waitForResponse('/prefetch/tags/6')

        await page.getByRole('button', { name: 'Programmatic Prefetch' }).click()

        await prefetch2
        await prefetch3
        await prefetch6

        requests.listen(page)
        await page.getByRole('link', { name: 'User Page 2' }).click()
        await isTagsPage(page, 2)
        await expect(requests.requests.length).toBe(0)

        requests.listen(page)
        await page.getByRole('link', { name: 'Product Page 3' }).click()
        await isTagsPage(page, 3)
        await expect(requests.requests.length).toBe(0)

        requests.listen(page)
        await page.getByRole('link', { name: 'Untagged Page 6' }).click()
        await isTagsPage(page, 6)
        await expect(requests.requests.length).toBe(0)

        await page.getByRole('button', { name: 'Flush User Tags' }).click()

        requests.listen(page)
        await page.getByRole('link', { name: 'User Page 2' }).click()
        await isTagsPage(page, 2)
        await expect.poll(() => requests.requests.length).toBeGreaterThanOrEqual(1)

        requests.listen(page)
        await page.getByRole('link', { name: 'Product Page 3' }).click()
        await isTagsPage(page, 3)
        await expect(requests.requests.length).toBe(0)

        requests.listen(page)
        await page.getByRole('link', { name: 'Untagged Page 6' }).click()
        await isTagsPage(page, 6)
        await expect(requests.requests.length).toBe(0)
      })

      test('can use useForm with invalidate option', async ({ page }) => {
        await page.goto(`prefetch/tags/1/${propType}`)

        const prefetchUser = page.waitForResponse('/prefetch/tags/2')
        await page.getByRole('link', { name: 'User Page 2' }).hover()
        await page.waitForTimeout(100)
        await prefetchUser

        const prefetchProduct = page.waitForResponse('/prefetch/tags/3')
        await page.getByRole('link', { name: 'Product Page 3' }).hover()
        await page.waitForTimeout(100)
        await prefetchProduct

        const prefetchUntagged = page.waitForResponse('/prefetch/tags/6')
        await page.getByRole('link', { name: 'Untagged Page 6' }).hover()
        await page.waitForTimeout(100)
        await prefetchUntagged

        await page.fill('#form-name', 'Test User')
        await page.click('#submit-invalidate-user')

        await page.waitForURL('/dump/post')

        await page.goBack()

        await page.waitForLoadState('networkidle')
        requests.listen(page)
        await page.getByRole('link', { name: 'User Page 2' }).click()
        await isTagsPage(page, 2)
        await expect.poll(() => requests.requests.length).toBeGreaterThanOrEqual(1)

        await page.goBack()

        // The mouse is still over the previously clicked link, which may prefetch it again on
        // hover, so the checks below only count requests for the page being opened
        await page.waitForLoadState('networkidle')
        requests.listen(page)
        await page.getByRole('link', { name: 'Product Page 3' }).click()
        await isTagsPage(page, 3)
        expect(requests.requests.filter((request) => request.url().endsWith('/prefetch/tags/3'))).toHaveLength(0)

        await page.goBack()

        await page.waitForLoadState('networkidle')
        requests.listen(page)
        await page.getByRole('link', { name: 'Untagged Page 6' }).click()
        await isTagsPage(page, 6)
        expect(requests.requests.filter((request) => request.url().endsWith('/prefetch/tags/6'))).toHaveLength(0)
      })
    })
  })
})

test('fires the navigate event with cached set to true when a prefetched response is used', async ({ page }) => {
  const prefetchResponse = page.waitForResponse('/prefetch/navigate-event/cached')
  await page.goto('/prefetch/navigate-event')
  await prefetchResponse

  consoleMessages.listen(page)
  await page.getByRole('link', { name: 'Prefetched Link' }).click()
  await expect(page.getByText('This is the cached target')).toBeVisible()
  expect(consoleMessages.messages).toContain('true')

  await page.goto('/prefetch/navigate-event')

  consoleMessages.listen(page)
  await page.getByRole('link', { name: 'Regular Link' }).click()
  await expect(page.getByText('This is the fresh target')).toBeVisible()
  expect(consoleMessages.messages).toContain('false')
})

test('does not prefetch a link that was clicked before the hover delay elapsed', async ({ page }) => {
  await page.goto('prefetch/3')
  await page.waitForLoadState('networkidle')

  // Hold the visit back so the hover delay elapses while the old URL is still current
  await page.route('**/prefetch/1', async (route) => {
    if (route.request().headers().purpose !== 'prefetch') {
      await new Promise((resolve) => setTimeout(resolve, 200))
    }

    await route.continue()
  })

  requests.listen(page)
  await page.getByRole('link', { name: 'On Hover (Default)' }).click()
  await isPrefetchPage(page, 1)

  const prefetchRequests = requests.requests.filter(
    (request) => request.url().includes('/prefetch/1') && request.headers().purpose === 'prefetch',
  )

  expect(prefetchRequests.length).toBe(0)
})

test('can use prefetched requests with preserveState', async ({ page }) => {
  await page.goto('/prefetch/preserve-state')

  const prefetchResponse = page.waitForResponse('prefetch/preserve-state?page=2')
  await page.getByRole('button', { name: 'Prefetch Page 2' }).click()
  await prefetchResponse

  requests.listen(page)

  // Test both preserveState options use cache
  await page.getByRole('button', { name: 'Load Page 2 (preserveState: false)' }).click()
  await expect(page.getByText('Current Page: 2')).toBeVisible()
  await expect(requests.requests.length).toBe(0)

  await page.goto('/prefetch/preserve-state')

  const prefetchResponse2 = page.waitForResponse('prefetch/preserve-state?page=2')
  await page.getByRole('button', { name: 'Prefetch Page 2' }).click()
  await prefetchResponse2

  requests.listen(page)

  await page.getByRole('button', { name: 'Load Page 2 (preserveState: true)' }).click()
  await expect(page.getByText('Current Page: 2')).toBeVisible()
  await expect(requests.requests.length).toBe(0)
})

test.describe('prefetch responses for the current page', () => {
  // These scenarios span several visits, which can exceed the default timeout on slower machines
  test.describe.configure({ timeout: 10_000 })

  // Stands in for a login page: a different component that an expired session would redirect to
  const redirectToHome = (route: Route) => route.continue({ url: new URL('/', route.request().url()).toString() })

  const holdPrefetch = async (page: Page, url: string, respond: (route: Route) => Promise<void>) => {
    let release!: () => void
    let resolveArrived!: () => void
    const released = new Promise<void>((resolve) => (release = resolve))
    const arrived = new Promise<void>((resolve) => (resolveArrived = resolve))

    await page.route(url, async (route) => {
      if (route.request().headers().purpose !== 'prefetch') {
        return route.continue()
      }

      resolveArrived()
      await released
      await respond(route)
    })

    return { arrived, release }
  }

  // Start a prefetch for page 2 and navigate back to page 2 before it resolves,
  // so the prefetch response arrives while page 2 is the current page.
  const goBackWhilePrefetching = async (page: Page, respond: (route: Route) => Promise<void>) => {
    await page.goto('prefetch/swr/2')
    await page.getByRole('link', { name: '1s Expired (Number)', exact: true }).click()
    await isPrefetchSwrPage(page, 3)

    const { arrived, release } = await holdPrefetch(page, '**/prefetch/swr/2', respond)
    await page.getByRole('link', { name: '1s Expired', exact: true }).hover()
    await arrived

    await page.goBack()
    await isPrefetchSwrPage(page, 2)
    const lastLoaded = await page.locator('#last-loaded').textContent()

    const finished = page.waitForEvent('requestfinished', (request) => request.headers().purpose === 'prefetch')
    release()
    await finished

    return { lastLoaded }
  }

  test('caches a prefetch response for the current component', async ({ page }) => {
    const { lastLoaded } = await goBackWhilePrefetching(page, (route) => route.continue())

    requests.listen(page)
    await page.getByRole('link', { name: '1s Expired', exact: true }).click()

    await expect(page.locator('#last-loaded')).not.toHaveText(lastLoaded!)
    await isPrefetchSwrPage(page, 2)
    await expect(requests.requests.length).toBe(0)
  })

  test('does not navigate when the prefetch was redirected to another component', async ({ page }) => {
    const { lastLoaded } = await goBackWhilePrefetching(page, redirectToHome)

    await page.waitForTimeout(200)
    await isPrefetchSwrPage(page, 2)
    await expect(page.locator('#last-loaded')).toHaveText(lastLoaded!)
  })

  test('does not perform a location visit for a prefetch', async ({ page }) => {
    const { lastLoaded } = await goBackWhilePrefetching(page, (route) =>
      route.fulfill({ status: 409, headers: { 'X-Inertia-Location': '/' } }),
    )

    await page.waitForTimeout(200)
    await isPrefetchSwrPage(page, 2)
    await expect(page.locator('#last-loaded')).toHaveText(lastLoaded!)
  })

  test('does not show the error dialog for a failed prefetch', async ({ page }) => {
    await goBackWhilePrefetching(page, (route) =>
      route.fulfill({ status: 500, contentType: 'text/html', body: '<p>Server error</p>' }),
    )

    await page.waitForTimeout(200)
    await expect(page.locator('dialog#inertia-error-dialog')).toHaveCount(0)
    await isPrefetchSwrPage(page, 2)
  })

  test('a visit consuming a redirected prefetch still follows the redirect', async ({ page }) => {
    await page.goto('prefetch/swr/3')

    const { arrived, release } = await holdPrefetch(page, '**/prefetch/swr/2', redirectToHome)
    await page.getByRole('link', { name: '1s Expired', exact: true }).hover()
    await arrived

    await page.getByRole('link', { name: '1s Expired', exact: true }).click()
    release()

    await page.waitForURL('/')
    await expect(page.getByText('This is the Test App Entrypoint page')).toBeVisible()
  })
})
