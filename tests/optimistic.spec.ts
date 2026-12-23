import test, { expect, Page } from '@playwright/test'
import { pageLoads } from './support'

// Clicks the buttons in the same tick, so a fast request can't finish before a later click
async function clickTogether(page: Page, ...selectors: string[]) {
  await page.evaluate((selectors) => {
    selectors.forEach((selector) => document.querySelector<HTMLElement>(selector)!.click())
  }, selectors)
}

// Records every value #likes-count shows, so short-lived states can't slip between polls
async function recordLikes(page: Page) {
  await page.evaluate(() => {
    const el = document.querySelector('#likes-count')!
    const history = [el.textContent]
    ;(window as any).likesHistory = history
    new MutationObserver(() => {
      if (history.at(-1) !== el.textContent) {
        history.push(el.textContent)
      }
    }).observe(el, { childList: true, characterData: true, subtree: true })
  })

  // Values from the first optimistic "Likes: 2" onwards
  return () =>
    page.evaluate(() => {
      const history: string[] = (window as any).likesHistory
      const start = history.indexOf('Likes: 2')
      return start === -1 ? [] : history.slice(start)
    })
}

test.describe('Optimistic', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeEach(async ({ page }, testInfo) => {
    await page
      .context()
      .addCookies([
        { name: 'optimistic-session', value: `worker-${testInfo.workerIndex}`, domain: 'localhost', path: '/' },
      ])

    await page.goto('/optimistic')
    await page.locator('#clear-btn').click()
    await expect(page.locator('#todo-list li')).toHaveCount(2)
  })

  test('it applies optimistic update immediately before request completes', async ({ page }) => {
    pageLoads.watch(page)

    await page.locator('#new-todo').fill('New optimistic todo')
    await page.locator('#add-btn').click()

    await expect(page.locator('#todo-list li')).toHaveCount(3)
    await expect(page.locator('#todo-list')).toContainText('New optimistic todo')

    await expect(page.locator('#success-count')).toContainText('Success: 1')
    await expect(page.locator('#todo-list li')).toHaveCount(3)
  })

  test('it rolls back optimistic update on error and preserves validation errors', async ({ page }) => {
    pageLoads.watch(page)

    await page.locator('#add-btn').click()

    await expect(page.locator('#todo-list li')).toHaveCount(3)

    await expect(page.locator('#error-count')).toContainText('Error: 1')
    await expect(page.locator('#todo-list li')).toHaveCount(2)

    await expect(page.locator('.error')).toContainText('The name field is required.')
  })

  test('it only snapshots props that actually changed', async ({ page }) => {
    pageLoads.watch(page)

    await expect(page.locator('#server-timestamp')).not.toBeVisible()

    await page.locator('#add-btn').click()

    await expect(page.locator('#todo-list li')).toHaveCount(3)

    await expect(page.locator('#error-count')).toContainText('Error: 1')

    // 'todos' rolled back, but 'errors' and 'serverTimestamp' preserved from server
    await expect(page.locator('#todo-list li')).toHaveCount(2)
    await expect(page.locator('.error')).toContainText('The name field is required.')
    await expect(page.locator('#server-timestamp')).toBeVisible()
  })

  test('it rolls back optimistic update on server error (500)', async ({ page }) => {
    pageLoads.watch(page)

    await page.locator('#server-error-btn').click()

    await expect(page.locator('#todo-list li')).toHaveCount(3)
    await expect(page.locator('#todo-list')).toContainText('Will fail...')

    // Error modal contains an iframe
    await expect(page.locator('iframe')).toBeVisible()

    // Rolled back via onFinish (onSuccess never called for 500 errors)
    await expect(page.locator('#todo-list li')).toHaveCount(2)
    await expect(page.locator('#todo-list')).not.toContainText('Will fail...')
  })

  test('it completes both optimistic requests independently without cancelling', async ({ page }) => {
    pageLoads.watch(page)

    // Second click cancels first, restoring its state before applying own optimistic update
    await clickTogether(page, '#add-btn', '#add-btn')

    await expect(page.locator('#todo-list li')).toHaveCount(4)
    await expect(page.locator('#error-count')).toContainText('Error: 2')
  })

  // Only the second request completes (first was cancelled)
  test('it does not cancel previous optimistic requests', async ({ page }) => {
    pageLoads.watch(page)

    await page.locator('#reset-likes-btn').click()
    await expect(page.locator('#likes-count')).toContainText('Likes: 0')

    await page.locator('#like-btn').click()
    await page.locator('#like-btn').click()
    await page.locator('#like-btn').click()

    await expect(page.locator('#likes-count')).toContainText('Likes: 3')

    await page.waitForTimeout(1000)
    await expect(page.locator('#likes-count')).toContainText('Likes: 3')
  })

  test('it preserves optimistic state while requests are pending', async ({ page }) => {
    pageLoads.watch(page)

    await page.locator('#reset-likes-btn').click()
    await expect(page.locator('#likes-count')).toContainText('Likes: 0')

    await page.locator('#like-slow-btn').click()
    await page.locator('#like-fast-btn').click()

    await expect(page.locator('#likes-count')).toContainText('Likes: 2')

    await page.waitForTimeout(300)
    await expect(page.locator('#likes-count')).toContainText('Likes: 2')

    await page.waitForTimeout(800)
    await expect(page.locator('#likes-count')).toContainText('Likes: 2')
  })

  test('it applies the last server response when all optimistic requests complete', async ({ page }) => {
    pageLoads.watch(page)

    await page.locator('#reset-likes-btn').click()
    await expect(page.locator('#likes-count')).toContainText('Likes: 0')

    // Server responds with likes=3 (fast) and likes=5 (slow)
    await clickTogether(page, '#like-controlled-fast-btn', '#like-controlled-slow-btn')

    await expect(page.locator('#likes-count')).toContainText('Likes: 2')

    await page.waitForTimeout(300)
    await expect(page.locator('#likes-count')).toContainText('Likes: 2')

    // Last server response wins
    await page.waitForTimeout(800)
    await expect(page.locator('#likes-count')).toContainText('Likes: 5')
  })

  test('it keeps the optimistic value when an older optimistic response lands last', async ({ page }) => {
    pageLoads.watch(page)

    await page.locator('#reset-likes-btn').click()
    await expect(page.locator('#likes-count')).toContainText('Likes: 0')

    // Server responds with likes=5 (slow) and likes=3 (fast)
    await clickTogether(page, '#like-controlled-slow-btn', '#like-controlled-fast-btn')

    await expect(page.locator('#likes-count')).toContainText('Likes: 2')

    await page.waitForTimeout(300)
    await expect(page.locator('#likes-count')).toContainText('Likes: 2')

    // The slow response started first, so its likes=5 predates the fast request's write
    // and is discarded. Both optimistic updates stay until the next navigation
    await page.waitForTimeout(800)
    await expect(page.locator('#likes-count')).toContainText('Likes: 2')
  })

  test('it replays remaining pending optimistic updates when an earlier one errors', async ({ page }) => {
    pageLoads.watch(page)

    await page.locator('#reset-likes-btn').click()
    await expect(page.locator('#likes-count')).toContainText('Likes: 0')

    const likesHistory = await recordLikes(page)
    await clickTogether(page, '#like-error-btn', '#like-controlled-slow-btn')

    // After the fast error resolves, the failed +1 is removed and the remaining
    // pending +1 is replayed on the baseline (0), giving 1, until the slow response lands
    await expect.poll(likesHistory).toEqual(['Likes: 2', 'Likes: 1', 'Likes: 5'])
  })

  test('it applies the last server response when a newer optimistic request errored first', async ({ page }) => {
    pageLoads.watch(page)

    await page.locator('#reset-likes-btn').click()
    await expect(page.locator('#likes-count')).toContainText('Likes: 0')

    const likesHistory = await recordLikes(page)
    await clickTogether(page, '#like-controlled-slow-btn', '#like-error-btn')

    // The newer request errors and rolls back, leaving the older pending +1 replayed (1).
    // The newer request never wrote anything, so the older response is still the
    // freshest server state and should reconcile (5)
    await expect.poll(likesHistory).toEqual(['Likes: 2', 'Likes: 1', 'Likes: 5'])
  })

  test('it works when submitting to the same URL', async ({ page }) => {
    pageLoads.watch(page)

    await page.locator('#reset-likes-btn').click()
    await expect(page.locator('#likes-count')).toContainText('Likes: 0')

    await page.locator('#like-same-url-btn').click()
    await page.locator('#like-same-url-btn').click()

    await expect(page.locator('#likes-count')).toContainText('Likes: 2')

    await page.waitForTimeout(800)
    await expect(page.locator('#likes-count')).toContainText('Likes: 2')
  })

  test('it completes optimistic request even when redirecting to a different page', async ({ page }) => {
    pageLoads.watch(page, 2)

    await page.locator('#reset-likes-btn').click()
    await expect(page.locator('#likes-count')).toContainText('Likes: 0')

    await page.locator('#like-and-redirect-btn').click()

    await expect(page.locator('#likes-count')).toContainText('Likes: 1')

    await page.waitForURL('**/dump/get')
  })

  test('it shows the progress bar during optimistic form helper submissions', async ({ page }) => {
    pageLoads.watch(page)

    await page.locator('#new-todo').fill('New optimistic todo')
    await page.locator('#add-btn').click()

    await expect(page.locator('#todo-list li')).toHaveCount(3)

    await page.waitForTimeout(300)
    await expect(page.locator('#nprogress .bar')).toBeVisible()

    await expect(page.locator('#success-count')).toContainText('Success: 1')
  })

  test('it updates non-optimistic props while preserving optimistic ones', async ({ page }) => {
    pageLoads.watch(page)

    await page.locator('#reset-likes-btn').click()
    await expect(page.locator('#likes-count')).toContainText('Likes: 0')
    await expect(page.locator('#foo-value')).toContainText('Foo: bar')

    await page.locator('#like-triple-btn').click()

    await expect(page.locator('#likes-count')).toContainText('Likes: 3')
    await expect(page.locator('#foo-value')).toContainText('Foo: bar')

    await page.waitForTimeout(500)
    await expect(page.locator('#likes-count')).toContainText('Likes: 3')
    await expect(page.locator('#foo-value')).toContainText('Foo: bar')

    // Non-optimistic prop (foo) updates from server while likes is preserved
    await page.waitForTimeout(300)
    await expect(page.locator('#likes-count')).toContainText('Likes: 3')
    await expect(page.locator('#foo-value')).toContainText('Foo: bar_updated')

    await page.waitForTimeout(300)
    await expect(page.locator('#likes-count')).toContainText('Likes: 3')
    await expect(page.locator('#foo-value')).toContainText('Foo: bar_updated_twice')
  })
})

test.describe('Optimistic updates when navigating to another page', () => {
  // Holds the item's PATCH request until the returned function is called
  const holdToggle = async (page: Page, itemId: number) => {
    let release!: () => void
    const held = new Promise<void>((resolve) => (release = resolve))

    await page.route(
      (url) => url.pathname === `/optimistic/projects/items/${itemId}`,
      async (route) => {
        await held
        await route.continue()
      },
    )

    return release
  }

  // Resolves in the request's onFinish with the number of times the optimistic callback ran
  const toggle = (page: Page, itemId: number, { error }: { error: boolean }) =>
    page.evaluate(
      ({ itemId, error }) =>
        new Promise<number>((resolve) => {
          let calls = 0

          window.testing.Inertia.optimistic<{ items: { id: number; completed: boolean }[] }>((props) => {
            calls++

            return {
              items: props.items.map((item) => (item.id === itemId ? { ...item, completed: !item.completed } : item)),
            }
          }).patch(
            `/optimistic/projects/items/${itemId}?error=${error ? 1 : 0}`,
            {},
            { onFinish: () => resolve(calls) },
          )
        }),
      { itemId, error },
    )

  const navigations = [
    {
      name: 'a link',
      navigate: (page: Page) => page.getByRole('link', { name: 'Project 2' }).click(),
      url: '/optimistic/projects/2',
    },
    {
      name: 'a preserveUrl visit',
      navigate: (page: Page) =>
        page.evaluate(() => window.testing.Inertia.visit('/optimistic/projects/2', { preserveUrl: true })),
      url: '/optimistic/projects/1',
    },
    {
      name: 'an instant visit',
      navigate: (page: Page) =>
        page.evaluate(() =>
          window.testing.Inertia.visit('/optimistic/projects/2', {
            component: 'Optimistic/Project',
            pageProps: { project: { id: 2, name: 'Project 2' }, items: [] },
          }),
        ),
      url: '/optimistic/projects/2',
    },
    {
      name: 'a visit to another query string',
      navigate: (page: Page) => page.evaluate(() => window.testing.Inertia.visit('/optimistic/projects/1?archived=1')),
      url: '/optimistic/projects/1?archived=1',
      heading: 'Project 1',
      items: ['Archived task'],
      statuses: ['Completed'],
    },
  ]

  for (const {
    name,
    navigate,
    url,
    heading = 'Project 2',
    items = ['Plan roadmap'],
    statuses = ['Open'],
  } of navigations) {
    test(`it keeps the props of the page reached by ${name} when the pending optimistic request fails`, async ({
      page,
    }) => {
      await page.goto('/optimistic/projects/1')

      const release = await holdToggle(page, 1)
      const finished = toggle(page, 1, { error: true })

      await expect(page.locator('.item-status')).toHaveText(['Completed', 'Open'])

      await navigate(page)

      const expectDestination = async () => {
        await expect(page).toHaveURL(url)
        await expect(page.locator('h1')).toHaveText(heading)
        await expect(page.locator('.item-name')).toHaveText(items)
        await expect(page.locator('.item-status')).toHaveText(statuses)
      }

      await expectDestination()

      release()
      await finished

      await expectDestination()
    })
  }

  test("it leaves the new page's optimistic update alone when the previous page's request fails", async ({ page }) => {
    await page.goto('/optimistic/projects/1')

    const releaseFirst = await holdToggle(page, 1)
    const releaseSecond = await holdToggle(page, 3)

    const firstFinished = toggle(page, 1, { error: true })
    await expect(page.locator('.item-status')).toHaveText(['Completed', 'Open'])

    await page.getByRole('link', { name: 'Project 2' }).click()
    await expect(page.locator('h1')).toHaveText('Project 2')

    const secondFinished = toggle(page, 3, { error: true })
    await expect(page.locator('.item-status')).toHaveText(['Completed'])

    releaseFirst()
    await firstFinished

    await expect(page.locator('.item-name')).toHaveText(['Plan roadmap'])
    await expect(page.locator('.item-status')).toHaveText(['Completed'])

    releaseSecond()
    expect(await secondFinished).toBe(1)

    await expect(page.locator('.item-status')).toHaveText(['Open'])
  })
})
