import { expect, Page, test } from '@playwright/test'
import {
  clickAndWaitForResponse,
  consoleMessages,
  gotoPageAndWaitForContent,
  reloadAndWaitForContent,
  requests,
} from './support'

test('can load deferred props', async ({ page }) => {
  await gotoPageAndWaitForContent(page, '/deferred-props/page-1')

  await expect(page.getByText('Loading foo...')).toBeVisible()
  await expect(page.getByText('Loading bar...')).toBeVisible()

  await page.waitForResponse(page.url())

  await expect(page.getByText('Loading foo...')).not.toBeVisible()
  await expect(page.getByText('Loading bar...')).not.toBeVisible()
  await expect(page.getByText('foo value')).toBeVisible()
  await expect(page.getByText('bar value')).toBeVisible()

  await clickAndWaitForResponse(page, 'Page 2', '/deferred-props/page-2')

  await expect(page.getByText('Loading baz...')).toBeVisible()
  await expect(page.getByText('Loading qux...')).toBeVisible()
  await expect(page.getByText('Loading baz and qux...')).toBeVisible()

  await page.waitForResponse(page.url())

  await expect(page.getByText('Loading baz...')).not.toBeVisible()
  await expect(page.getByText('Loading qux...')).toBeVisible()
  await expect(page.getByText('Loading baz and qux...')).toBeVisible()
  await expect(page.getByText('baz value')).toBeVisible()

  await page.waitForResponse(page.url())

  await expect(page.getByText('Loading baz...')).not.toBeVisible()
  await expect(page.getByText('Loading qux...')).not.toBeVisible()
  await expect(page.getByText('Loading baz and qux...')).not.toBeVisible()
  await expect(page.getByText('baz value')).toBeVisible()
  await expect(page.getByText('qux value')).toBeVisible()
  await expect(page.getByText('both baz value and qux value')).toBeVisible()
})

test('can render rescued deferred props with error UI and recover on retry', async ({ page }) => {
  await gotoPageAndWaitForContent(page, '/deferred-props/with-rescued-errors')

  await expect(page.getByText('Loading foo...')).toBeVisible()

  await page.waitForResponse(
    (response) => response.request().headers()['x-inertia-partial-data'] === 'foo' && response.status() === 200,
  )

  await expect(page.getByText('Loading foo...')).not.toBeVisible()
  await expect(page.locator('#foo-error')).toContainText('Unable to load foo.')
  await expect(page.locator('#reloading')).toContainText('false')
  await expect(page.locator('#foo')).toHaveCount(0)

  const retryResponse = page.waitForResponse(
    (response) => response.request().headers()['x-inertia-partial-data'] === 'foo' && response.status() === 200,
  )

  await page.getByRole('button', { exact: true, name: 'Retry' }).click()

  await expect(page.locator('#reloading')).toContainText('true')

  await retryResponse

  await expect(page.locator('#foo-error')).not.toBeVisible()
  await expect(page.locator('#foo')).toContainText('foo value')
})

test('we are not caching deferred props after reload', async ({ page }) => {
  await gotoPageAndWaitForContent(page, '/deferred-props/page-1')

  await expect(page.getByText('Loading foo...')).toBeVisible()
  await expect(page.getByText('Loading bar...')).toBeVisible()
  await expect(page.getByText('foo value')).not.toBeVisible()
  await expect(page.getByText('bar value')).not.toBeVisible()

  await page.waitForResponse(page.url())

  await expect(page.getByText('Loading foo...')).not.toBeVisible()
  await expect(page.getByText('Loading bar...')).not.toBeVisible()
  await expect(page.getByText('foo value')).toBeVisible()
  await expect(page.getByText('bar value')).toBeVisible()

  await reloadAndWaitForContent(page)

  await expect(page.getByText('Loading foo...')).toBeVisible()
  await expect(page.getByText('Loading bar...')).toBeVisible()
  await expect(page.getByText('foo value')).not.toBeVisible()
  await expect(page.getByText('bar value')).not.toBeVisible()

  await page.waitForResponse(page.url())

  await expect(page.getByText('Loading foo...')).not.toBeVisible()
  await expect(page.getByText('Loading bar...')).not.toBeVisible()
  await expect(page.getByText('foo value')).toBeVisible()
  await expect(page.getByText('bar value')).toBeVisible()
})

test('props will re-defer if a link is clicked to go to the same page again', async ({ page }) => {
  await gotoPageAndWaitForContent(page, '/deferred-props/page-1')

  await expect(page.getByText('Loading foo...')).toBeVisible()
  await expect(page.getByText('Loading bar...')).toBeVisible()

  await page.waitForResponse(page.url())

  await expect(page.getByText('Loading foo...')).not.toBeVisible()
  await expect(page.getByText('Loading bar...')).not.toBeVisible()
  await expect(page.getByText('foo value')).toBeVisible()
  await expect(page.getByText('bar value')).toBeVisible()

  await clickAndWaitForResponse(page, 'Page 1', '/deferred-props/page-1')

  await expect(page.getByText('Loading foo...')).toBeVisible()
  await expect(page.getByText('Loading bar...')).toBeVisible()

  await page.waitForResponse(page.url())

  await expect(page.getByText('Loading foo...')).not.toBeVisible()
  await expect(page.getByText('Loading bar...')).not.toBeVisible()
  await expect(page.getByText('foo value')).toBeVisible()
  await expect(page.getByText('bar value')).toBeVisible()
})

const shouldShowReloading = ['only', 'except-other']

shouldShowReloading.forEach((type) => {
  test(`it shows reloading indicator when deferred prop is being reloaded (${type})`, async ({ page }) => {
    await gotoPageAndWaitForContent(page, `/deferred-props/with-partial-reload/${type}`)

    await expect(page.getByText('Loading...')).toBeVisible()
    await expect(page.locator('#reloading-indicator')).not.toBeVisible()

    await page.waitForResponse(page.url())

    await expect(page.getByText('Loading...')).not.toBeVisible()
    await expect(page.getByText('John Doe')).toBeVisible()
    await expect(page.locator('#reloading-indicator')).not.toBeVisible()

    const responsePromise = page.waitForResponse(page.url())

    await page.getByRole('button', { exact: true, name: 'Trigger a partial reload' }).click()

    await expect(page.locator('#reloading-indicator')).toBeVisible()
    await expect(page.getByText('John Doe')).toBeVisible()

    await responsePromise

    await expect(page.getByText('John Doe')).toBeVisible()
    await expect(page.locator('#reloading-indicator')).not.toBeVisible()
  })
})

const shouldNotShowReloading = ['except', 'only-other']

shouldNotShowReloading.forEach((type) => {
  test(`it does not show reloading indicator when deferred prop is not reloaded (${type})`, async ({ page }) => {
    await gotoPageAndWaitForContent(page, `/deferred-props/with-partial-reload/${type}`)

    await expect(page.getByText('Loading...')).toBeVisible()

    await page.waitForResponse(page.url())

    await expect(page.getByText('Loading...')).not.toBeVisible()
    await expect(page.getByText('John Doe')).toBeVisible()

    const responsePromise = page.waitForResponse(page.url())
    await page.getByRole('button', { exact: true, name: 'Trigger a partial reload' }).click()
    await expect(page.getByText('Loading...')).not.toBeVisible()
    await expect(page.locator('#reloading-indicator')).not.toBeVisible()

    await responsePromise

    await expect(page.getByText('John Doe')).toBeVisible()
  })
})

test('it shows fallback during full reload without only/except (none)', async ({ page }) => {
  await gotoPageAndWaitForContent(page, `/deferred-props/with-partial-reload/none`)

  await expect(page.getByText('Loading...')).toBeVisible()

  await page.waitForResponse(page.url())

  await expect(page.getByText('Loading...')).not.toBeVisible()
  await expect(page.getByText('John Doe')).toBeVisible()

  const responsePromise = page.waitForResponse(page.url())
  await page.getByRole('button', { exact: true, name: 'Trigger a partial reload' }).click()

  await expect(page.getByText('Loading...')).toBeVisible()

  await responsePromise

  await expect(page.getByText('John Doe')).toBeVisible()
})

test('it will not revert to fallback when fetching a url that is different than the current page', async ({ page }) => {
  await gotoPageAndWaitForContent(page, `/deferred-props/with-partial-reload/only`)

  await expect(page.getByText('Loading...')).toBeVisible()

  await page.waitForResponse(page.url())

  await expect(page.getByText('Loading...')).not.toBeVisible()
  await expect(page.getByText('John Doe')).toBeVisible()

  const responsePromise = page.waitForResponse('/deferred-props/page-1')

  await page.getByRole('link', { name: 'Prefetch' }).hover()

  await page.waitForTimeout(100)

  await expect(page.getByText('Loading...')).not.toBeVisible()
  await expect(page.locator('#reloading-indicator')).not.toBeVisible()

  await responsePromise

  await expect(page.getByText('John Doe')).toBeVisible()
})

test('load deferred props in multiple groups', async ({ page }) => {
  const props = ['foo', 'bar', 'baz', 'qux', 'quux']

  await gotoPageAndWaitForContent(page, '/deferred-props/many-groups')

  for (const prop of props) {
    await expect(page.getByText(`Loading ${prop}...`)).toBeVisible()
  }

  for (const prop of props) {
    await page.waitForResponse(
      (response) => response.request().headers()['x-inertia-partial-data'] === prop && response.status() === 200,
    )
  }

  for (const prop of props) {
    await expect(page.getByText(`${prop} value`)).toBeVisible()
  }
})

test('load deferred props with partial reload on mount', async ({ page }) => {
  await gotoPageAndWaitForContent(page, '/deferred-props/instant-reload')

  await expect(page.getByText('Loading bar...')).toBeVisible()

  await expect(page.getByText('foo value')).toBeVisible()
  await expect(page.getByText('bar value')).toBeVisible()
})

test('deferred props preserve query parameters from original URL', async ({ page }) => {
  await gotoPageAndWaitForContent(page, '/deferred-props/with-query-params?filter=a')

  // Verify the initial page load has the correct filter
  await expect(page.getByText('Filter: a')).toBeVisible()
  await expect(page.getByText('Loading users...')).toBeVisible()

  // Wait for and capture the deferred props request
  const deferredRequest = await page.waitForResponse((response) => {
    const url = response.url()
    const headers = response.request().headers()
    return headers['x-inertia-partial-data'] === 'users' && url.includes('/deferred-props/with-query-params')
  })

  // Assert that the deferred props request includes the query parameter
  const requestUrl = deferredRequest.url()
  expect(requestUrl).toContain('filter=a')

  // Verify the deferred data uses the correct filter
  await expect(page.getByText('Loading users...')).not.toBeVisible()
  await expect(page.getByText('users data for a')).toBeVisible()
})

test('can partial reload deferred props independently', async ({ page }) => {
  await gotoPageAndWaitForContent(page, '/deferred-props/partial-reloads')

  await expect(page.getByText('Loading foo...')).toBeVisible()
  await expect(page.getByText('Loading bar...')).toBeVisible()

  await page.waitForResponse(page.url())

  await expect(page.getByText('Loading foo...')).not.toBeVisible()
  await expect(page.getByText('Loading bar...')).not.toBeVisible()

  // Capture initial timestamps
  const initialFooTimestamp = await page.locator('#foo-timestamp').textContent()
  const initialBarTimestamp = await page.locator('#bar-timestamp').textContent()

  expect(initialFooTimestamp).toBeTruthy()
  expect(initialBarTimestamp).toBeTruthy()

  const responsePromise = page.waitForResponse(
    (response) => response.request().headers()['x-inertia-partial-data'] === 'foo' && response.status() === 200,
  )

  await page.getByRole('button', { name: 'Reload foo only' }).click()
  await responsePromise

  // Check that only foo changed
  const newFooTimestamp = await page.locator('#foo-timestamp').textContent()
  const newBarTimestamp = await page.locator('#bar-timestamp').textContent()

  expect(newFooTimestamp).not.toBe(initialFooTimestamp) // foo changed
  expect(newBarTimestamp).toBe(initialBarTimestamp) // bar unchanged

  const barResponsePromise = page.waitForResponse(
    (response) => response.request().headers()['x-inertia-partial-data'] === 'bar' && response.status() === 200,
  )

  await page.getByRole('button', { name: 'Reload bar only' }).click()
  await barResponsePromise

  // Check that only bar changed
  const finalFooTimestamp = await page.locator('#foo-timestamp').textContent()
  const finalBarTimestamp = await page.locator('#bar-timestamp').textContent()

  expect(finalFooTimestamp).toBe(newFooTimestamp) // foo unchanged
  expect(finalBarTimestamp).not.toBe(newBarTimestamp) // bar changed
})

test('prefetch works with deferred props without errors', async ({ page }) => {
  consoleMessages.listen(page)
  const prefetch = page.waitForResponse('/deferred-props/page-3')

  await gotoPageAndWaitForContent(page, '/deferred-props/page-1')
  await expect(page.getByRole('link', { name: 'Page 3' })).toBeVisible()

  consoleMessages.errors = []

  await page.getByRole('link', { name: 'Page 3' }).hover()
  await prefetch

  const deferred = page.waitForResponse(
    (response) =>
      response.url().includes('/deferred-props/page-3') && 'x-inertia-partial-data' in response.request().headers(),
  )

  await page.getByRole('link', { name: 'Page 3' }).click()
  await page.waitForURL('/deferred-props/page-3')

  await deferred

  await expect(page.getByText('alpha value')).toBeVisible()
  await expect(page.getByText('beta value')).toBeVisible()

  expect(consoleMessages.errors).toHaveLength(0)
})

test('router.reload() without only/except triggers deferred props to reload', async ({ page }) => {
  await gotoPageAndWaitForContent(page, '/deferred-props/with-reload')

  await expect(page.getByText('Loading results...')).toBeVisible()

  await page.waitForResponse(
    (response) => response.request().headers()['x-inertia-partial-data'] === 'results' && response.status() === 200,
  )

  await expect(page.getByText('Loading results...')).not.toBeVisible()
  await expect(page.locator('#results-data')).toHaveText('Item 1-1, Item 1-2, Item 1-3')
  await expect(page.locator('#results-page')).toHaveText('Page: 1')

  const deferredResponsePromise = page.waitForResponse(
    (response) => response.request().headers()['x-inertia-partial-data'] === 'results' && response.status() === 200,
  )

  await page.getByRole('button', { name: 'Reload with page 2' }).click()

  await expect(page.getByText('Loading results...')).toBeVisible()

  await deferredResponsePromise

  await expect(page.getByText('Loading results...')).not.toBeVisible()
  await expect(page.locator('#results-data')).toHaveText('Item 2-1, Item 2-2, Item 2-3')
  await expect(page.locator('#results-page')).toHaveText('Page: 2')
})

test('it does not render children with undefined props during reload (#2758)', async ({ page }) => {
  consoleMessages.listen(page)

  await gotoPageAndWaitForContent(page, '/deferred-props/reload-without-optional-chaining')

  expect(consoleMessages.errors).toHaveLength(0)

  await expect(page.getByText('Loading results...')).toBeVisible()

  await page.waitForResponse(
    (response) => response.request().headers()['x-inertia-partial-data'] === 'results' && response.status() === 200,
  )

  await expect(page.getByText('Loading results...')).not.toBeVisible()
  await expect(page.locator('#results-data')).toHaveText('Item 1-1, Item 1-2, Item 1-3')
  await expect(page.locator('#results-page')).toHaveText('Page: 1')

  consoleMessages.errors = []

  const deferredResponsePromise = page.waitForResponse(
    (response) => response.request().headers()['x-inertia-partial-data'] === 'results' && response.status() === 200,
  )

  await page.getByRole('button', { name: 'Reload with page 2' }).click()

  await deferredResponsePromise

  await expect(page.locator('#results-data')).toHaveText('Item 2-1, Item 2-2, Item 2-3')
  await expect(page.locator('#results-page')).toHaveText('Page: 2')

  expect(consoleMessages.errors).toHaveLength(0)
})

test('deferred props do not clear validation errors', async ({ page }) => {
  await gotoPageAndWaitForContent(page, '/deferred-props/with-errors')

  await expect(page.locator('#page-error')).not.toBeVisible()
  await expect(page.locator('#form-error')).not.toBeVisible()
  await expect(page.getByText('Loading foo...')).toBeVisible()

  await page.waitForResponse(
    (response) => response.request().headers()['x-inertia-partial-data'] === 'foo' && response.status() === 200,
  )

  await expect(page.getByText('foo value')).toBeVisible()

  const deferredResponsePromise = page.waitForResponse(
    (response) => response.request().headers()['x-inertia-partial-data'] === 'foo' && response.status() === 200,
  )
  const errorResponsePromise = page.waitForResponse(
    (response) => !response.request().headers()['x-inertia-partial-data'] && response.status() === 200,
  )

  await page.getByRole('button', { name: 'Submit' }).click()
  await errorResponsePromise

  await expect(page.locator('#page-error')).toBeVisible()
  await expect(page.locator('#page-error')).toHaveText('The name field is required.')
  await expect(page.locator('#form-error')).toBeVisible()
  await expect(page.locator('#form-error')).toHaveText('The name field is required.')
  await expect(page.getByText('Loading foo...')).toBeVisible()

  await deferredResponsePromise

  await expect(page.locator('#page-error')).toBeVisible()
  await expect(page.locator('#page-error')).toHaveText('The name field is required.')
  await expect(page.locator('#form-error')).toBeVisible()
  await expect(page.locator('#form-error')).toHaveText('The name field is required.')
  await expect(page.getByText('foo value')).toBeVisible()
})

test('it refetches pending deferred props after navigating back', async ({ page }) => {
  await gotoPageAndWaitForContent(page, '/deferred-props/back-button/a')

  await expect(page.getByText('Loading fast prop...')).toBeVisible()
  await expect(page.getByText('Loading slow prop...')).toBeVisible()

  // Navigate away before deferred props load
  await page.getByRole('link', { name: 'Go to Page B' }).click()
  await page.waitForURL('/deferred-props/back-button/b')

  await page.goBack()
  await page.waitForURL('/deferred-props/back-button/a')

  // Both props should eventually load after navigating back
  await expect(page.getByText('Fast prop loaded')).toBeVisible()
  await expect(page.getByText('Slow prop loaded')).toBeVisible()
})

test('it only refetches deferred props that were not loaded before navigating away', async ({ page }) => {
  await gotoPageAndWaitForContent(page, '/deferred-props/back-button/a')

  await expect(page.getByText('Loading fast prop...')).toBeVisible()
  await expect(page.getByText('Loading slow prop...')).toBeVisible()

  await expect(page.getByText('Fast prop loaded')).toBeVisible()
  await expect(page.getByText('Loading slow prop...')).toBeVisible()

  await page.getByRole('link', { name: 'Go to Page B' }).click()
  await page.waitForURL('/deferred-props/back-button/b')

  await page.goBack()
  await page.waitForURL('/deferred-props/back-button/a')

  await expect(page.getByText('Fast prop loaded')).toBeVisible()
  await expect(page.getByText('Loading slow prop...')).toBeVisible()

  await expect(page.getByText('Slow prop loaded')).toBeVisible()
})

test('it does not refetch deferred props that were already loaded on a previous back navigation', async ({ page }) => {
  await gotoPageAndWaitForContent(page, '/deferred-props/back-button/a')

  // Quickly navigate away before deferred props load
  await expect(page.getByText('Loading fast prop...')).toBeVisible()
  await page.getByRole('link', { name: 'Go to Page B' }).click()
  await page.waitForURL('/deferred-props/back-button/b')

  // Go back and wait for deferred props to fully load
  await page.goBack()
  await page.waitForURL('/deferred-props/back-button/a')
  await expect(page.getByText('Fast prop loaded')).toBeVisible()
  await expect(page.getByText('Slow prop loaded')).toBeVisible()

  // Navigate to Page B again and wait for its deferred props
  await page.getByRole('link', { name: 'Go to Page B' }).click()
  await page.waitForURL('/deferred-props/back-button/b')
  await expect(page.getByText('Page B data loaded')).toBeVisible()

  // Start listening for requests before going back
  requests.listen(page)

  // Go back to Page A - no requests should be made since props are already loaded
  await page.goBack()
  await page.waitForURL('/deferred-props/back-button/a')

  await expect(page.getByText('Fast prop loaded')).toBeVisible()
  await expect(page.getByText('Slow prop loaded')).toBeVisible()

  expect(requests.requests).toHaveLength(0)
})

test('it restores already-resolved deferred props on a back_forward initial visit', async ({ page }) => {
  await gotoPageAndWaitForContent(page, '/deferred-props/tab-duplication')

  await expect(page.locator('#fallback')).toBeVisible()

  await page.waitForResponse(page.url())

  await expect(page.locator('#fallback')).not.toBeVisible()
  await expect(page.locator('#message')).toContainText('Message loaded!')

  // Duplicating a tab in Chrome or Firefox loads a fresh document that restores the
  // original tab's history state (already holding the resolved deferred props) and is
  // reported as a back_forward navigation. Playwright/CDP can't clone a tab, so we
  // stand in for it: reload() keeps the real history state, and we force the reported
  // navigation type to back_forward, which is the only signal no API exposes.
  await page.addInitScript(() => {
    const original = window.performance.getEntriesByType.bind(window.performance)

    window.performance.getEntriesByType = (type: string) => {
      const entries = original(type)

      if (type === 'navigation') {
        return entries.map(
          (entry) => new Proxy(entry, { get: (t, p) => (p === 'type' ? 'back_forward' : (t as any)[p]) }),
        )
      }

      return entries
    }
  })

  await page.reload()

  await expect(page.locator('#message')).toContainText('Message loaded!')
  await expect(page.locator('#fallback')).not.toBeVisible()
})

test.describe('fragment navigation while deferred props load', () => {
  // Holds the first deferred props request until released, and records the URL each update starts with
  const visitWithHeldDeferredProps = async (page: Page, url: string) => {
    let release!: () => void
    let requested!: () => void
    const released = new Promise<void>((resolve) => (release = resolve))
    const sent = new Promise<void>((resolve) => (requested = resolve))
    let held = false

    await page.route('**/deferred-props/fragment-navigation*', async (route) => {
      if (held || !route.request().headers()['x-inertia-partial-data']) {
        return route.continue()
      }

      held = true
      requested()
      await released
      await route.continue()
    })

    // Firefox delays the load event until the held request finishes
    await page.goto(url, { waitUntil: 'commit' })
    await sent

    await page.evaluate(() => {
      ;(window as any).beforeUpdateUrls = []
      window.testing.Inertia.on('beforeUpdate', (event) => (window as any).beforeUpdateUrls.push(event.detail.page.url))
    })

    return release
  }

  const navigateToFragmentOnBeforeUpdate = (page: Page, hash: string) =>
    page.evaluate((hash) => window.testing.Inertia.on('beforeUpdate', () => (window.location.hash = hash)), hash)

  const beforeUpdateUrls = (page: Page) => page.evaluate(() => (window as any).beforeUpdateUrls as string[])

  test('it keeps the fragment of the request when the user stays on it', async ({ page }) => {
    const release = await visitWithHeldDeferredProps(page, '/deferred-props/fragment-navigation#first')

    release()

    await expect(page.getByText('Comments loaded')).toBeVisible()
    await expect(page).toHaveURL('/deferred-props/fragment-navigation#first')
    await expect(page.locator('#page-url')).toHaveText('/deferred-props/fragment-navigation#first')
    expect(await beforeUpdateUrls(page)).toEqual(['/deferred-props/fragment-navigation#first'])
  })

  test('it keeps a fragment the user navigated to before the response arrived', async ({ page }) => {
    const release = await visitWithHeldDeferredProps(page, '/deferred-props/fragment-navigation#first')

    await page.evaluate(() => (window.location.hash = 'other'))
    await expect(page).toHaveURL('/deferred-props/fragment-navigation#other')

    release()

    await expect(page.getByText('Comments loaded')).toBeVisible()
    await expect(page).toHaveURL('/deferred-props/fragment-navigation#other')
    await expect(page.locator('#page-url')).toHaveText(/\/deferred-props\/fragment-navigation#other$/)
    expect(await beforeUpdateUrls(page)).toEqual(['/deferred-props/fragment-navigation#other'])
  })

  test('it keeps a fragment the user navigated to while the response was being applied', async ({ page }) => {
    const release = await visitWithHeldDeferredProps(page, '/deferred-props/fragment-navigation#first')

    // The page URL is already resolved at this point, and the page component is still to be resolved
    await navigateToFragmentOnBeforeUpdate(page, 'other')

    release()

    await expect(page.getByText('Comments loaded')).toBeVisible()
    await expect(page).toHaveURL('/deferred-props/fragment-navigation#other')
    await expect(page.locator('#page-url')).toHaveText(/\/deferred-props\/fragment-navigation#other$/)
    expect(await beforeUpdateUrls(page)).toEqual(['/deferred-props/fragment-navigation#first'])
  })

  test('it keeps the fragment the user navigated back to while the response was being applied', async ({ page }) => {
    const release = await visitWithHeldDeferredProps(page, '/deferred-props/fragment-navigation#first')

    await page.evaluate(() => (window.location.hash = 'other'))
    await expect(page).toHaveURL('/deferred-props/fragment-navigation#other')
    await navigateToFragmentOnBeforeUpdate(page, 'first')

    release()

    await expect(page.getByText('Comments loaded')).toBeVisible()
    await expect(page).toHaveURL('/deferred-props/fragment-navigation#first')
    await expect(page.locator('#page-url')).toHaveText(/\/deferred-props\/fragment-navigation#first$/)
    expect(await beforeUpdateUrls(page)).toEqual(['/deferred-props/fragment-navigation#other'])
  })

  test('it keeps the query string the server returned when the user navigated to another fragment', async ({
    page,
  }) => {
    const release = await visitWithHeldDeferredProps(page, '/deferred-props/fragment-navigation?limit=999#first')

    await page.evaluate(() => (window.location.hash = 'other'))
    await expect(page).toHaveURL('/deferred-props/fragment-navigation?limit=999#other')

    release()

    await expect(page.getByText('Comments loaded')).toBeVisible()
    await expect(page).toHaveURL('/deferred-props/fragment-navigation?limit=250#other')
    await expect(page.locator('#page-url')).toHaveText(/\/deferred-props\/fragment-navigation\?limit=250#other$/)
    expect(await beforeUpdateUrls(page)).toEqual(['/deferred-props/fragment-navigation?limit=250#other'])
  })

  test('it keeps the query string the server returned when the user navigated to another fragment while the response was being applied', async ({
    page,
  }) => {
    const release = await visitWithHeldDeferredProps(page, '/deferred-props/fragment-navigation?limit=999#first')

    await navigateToFragmentOnBeforeUpdate(page, 'other')

    release()

    await expect(page.getByText('Comments loaded')).toBeVisible()
    await expect(page).toHaveURL('/deferred-props/fragment-navigation?limit=250#other')
    await expect(page.locator('#page-url')).toHaveText(/\/deferred-props\/fragment-navigation\?limit=250#other$/)
    expect(await beforeUpdateUrls(page)).toEqual(['/deferred-props/fragment-navigation?limit=250'])
  })

  test('it loads the deferred props of a reload when the user navigated to another fragment while it was being applied', async ({
    page,
  }) => {
    const release = await visitWithHeldDeferredProps(page, '/deferred-props/fragment-navigation#first')

    release()
    await expect(page.getByText('Comments loaded')).toBeVisible()

    await navigateToFragmentOnBeforeUpdate(page, 'other')

    const deferredRequest = page.waitForRequest((request) => !!request.headers()['x-inertia-partial-data'])
    await page.evaluate(() => window.testing.Inertia.reload())
    await deferredRequest

    await expect(page.getByText('Comments loaded')).toBeVisible()
    await expect(page).toHaveURL('/deferred-props/fragment-navigation#other')
    await expect(page.locator('#page-url')).toHaveText(/\/deferred-props\/fragment-navigation#other$/)
  })
})
