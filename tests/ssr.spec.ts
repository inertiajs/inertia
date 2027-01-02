import { expect, test } from '@playwright/test'
import { consoleMessages, pageLoads } from './support'

const SSR_SERVER_PORT = 13714
const SSR_AUTO_PORTS: Record<string, number> = { vue3: 13718, react: 13719, svelte: 13720 }
const SSR_AUTO_SERVER_PORT = SSR_AUTO_PORTS[process.env.PACKAGE || 'vue3']

test.describe('SSR', () => {
  test.describe('initial page load', () => {
    test('renders HTML with props on the server', async ({ page }) => {
      const response = await page.request.get('/ssr/page1')
      const html = await response.text()

      expect(html).toContain('<script data-page="app" type="application/json">')
      expect(html).toMatch(/Name:.*John Doe/)
      expect(html).toMatch(/Email:.*john@example\.com/)
      expect(html).toContain('Item 1')
      expect(html).toContain('Item 2')
      expect(html).toContain('Item 3')
      expect(html).toMatch(/Count:.*42/)
      expect(html).toMatch(/URL:.*\/ssr\/page1/)
      expect(html).toContain('href="/ssr/page2?page=2"')
      expect(html).toContain('href="./page2?page=2"')
    })

    test('hydrates correctly after initial SSR load', async ({ page }) => {
      consoleMessages.listen(page)

      await page.goto('/ssr/page1')

      await expect(page.getByTestId('ssr-title')).toHaveText('SSR Page 1')
      await expect(page.getByTestId('user-name')).toHaveText('Name: John Doe')
      await expect(page.getByTestId('count')).toHaveText('Count: 42')
      await expect(page.getByTestId('page-url')).toHaveText('URL: /ssr/page1')
      await expect(page.getByTestId('relative-data-link')).toHaveJSProperty(
        'href',
        new URL('/ssr/page2?page=2', page.url()).href,
      )

      expect(consoleMessages.errors).toHaveLength(0)
    })
  })

  test('renders big integers on the server and hydrates them without a mismatch', async ({ page }) => {
    const response = await page.request.get('/ssr/bigint')
    const html = await response.text()

    expect(html).toMatch(/big:.*900719925474099988/)
    expect(html).toContain('{"$bigint":"900719925474099988"}')

    consoleMessages.listen(page)

    await page.goto('/ssr/bigint')

    await expect(page.getByTestId('big')).toHaveText('big: 900719925474099988')
    await expect(page.getByTestId('big-type')).toHaveText('type: bigint')
    await expect(page.getByTestId('nested')).toHaveText('nested: 900719925474099988,2')

    const hydrationErrors = consoleMessages.messages.filter((msg) => msg.includes('Hydration'))
    expect(hydrationErrors).toHaveLength(0)
    expect(consoleMessages.errors).toHaveLength(0)
  })

  test('embeds page data in a script element', async ({ page }) => {
    const response = await page.request.get('/ssr/page-with-script-element')
    const html = await response.text()

    expect(html).toContain('data-page="app"')
    expect(html).toContain('<script data-page="app" type="application/json">')
    expect(html).toContain('Hello from script element! Escape \\u003c\\/script> and \\u003c!--\\u003cscript>.')

    await page.goto('/ssr/page-with-script-element')

    await expect(page.getByTestId('ssr-title')).toHaveText('SSR Page With Script Element')

    const scriptContent = await page.locator('script[data-page="app"]').textContent()
    expect(JSON.parse(scriptContent || '')).toMatchObject({
      component: 'SSR/PageWithScriptElement',
      props: {
        message: 'Hello from script element! Escape </script> and <!--<script>.',
      },
    })
  })

  test('renders multi-byte characters when the SSR request body spans multiple chunks', async ({ page }) => {
    const response = await page.request.get('/ssr/multibyte-body')
    const html = await response.text()

    expect(html).not.toContain('\uFFFD')
    expect(html).toMatch(/Characters:.*175000/)
  })

  test.describe('client-side navigation', () => {
    test('navigates without full page reload after SSR', async ({ page }) => {
      pageLoads.watch(page)

      await page.goto('/ssr/page1')
      await expect(page.getByTestId('ssr-title')).toHaveText('SSR Page 1')

      await page.getByTestId('navigate-link').click()

      await expect(page.getByTestId('ssr-title')).toHaveText('SSR Page 2')
      await expect(page.getByTestId('navigated-status')).toHaveText('Navigated: true')
      expect(pageLoads.count).toBe(1)
    })

    test('can navigate back and forth after SSR', async ({ page, request }) => {
      pageLoads.watch(page)

      await page.goto('/ssr/page1')
      await expect(page.getByTestId('ssr-title')).toHaveText('SSR Page 1')

      await page.getByTestId('navigate-link').click()
      await expect(page.getByTestId('ssr-title')).toHaveText('SSR Page 2')

      await page.getByTestId('back-link').click()
      await expect(page.getByTestId('ssr-title')).toHaveText('SSR Page 1')

      expect(pageLoads.count).toBe(1)

      // Verify SSR server is still healthy
      const response = await request.get(`http://localhost:${SSR_SERVER_PORT}/health`)
      const health = await response.json()
      expect(health.status).toBe('OK')
    })
  })
})

test.describe('SSR useProp', () => {
  test('it hydrates a deferred prop as not loading, then marks it loading until it arrives', async ({ page }) => {
    const html = await (await page.request.get('/ssr/use-prop')).text()

    expect(html).toContain('loading: false')

    consoleMessages.listen(page)

    await page.goto('/ssr/use-prop')

    await expect(page.locator('#orders')).toHaveText('orders: none, loading: true')
    await expect(page.locator('#orders')).toHaveText('orders: orders-loaded, loading: false')

    expect(consoleMessages.messages.filter((message) => message.includes('Hydration'))).toHaveLength(0)
  })
})

test.describe('SSR WhenMounted', () => {
  test('it renders the fallback instead of the children on the server', async ({ page }) => {
    const response = await page.request.get('/ssr/when-mounted')
    const html = await response.text()

    expect(html).toContain('Loading widget...')
    expect(html).not.toContain('Client path:')
  })

  test('it swaps the fallback for the children after hydration and never shows it again', async ({ page }) => {
    consoleMessages.listen(page)
    pageLoads.watch(page, 1)

    await page.goto('/ssr/when-mounted')

    await expect(page.getByTestId('when-mounted-content')).toHaveText('Client path: /ssr/when-mounted')
    await expect(page.getByTestId('when-mounted-fallback')).toHaveCount(0)
    await expect(page.locator('#fallback-renders')).toHaveText('1')

    await page.getByTestId('revisit-link').click()
    await expect(page.getByTestId('when-mounted-content')).toHaveText('Client path: /ssr/when-mounted')
    await expect(page.locator('#fallback-renders')).toHaveText('1')

    await page.getByTestId('leave-link').click()
    await expect(page.getByTestId('ssr-title')).toHaveText('SSR Page 2')

    await page.goBack()
    await expect(page.getByTestId('when-mounted-content')).toHaveText('Client path: /ssr/when-mounted')
    await expect(page.locator('#fallback-renders')).toHaveText('1')

    const hydrationErrors = consoleMessages.messages.filter((msg) => msg.includes('Hydration'))
    expect(hydrationErrors).toHaveLength(0)
    expect(consoleMessages.errors).toHaveLength(0)
    expect(pageLoads.count).toBe(1)
  })

  test('it does not show the fallback when arriving from another SSR page', async ({ page }) => {
    consoleMessages.listen(page)
    pageLoads.watch(page, 1)

    // Page1 has no WhenMounted, so the app has to be what records that hydration is over
    await page.goto('/ssr/page1')
    await expect(page.getByTestId('ssr-title')).toHaveText('SSR Page 1')

    await page.getByTestId('to-when-mounted-link').click()

    await expect(page.getByTestId('when-mounted-content')).toHaveText('Client path: /ssr/when-mounted')
    await expect(page.locator('#fallback-renders')).toHaveText('0')

    expect(consoleMessages.errors).toHaveLength(0)
    expect(pageLoads.count).toBe(1)
  })
})

test.describe('Head title escaping', () => {
  test.beforeEach(() => {
    test.skip(process.env.PACKAGE === 'svelte', 'Svelte adapter has no Head component')
  })

  test('it escapes HTML in the title prop to prevent XSS in SSR output', async ({ page }) => {
    const response = await page.request.get('/ssr/head-with-xss-title')
    const html = await response.text()

    expect(html).not.toContain('</title><script>alert(')
    expect(html).toContain('&lt;/title&gt;&lt;script&gt;')
  })

  test('it runs the titleCallback with the page during SSR', async ({ page }) => {
    const response = await page.request.get('/ssr/head-title?withTitleCallback')
    const html = await response.text()

    expect(html).toContain('<title data-inertia="">SSR Head Title | From Props</title>')
  })

  test('it passes the decoded title to titleCallback and escapes its return value during SSR', async ({ page }) => {
    const response = await page.request.get('/ssr/head-title-encoding?withTitleCallback')
    const html = await response.text()

    expect(html).toContain('<title data-inertia="">Tom &amp; Jerry&#39;s | R&amp;amp;D</title>')
  })
})

test.describe('Head children in the SSR output', () => {
  // Hydration would re-append the managed tags and hide a broken SSR head
  test.use({ javaScriptEnabled: false })

  test.beforeEach(() => {
    test.skip(process.env.PACKAGE === 'svelte', 'Svelte adapter has no Head component')
  })

  test('it keeps the tags in a fragment and the tags after it in the head', async ({ page }) => {
    await page.goto('/ssr/head-with-fragment')

    await expect(page.locator('head meta[name="before-fragment"]')).toHaveCount(1)
    await expect(page.locator('head meta[name="in-fragment-a"]')).toHaveCount(1)
    await expect(page.locator('head meta[name="in-fragment-b"]')).toHaveCount(1)
    await expect(page.locator('head meta[name="after-fragment"]')).toHaveCount(1)
  })
})

test.describe('server head', () => {
  test('it renders server-provided head elements in the SSR output', async ({ page }) => {
    const response = await page.request.get('/ssr/server-head')
    const html = await response.text()

    expect(html).toContain('<title data-inertia="title">Server Head SSR</title>')
    expect(html).toContain('<meta data-inertia="description" name="description" content="Rendered on the server">')
    expect(html).toContain('<link data-inertia="canonical" rel="canonical" href="https://example.com/ssr">')
    expect(html).toContain('Server head rendered on the server')
  })

  test('it preserves title entities when no title callback is configured', async ({ page }) => {
    const response = await page.request.get('/ssr/server-head-title-entity')
    const html = await response.text()

    expect(html).toContain('<title data-inertia="title">What&#039;s new</title>')
    expect(html).not.toContain('What&#39;s new')
  })
})

test.describe('layout props', () => {
  test('it does not leak layout props between SSR requests', async ({ page, browserName }) => {
    const responseA = await page.request.get('/ssr/layout-props-a')
    const htmlA = await responseA.text()

    expect(htmlA).toContain('Page A Content')

    const responseB = await page.request.get('/ssr/layout-props-b')
    const htmlB = await responseB.text()

    expect(htmlB).toContain('Page B Content')
    expect(htmlB).toContain('Default Title')
    expect(htmlB).not.toContain('Page A Title')
  })

  test('it hydrates without errors after setLayoutProps was used in a previous SSR request', async ({
    page,
    browserName,
  }) => {
    consoleMessages.listen(page)

    await page.request.get('/ssr/layout-props-a')
    await page.goto('/ssr/layout-props-b')

    await expect(page.getByTestId('layout-title')).toHaveText('Default Title')
    await expect(page.getByTestId('page-content')).toHaveText('Page B Content')

    const hydrationErrors = consoleMessages.messages.filter((msg) => msg.includes('Hydration'))
    expect(hydrationErrors).toHaveLength(0)
    expect(consoleMessages.errors).toHaveLength(0)
  })

  test('it hydrates without errors on a page that uses layout tuple props', async ({ page, browserName }) => {
    consoleMessages.listen(page)

    await page.goto('/ssr/layout-props-a')

    await expect(page.getByTestId('page-content')).toHaveText('Page A Content')

    const hydrationErrors = consoleMessages.messages.filter((msg) => msg.includes('Hydration'))
    expect(hydrationErrors).toHaveLength(0)
    expect(consoleMessages.errors).toHaveLength(0)
  })

  test('it renders layout tuple props in SSR HTML', async ({ page, browserName }) => {
    const response = await page.request.get('/ssr/layout-props-a')
    const html = await response.text()

    expect(html).toContain('Page A Title')
    expect(html).toContain('Page A Content')
  })

  test('it supports a layout callback that receives page props during SSR', async ({ page, browserName }) => {
    const response = await page.request.get('/ssr/layout-props-callback')
    const html = await response.text()

    expect(html).toContain('Profile: Callback Title')
    expect(html).toContain('Callback Content')
  })

  test('it hydrates a layout callback page without errors', async ({ page, browserName }) => {
    consoleMessages.listen(page)

    await page.goto('/ssr/layout-props-callback')

    await expect(page.getByTestId('layout-title')).toHaveText('Profile: Callback Title')
    await expect(page.getByTestId('page-content')).toHaveText('Callback Content')

    const hydrationErrors = consoleMessages.messages.filter((msg) => msg.includes('Hydration'))
    expect(hydrationErrors).toHaveLength(0)
    expect(consoleMessages.errors).toHaveLength(0)
  })
})

test.describe('SSR Suspense', () => {
  test('it keeps the server HTML of a suspended boundary in place after hydration', async ({ page }) => {
    test.skip(process.env.PACKAGE !== 'react', 'React-only test')

    consoleMessages.listen(page)

    await page.goto('/ssr/suspense-hydration')

    await expect(page.getByTestId('hydration-status')).toHaveText('Hydrated: true')
    await expect(page.getByTestId('suspended-content')).toHaveText('Server rendered content')
    await expect(page.getByTestId('suspense-fallback')).toHaveCount(0)

    await page.getByRole('button', { name: 'Resolve suspended content' }).click()

    await expect(page.getByTestId('suspended-content')).toHaveText('Server rendered content')
    expect(consoleMessages.errors).toHaveLength(0)
  })
})

test.describe('SSR InfiniteScroll', () => {
  test('it renders correct slot props during SSR', async ({ page }) => {
    const response = await page.request.get('/ssr/infinite-scroll')
    const html = await response.text()

    expect(html).toMatch(/Has previous:.*false/)
    expect(html).toMatch(/Has next:.*true/)
  })

  test('it hydrates without mismatch', async ({ page }) => {
    consoleMessages.listen(page)

    await page.goto('/ssr/infinite-scroll')

    await expect(page.getByTestId('has-previous')).toHaveText('Has previous: false')
    await expect(page.getByTestId('has-next')).toHaveText('Has next: true')

    expect(consoleMessages.errors).toHaveLength(0)
  })
})

test.describe('SSR Auto Transform', () => {
  test.describe('Vite plugin SSR transform', () => {
    test('it renders HTML using the auto-transformed SSR entry', async ({ page }) => {
      const response = await page.request.get('/ssr-auto/page1')
      const html = await response.text()

      // Verify server-rendered content from the auto-transformed SSR entry
      expect(html).toContain('data-page=')
      expect(html).toMatch(/Name:.*Auto User/)
      expect(html).toMatch(/Email:.*auto@example\.com/)
      expect(html).toContain('Auto 1')
      expect(html).toContain('Auto 2')
      expect(html).toContain('Auto 3')
      expect(html).toMatch(/Count:.*100/)
      expect(html).toMatch(/URL:.*\/ssr-auto\/page1/)
    })

    test('it hydrates correctly after SSR with auto-transformed entry', async ({ page }) => {
      consoleMessages.listen(page)

      await page.goto('/ssr-auto/page1')

      await expect(page.getByTestId('ssr-title')).toHaveText('SSR Page 1')
      await expect(page.getByTestId('user-name')).toHaveText('Name: Auto User')
      await expect(page.getByTestId('count')).toHaveText('Count: 100')

      expect(consoleMessages.errors).toHaveLength(0)
    })

    test('it handles client-side navigation after auto SSR', async ({ page, request }) => {
      pageLoads.watch(page)

      await page.goto('/ssr-auto/page1')
      await expect(page.getByTestId('ssr-title')).toHaveText('SSR Page 1')

      await page.getByTestId('navigate-link').click()

      await expect(page.getByTestId('ssr-title')).toHaveText('SSR Page 2')
      await expect(page.getByTestId('navigated-status')).toHaveText('Navigated: true')
      expect(pageLoads.count).toBe(1)

      // Verify auto SSR server is healthy
      const response = await request.get(`http://localhost:${SSR_AUTO_SERVER_PORT}/health`)
      const health = await response.json()
      expect(health.status).toBe('OK')
    })

    test('it applies withApp callback during SSR rendering', async ({ page }) => {
      const response = await page.request.get('/ssr-auto/with-app')
      const html = await response.text()

      expect(html).toContain('SSR WithApp')
      expect(html).toMatch(/Value:.*injected-via-withApp/)
    })

    test('it passes page object to withApp callback during SSR rendering', async ({ page }) => {
      const response = await page.request.get('/ssr-auto/with-app')
      const html = await response.text()

      expect(html).toMatch(/Locale:.*en-CA/)
      expect(html).toMatch(/Component:.*SSR\/WithApp/)
    })

    test('it renders components with top-level await during SSR', async ({ page }) => {
      test.skip(process.env.SVELTE_ASYNC !== 'true', 'Requires the async Svelte compiler option')

      const response = await page.request.get('/ssr-auto/async')
      const html = await response.text()

      // Verify that the top-level await resolved correctly on the server
      expect(html).toContain('Async SSR Page')
      expect(html).toContain('Result: Hello from async SSR!')
    })

    test('it hydrates async components without mismatch after SSR', async ({ page }) => {
      test.skip(process.env.SVELTE_ASYNC !== 'true', 'Requires the async Svelte compiler option')

      consoleMessages.listen(page)

      await page.goto('/ssr-auto/async')

      await expect(page.getByTestId('async-ssr-title')).toHaveText('Async SSR Page')
      await expect(page.getByTestId('async-result')).toHaveText('Result: Hello from async SSR!')

      expect(consoleMessages.errors).toHaveLength(0)
    })
  })
})
