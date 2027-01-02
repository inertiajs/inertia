import { expect, test } from '@playwright/test'
import { requests } from './support'

test('it does not trigger unnecessary reload when history state has no Inertia data', async ({ page }) => {
  await page.goto('/navigate-non-inertia')
  await expect(page.getByText('Navigate Non-Inertia')).toBeVisible()

  await page.click('a[href="/non-inertia"]')
  await expect(page.locator('body')).toContainText('This is a page that does not have the Inertia app loaded')

  requests.listen(page)

  await page.goBack()
  await page.waitForURL('/navigate-non-inertia')
  await expect(page.getByText('Navigate Non-Inertia')).toBeVisible()

  const pageRequests = requests.requests.filter((r) => r.url().includes('/navigate-non-inertia'))
  expect(pageRequests.length).toBe(1)
})

test('it handles back/forward navigation between Inertia and non-Inertia pages correctly', async ({ page }) => {
  await page.goto('/non-inertia')
  await expect(page.locator('body')).toContainText('This is a page that does not have the Inertia app loaded')

  await page.click('a[href="/navigate-non-inertia"]')
  await expect(page.getByText('Navigate Non-Inertia')).toBeVisible()

  await page.click('a[href="/non-inertia"]')
  await expect(page.locator('body')).toContainText('This is a page that does not have the Inertia app loaded')

  requests.listen(page)

  await page.goBack()
  await page.waitForURL('/navigate-non-inertia')
  await expect(page.getByText('Navigate Non-Inertia')).toBeVisible()

  await page.goBack()
  await page.waitForURL('/non-inertia')
  await expect(page.locator('body')).toContainText('This is a page that does not have the Inertia app loaded')

  await page.goForward()
  await page.waitForURL('/navigate-non-inertia')
  await expect(page.getByText('Navigate Non-Inertia')).toBeVisible()

  const inertiaRequests = requests.requests.filter(
    (r) => r.url().includes('/navigate-non-inertia') && r.headers()['x-inertia'] === 'true',
  )
  expect(inertiaRequests.length).toBe(0)
})

test('it ignores the stored history page when it was rendered by an older asset version', async ({ page }) => {
  await page.request.get('/history-version-reload/deploy/1')

  await page.goto('/history-version-reload')
  await expect(page.locator('#deploy')).toHaveText('1')

  await page.goto('/non-inertia')
  await page.request.get('/history-version-reload/deploy/2')

  await page.goBack()
  await page.waitForURL('/history-version-reload')
  await expect(page.locator('#deploy')).toHaveText('2')
})

test('restores a suspended React history page without flushing inside an effect', async ({ page }) => {
  test.skip(process.env.PACKAGE !== 'react', 'React-only test')

  const warnings: string[] = []
  page.on('console', (message) => {
    if (message.text().includes('flushSync was called from inside a lifecycle method')) {
      warnings.push(message.text())
    }
  })

  await page.goto('/home?withLazyHistoryLayout')
  await expect(page.getByText('This is the Test App Entrypoint page')).toBeVisible()
  await page.waitForFunction(() => !!history.state?.page)

  await page.goto('/article')
  await expect(page.getByText('Article Header')).toBeVisible()
  warnings.length = 0

  await page.goBack()
  await expect(page.getByText('This is the Test App Entrypoint page')).toBeVisible()
  await expect(page.getByText('Default Layout', { exact: true })).toBeVisible()
  expect(warnings).toEqual([])
})
