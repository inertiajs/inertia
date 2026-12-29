import { expect, Page, test } from '@playwright/test'
import { clickAndWaitForResponse, consoleMessages, requests } from './support'

const recordNavigations = async (page: Page): Promise<string[]> => {
  const urls: string[] = []

  page.on('console', (message) => {
    if (message.text().startsWith('navigate:')) {
      urls.push(message.text().slice('navigate:'.length))
    }
  })

  await page.evaluate(() =>
    window.testing.Inertia.on('navigate', (event) => console.log(`navigate:${event.detail.page.url}`)),
  )

  return urls
}

test.beforeEach(async ({ page }) => {
  await page.goto('/history/1')
})

test('it will not encrypt history by default', async ({ page }) => {
  const historyState1 = await page.evaluate(() => window.history.state)
  await expect(historyState1.page.component).toBe('History/Page')
  await expect(historyState1.page.props.pageNumber).toBe('1')
  await expect(page.getByText('This is page 1')).toBeVisible()

  await clickAndWaitForResponse(page, 'Page 2', '/history/2')
  const historyState2 = await page.evaluate(() => window.history.state)
  await expect(historyState2.page.component).toBe('History/Page')
  await expect(historyState2.page.props.pageNumber).toBe('2')
  await expect(page.getByText('This is page 2')).toBeVisible()

  requests.listen(page)

  await page.goBack()
  await page.waitForURL('/history/1')
  await expect(page.getByText('This is page 1')).toBeVisible()
  await expect(requests.requests).toHaveLength(0)

  await page.goForward()
  await page.waitForURL('/history/2')
  await expect(page.getByText('This is page 2')).toBeVisible()
  await expect(requests.requests).toHaveLength(0)
})

test('it can encrypt history', async ({ page }) => {
  await clickAndWaitForResponse(page, 'Page 3', '/history/3')
  // When history is encrypted, the page is an ArrayBuffer,
  // but Playwright doesn't transfer it as such over the wire (page.evaluate),
  // so if the object is "empty" and the page check below works, it's working.
  await expect
    .poll(async () => {
      const state = await page.evaluate(() => window.history.state)
      return state.page
    })
    .toEqual({})

  requests.listen(page)

  await page.goBack()
  await page.waitForURL('/history/1')
  await expect(page.getByText('This is page 1')).toBeVisible()
  await expect(requests.requests).toHaveLength(0)

  // Double check that this history state did not get encrypted
  const historyState1 = await page.evaluate(() => window.history.state)
  await expect(historyState1.page.component).toBe('History/Page')
  await expect(historyState1.page.props.pageNumber).toBe('1')

  await page.goForward()
  await page.waitForURL('/history/3')
  await expect
    .poll(async () => {
      const state = await page.evaluate(() => window.history.state)
      return state.page
    })
    .toEqual({})
  await expect(page.getByText('This is page 3')).toBeVisible()
  await expect(requests.requests).toHaveLength(0)
})

test('history can be cleared via router', async ({ page }) => {
  await clickAndWaitForResponse(page, 'Page 3', '/history/3')

  await page.waitForTimeout(200)

  await page.goBack()
  await page.waitForURL('/history/1')

  await page.getByRole('button', { name: 'Clear History' }).click()

  requests.listen(page)

  await page.goForward()
  await page.waitForURL('/history/3')
  await expect(page.getByText('This is page 3')).toBeVisible()
  await expect(requests.requests).toHaveLength(1)

  await page.goBack()
  await page.waitForURL('/history/1')
  // Should be the same, non-encrypted history state doesn't get cleared
  await expect(requests.requests).toHaveLength(1)

  await page.goForward()
  await page.waitForURL('/history/3')
  await expect(requests.requests).toHaveLength(1)
})

test('history can be cleared via props', async ({ page }) => {
  await clickAndWaitForResponse(page, 'Page 3', '/history/3')
  await clickAndWaitForResponse(page, 'Page 4', '/history/4')

  requests.listen(page)

  await page.goBack()
  await page.waitForURL('/history/3')
  await expect(page.getByText('This is page 3')).toBeVisible()
  await expect(requests.requests).toHaveLength(1)

  await page.goBack()
  await page.waitForURL('/history/1')
  // Should be the same, non-encrypted history state doesn't get cleared
  await expect(requests.requests).toHaveLength(1)

  await page.goForward()
  await page.waitForURL('/history/3')
  await expect(requests.requests).toHaveLength(1)
})

test('it does not restore prefetched pages after history is cleared', async ({ page }) => {
  await page.goto('/history/prefetch/home')

  const prefetch = page.waitForResponse('/history/prefetch/dashboard')
  await page.getByRole('link', { name: 'Dashboard' }).hover()
  await prefetch

  await page.getByRole('link', { name: 'Dashboard' }).click()
  await expect(page.getByText('This is the dashboard page.')).toBeVisible()

  await clickAndWaitForResponse(page, 'Sign out', '/history/prefetch/signed-out')
  await expect(page.getByText('This is the signed-out page.')).toBeVisible()

  requests.listen(page)

  await page.goBack()
  await page.waitForURL('/history/prefetch/dashboard')
  await expect(page.getByText('This is the dashboard page.')).toBeVisible()
  await expect(requests.requests).toHaveLength(1)
})

test('it does not cache prefetches that are still in flight when history is cleared', async ({ page }) => {
  await page.goto('/history/prefetch/home')

  const prefetchRequest = page.waitForRequest('/history/prefetch/reports')
  const prefetchResponse = page.waitForResponse('/history/prefetch/reports')
  await page.getByRole('link', { name: 'Reports' }).hover()
  await prefetchRequest

  await clickAndWaitForResponse(page, 'Sign out', '/history/prefetch/signed-out')
  await expect(page.getByText('This is the signed-out page.')).toBeVisible()
  await prefetchResponse

  requests.listen(page)

  await page.getByRole('link', { name: 'Reports' }).click()
  await expect(page.getByText('This is the reports page.')).toBeVisible()
  await expect(requests.requests).toHaveLength(1)
})

test('it does not clear history again on a client-side visit from a page that cleared it', async ({ page }) => {
  await page.goto('/history/prefetch/home')

  await clickAndWaitForResponse(page, 'Sign out', '/history/prefetch/signed-out')
  await expect(page.getByText('This is the signed-out page.')).toBeVisible()

  await page.evaluate(() =>
    window.testing.Inertia.push({
      url: '/history/prefetch/signed-out?step=2',
      props: (props) => ({ ...props, page: 'next step' }),
    }),
  )
  await expect(page.getByText('This is the next step page.')).toBeVisible()

  requests.listen(page)

  await page.goBack()
  await page.waitForURL('/history/prefetch/signed-out')
  await expect(page.getByText('This is the signed-out page.')).toBeVisible()
  await expect(requests.requests).toHaveLength(0)
})

test('multi byte strings can be encrypted', async ({ page }) => {
  await clickAndWaitForResponse(page, 'Page 5', '/history/5')

  // Check that the history state has a 'page' key
  const historyState5Keys = await page.evaluate(() => Object.keys(window.history.state))
  await expect(historyState5Keys).toContain('page')

  // When history is encrypted, the page is an ArrayBuffer,
  // but Playwright doesn't transfer it as such over the wire (page.evaluate),
  // so if the object is "empty" and the page check below works, it's working.
  const historyState5Page = await page.evaluate(() => window.history.state.page)
  await expect(historyState5Page).toEqual({})

  await expect(page.getByText('Multi byte character: 😃')).toBeVisible()

  await clickAndWaitForResponse(page, 'Page 1', '/history/1')

  await expect(page.getByText('Multi byte character: n/a')).toBeVisible()

  requests.listen(page)

  await page.goBack()
  await page.waitForURL('/history/5')
  await expect(page.getByText('This is page 5')).toBeVisible()
  await expect(requests.requests).toHaveLength(0)
  await expect(page.getByText('Multi byte character: 😃')).toBeVisible()
})

test('url will update after scrolling and pressing back', async ({ page }) => {
  // Weird bug that surfaced after setting scroll restoration to manual
  await page.waitForURL('/history/1')
  await clickAndWaitForResponse(page, 'Page 5', '/history/5')
  await page.evaluate(() => (window as any).scrollTo(0, 1000))
  await page.goBack()
  await page.waitForURL('/history/1')
  await page.waitForTimeout(200)
  await page.waitForURL('/history/1')
})

test('it handles bfcache restoration after history is cleared', async ({ page }) => {
  await clickAndWaitForResponse(page, 'Page 3', '/history/3')
  await expect(page.getByText('This is page 3')).toBeVisible()

  // Simulate clearHistory removing the encryption keys
  await page.evaluate(() => {
    window.sessionStorage.removeItem('historyKey')
    window.sessionStorage.removeItem('historyIv')
  })

  requests.listen(page)

  // Simulate bfcache restoration
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
  })

  await page.waitForTimeout(1000)
  expect(requests.requests.length).toBeGreaterThan(0)
})

test('it does not leak cleared history entries through a known plaintext', async ({ page }) => {
  // User A opens the public page, which looks the same for every user. The page is encrypted,
  // so its entry is stored as ciphertext in window.history.state.
  await page.goto('/encrypted-history/public')
  await expect(page.getByRole('heading', { name: 'Public page' })).toBeVisible()

  // User A then opens the private page. Its token is random on every request, so nobody but
  // A has ever seen this exact token. This entry is encrypted with the same key as the first.
  const privateResponse = page.waitForResponse('/encrypted-history/private')
  await page.getByRole('link', { exact: true, name: 'Private page' }).click()
  await privateResponse
  await expect(page.getByRole('heading', { name: 'Private page' })).toBeVisible()

  const tokenOfUserA = await page.locator('#token').textContent()

  expect(tokenOfUserA).toMatch(/^[0-9a-f-]{36}$/)

  // User A logs out. The logout page responds with clearHistory, which removes the encryption
  // key and IV from sessionStorage, so A's two entries can no longer be decrypted. The entries
  // themselves stay in the browser history as ciphertext.
  const logoutResponse = page.waitForResponse('/encrypted-history/logout')
  await page.getByRole('link', { exact: true, name: 'Log out' }).click()
  await logoutResponse

  // Inertia clears the key before it renders the logout page, so once it's visible the key is gone
  await expect(page.getByRole('heading', { name: 'Logged out' })).toBeVisible()

  const keyAfterLogout = await page.evaluate(() => window.sessionStorage.getItem('historyKey'))

  expect(keyAfterLogout).toBeNull()

  // User B now sits down at the same browser. Going back to the private page makes Inertia try
  // to decrypt A's entry. That fails, so Inertia visits the server to replace the entry with a
  // fresh page. Going offline first makes that visit fail, so A's ciphertext stays in place.
  await page.context().setOffline(true)

  await page.goBack()
  await page.waitForURL('/encrypted-history/private')

  // Copy the raw ciphertext of A's private page out of history.state
  const privateEntryOfUserA = await page.evaluate(() => {
    const entry = window.history.state.page

    return entry instanceof ArrayBuffer ? Array.from(new Uint8Array(entry)) : null
  })

  expect(privateEntryOfUserA).not.toBeNull()

  await page.goBack()
  await page.waitForURL('/encrypted-history/public')

  // Copy the raw ciphertext of A's public page as well
  const publicEntryOfUserA = await page.evaluate(() => {
    const entry = window.history.state.page

    return entry instanceof ArrayBuffer ? Array.from(new Uint8Array(entry)) : null
  })

  expect(publicEntryOfUserA).not.toBeNull()

  // Back online, B opens the public page as themselves. Because it looks the same for every
  // user, B now knows the exact plaintext that is hidden inside A's public page entry.
  await page.context().setOffline(false)
  await page.goto('/encrypted-history/public')

  // B's own entry is encrypted under a brand new key. Inertia writes the entry to history.state
  // before it renders the page, so once the page is visible B can decrypt it with that key,
  // which is allowed since it's B's own entry.
  await expect(page.getByRole('heading', { name: 'Public page' })).toBeVisible()

  const publicPlaintext = await page.evaluate(async () =>
    JSON.stringify(await (window as any).testing.Inertia.decryptHistory()),
  )

  expect(publicPlaintext).toContain('"title":"Public page"')

  // The attack. A's two entries were encrypted with the same key and IV, so both were mixed
  // with the same keystream S: the private entry is P_private xor S, and the public entry is
  // P_public xor S. XORing the two entries cancels S out and leaves P_private xor P_public.
  // XORing in the known P_public then leaves P_private, without ever knowing the key.
  const publicBytes = new TextEncoder().encode(publicPlaintext)
  const recoveredBytes = new Uint8Array(publicBytes.length)

  for (let index = 0; index < publicBytes.length; index++) {
    recoveredBytes[index] = publicBytes[index] ^ publicEntryOfUserA![index] ^ privateEntryOfUserA![index]
  }

  const recovered = new TextDecoder().decode(recoveredBytes)

  // With a fresh IV for every entry, the two keystreams differ and this is just noise. With a
  // shared IV, it contains A's private page, including the token that only A has seen.
  expect(recovered).not.toContain(tokenOfUserA)
})

test('it fetches history entries that an earlier version encrypted with a shared IV from the server', async ({
  page,
}) => {
  await page.goto('/encrypted-history/public')
  await expect(page.getByRole('heading', { name: 'Public page' })).toBeVisible()

  // Rewrite the current entry the way earlier versions stored it: one shared IV in
  // sessionStorage, and the ciphertext without an IV in front of it
  const earlierKey = await page.evaluate(async () => {
    const currentPage = await (window as any).testing.Inertia.decryptHistory()
    const rawKey = new Uint8Array(JSON.parse(window.sessionStorage.getItem('historyKey')!))
    const key = await window.crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['encrypt'])
    const sharedIv = window.crypto.getRandomValues(new Uint8Array(12))
    const legacyEntry = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: sharedIv },
      key,
      new TextEncoder().encode(JSON.stringify(currentPage)),
    )

    window.sessionStorage.setItem('historyIv', JSON.stringify(Array.from(sharedIv)))
    window.history.replaceState({ ...window.history.state, page: legacyEntry }, '', window.location.href)

    return window.sessionStorage.getItem('historyKey')
  })

  await clickAndWaitForResponse(page, 'Private page', '/encrypted-history/private')
  await expect(page.getByRole('heading', { name: 'Private page' })).toBeVisible()

  const storageAfterUpgrade = await page.evaluate(() => ({
    key: window.sessionStorage.getItem('historyKey'),
    iv: window.sessionStorage.getItem('historyIv'),
  }))

  expect(storageAfterUpgrade.key).not.toBeNull()
  expect(storageAfterUpgrade.key).not.toBe(earlierKey)
  expect(storageAfterUpgrade.iv).toBeNull()

  const publicResponse = page.waitForResponse('/encrypted-history/public')
  await page.goBack()
  await publicResponse

  await expect(page).toHaveURL('/encrypted-history/public')
  await expect(page.getByRole('heading', { name: 'Public page' })).toBeVisible()
})

test('it updates the url when an entry that cannot be decrypted reloads to the page that was written last', async ({
  page,
}) => {
  const visit = (url: string) =>
    page.evaluate((url) => new Promise((resolve) => window.testing.Inertia.visit(url, { onFinish: resolve })), url)

  await page.goto('/encrypted-history/sign-in')
  await visit('/encrypted-history/account/a')
  await visit('/encrypted-history/account/b')
  await expect(page.getByRole('heading', { name: 'Account b' })).toBeVisible()

  // Logging out clears the history, and both account pages now redirect to the same login page
  await visit('/encrypted-history/logout')
  await expect(page.getByRole('heading', { name: 'Logged out' })).toBeVisible()

  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible()
  await expect(page).toHaveURL('/encrypted-history/login')

  const reload = page.waitForResponse('/encrypted-history/account/a')
  await page.goBack()
  await reload
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible()
  await expect(page).toHaveURL('/encrypted-history/login')

  // Both entries were rewritten with the new key, so they're restored from history without another request
  const restoreFromHistory = async (move: () => Promise<unknown>) => {
    await page.evaluate(() => {
      ;(window as any).historyRestore = new Promise<string>((resolve) => {
        const stop = window.testing.Inertia.on('navigate', (event) => {
          if (event.detail.type === 'history') {
            stop()
            resolve(event.detail.page.url)
          }
        })
      })
    })

    await move()

    return page.evaluate(() => (window as any).historyRestore as Promise<string>)
  }

  requests.listen(page)
  await expect(restoreFromHistory(() => page.goForward())).resolves.toContain('/encrypted-history/login')
  await expect(restoreFromHistory(() => page.goBack())).resolves.toContain('/encrypted-history/login')
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible()
  expect(requests.requests).toHaveLength(0)
})

test('will pull from server if history version is different than current version when pressing back', async ({
  page,
}) => {
  const rememberedDraft = () =>
    page.evaluate(() => ({
      restored: window.testing.Inertia.restore('form'),
      inHistory: window.history.state?.page?.rememberedState?.form,
    }))

  await page.goto('/history/version/1')
  await page.waitForURL('/history/version/1')
  await page.evaluate(() => window.testing.Inertia.remember({ draft: 'one' }, 'form'))
  await expect.poll(rememberedDraft).toEqual({ restored: { draft: 'one' }, inHistory: { draft: 'one' } })

  await clickAndWaitForResponse(page, 'Page 2', '/history/version/2')
  await page.evaluate(() => window.testing.Inertia.remember({ draft: 'two' }, 'form'))
  await expect.poll(rememberedDraft).toEqual({ restored: { draft: 'two' }, inHistory: { draft: 'two' } })

  requests.listen(page)

  const reload = page.waitForResponse('/history/version/1')
  await page.goBack()
  await reload
  await page.waitForURL('/history/version/1')
  await page.waitForTimeout(200)
  await expect(requests.requests).toHaveLength(1)

  // The reload preserves state, so the draft remembered on the entry we went back to survives it
  await expect.poll(rememberedDraft).toEqual({ restored: { draft: 'one' }, inHistory: { draft: 'one' } })
})

test('it keeps the restored page when the back button is pressed while the next page is still loading', async ({
  page,
}) => {
  await page.goto('/auto/props')
  await expect(page.getByTestId('props-title')).toBeVisible()

  // Gives the back button an entry within the app to return to
  await page.evaluate(() => window.testing.Inertia.visit('/auto/props?again=1'))
  await page.waitForURL('/auto/props?again=1')

  let releaseHomeChunk!: () => void
  const homeChunkHeld = new Promise<void>((resolve) => (releaseHomeChunk = resolve))
  const homeChunkRequested = new Promise<void>((resolve) => {
    page.route('**/Home-*.js', async (route) => {
      resolve()
      await homeChunkHeld
      await route.continue()
    })
  })

  await page.getByTestId('home-link').click()
  await homeChunkRequested

  await page.goBack()
  await page.waitForURL('/auto/props')

  const navigations = await recordNavigations(page)

  releaseHomeChunk()

  // Responses are applied one at a time, so this reload only finishes after the superseded visit was handled
  await page.evaluate(() => new Promise((resolve) => window.testing.Inertia.reload({ onFinish: resolve })))

  expect(navigations).toEqual([])

  await expect(page.getByTestId('props-title')).toBeVisible()
  await expect(page.getByTestId('vite-title')).not.toBeVisible()
  await expect(page).toHaveURL('/auto/props')
})

test('it keeps the restored page when the back button is pressed after a deferred response arrived', async ({
  page,
}) => {
  await page.goto('/history/held-deferred/home')
  await expect(page.getByText('This is the home page.')).toBeVisible()

  await page.getByRole('link', { name: 'Open the post' }).click()
  await page.waitForURL('/history/held-deferred/post')
  await page.waitForFunction(() => window.releaseHeldResponse !== undefined)

  await page.goBack()
  await page.waitForURL('/history/held-deferred/home')
  await expect(page.getByText('This is the home page.')).toBeVisible()

  const navigations = await recordNavigations(page)

  await page.getByRole('button', { name: 'Release held response' }).click()

  // Responses are applied one at a time, so this reload only finishes after the released response was handled
  await page.evaluate(() => new Promise((resolve) => window.testing.Inertia.reload({ onFinish: resolve })))

  expect(navigations).toEqual([])

  await expect(page).toHaveURL('/history/held-deferred/home')
  await expect(page.getByText('This is the home page.')).toBeVisible()
  await expect(page.getByText('Comments loaded')).not.toBeVisible()
})

const holdNextEncryption = (page: Page) =>
  page.evaluate(() => {
    const encrypt = window.crypto.subtle.encrypt.bind(window.crypto.subtle)

    window.crypto.subtle.encrypt = (...args) => {
      window.crypto.subtle.encrypt = encrypt

      return new Promise((resolve) => ((window as any).releaseEncryption = resolve)).then(() => encrypt(...args))
    }
  })

test('it does not write a page onto the entry restored by the back button while the page is being encrypted', async ({
  page,
}) => {
  await page.goto('/history/prefetch/home')
  await page.evaluate(() => window.testing.Inertia.visit('/history/prefetch/dashboard'))
  await page.waitForURL('/history/prefetch/dashboard')
  await expect(page.getByText('This is the dashboard page.')).toBeVisible()

  consoleMessages.listen(page)

  // Holding the encryption of the next history entry keeps the reload's history write queued
  await holdNextEncryption(page)
  await page.evaluate(() => window.testing.Inertia.reload({ onSuccess: () => console.log('reload success') }))
  await page.waitForFunction(() => (window as any).releaseEncryption !== undefined)

  await page.goBack()
  await page.waitForURL('/history/prefetch/home')
  await expect(page.getByText('This is the home page.')).toBeVisible()

  await page.evaluate(() => (window as any).releaseEncryption())

  // History writes are applied one at a time, so this reload only finishes after the released write was handled
  await page.evaluate(() => new Promise((resolve) => window.testing.Inertia.reload({ onFinish: resolve })))

  await expect(page).toHaveURL('/history/prefetch/home')
  await expect(page.getByText('This is the home page.')).toBeVisible()
  expect(consoleMessages.messages).not.toContain('reload success')
})

test('it does not continue an instant visit whose placeholder page the back button overtook', async ({ page }) => {
  await page.goto('/history/prefetch/home')
  await page.evaluate(() => window.testing.Inertia.visit('/history/prefetch/dashboard'))
  await page.waitForURL('/history/prefetch/dashboard')
  await expect(page.getByText('This is the dashboard page.')).toBeVisible()

  await holdNextEncryption(page)
  await page.evaluate(() =>
    window.testing.Inertia.visit('/history/prefetch/settings', { component: 'History/Prefetch' }),
  )
  await page.waitForFunction(() => (window as any).releaseEncryption !== undefined)

  requests.listen(page)

  await page.goBack()
  await page.waitForURL('/history/prefetch/home')
  await expect(page.getByText('This is the home page.')).toBeVisible()

  await page.evaluate(() => (window as any).releaseEncryption())
  await page.evaluate(() => new Promise((resolve) => window.testing.Inertia.reload({ onFinish: resolve })))

  await expect(page).toHaveURL('/history/prefetch/home')
  await expect(page.getByText('This is the home page.')).toBeVisible()
  expect(requests.requests.map((request) => new URL(request.url()).pathname)).not.toContain(
    '/history/prefetch/settings',
  )
})

test('it does not push a page that is still being encrypted when the back button is pressed', async ({ page }) => {
  await page.goto('/history/prefetch/home')
  await page.evaluate(() => window.testing.Inertia.visit('/history/prefetch/dashboard'))
  await page.waitForURL('/history/prefetch/dashboard')
  await expect(page.getByText('This is the dashboard page.')).toBeVisible()

  consoleMessages.listen(page)

  await holdNextEncryption(page)
  await page.evaluate(() =>
    window.testing.Inertia.visit('/history/prefetch/settings', { onSuccess: () => console.log('visit success') }),
  )
  await page.waitForFunction(() => (window as any).releaseEncryption !== undefined)

  await page.goBack()
  await page.waitForURL('/history/prefetch/home')
  await expect(page.getByText('This is the home page.')).toBeVisible()

  await page.evaluate(() => (window as any).releaseEncryption())
  await page.evaluate(() => new Promise((resolve) => window.testing.Inertia.reload({ onFinish: resolve })))

  await expect(page).toHaveURL('/history/prefetch/home')
  await expect(page.getByText('This is the home page.')).toBeVisible()
  expect(consoleMessages.messages).not.toContain('visit success')

  // The dropped page didn't get an entry, so Forward returns to the dashboard
  await page.goForward()
  await page.waitForURL('/history/prefetch/dashboard')
  await expect(page.getByText('This is the dashboard page.')).toBeVisible()
})

test('it does not report a client-side visit whose page the back button overtook', async ({ page }) => {
  await page.goto('/history/prefetch/home')
  await page.evaluate(() => window.testing.Inertia.visit('/history/prefetch/dashboard'))
  await page.waitForURL('/history/prefetch/dashboard')
  await expect(page.getByText('This is the dashboard page.')).toBeVisible()

  consoleMessages.listen(page)

  await holdNextEncryption(page)
  await page.evaluate(() =>
    window.testing.Inertia.push({
      url: '/history/prefetch/dashboard?tab=client',
      onSuccess: () => console.log('push success'),
      onFinish: () => console.log('push finish'),
    }),
  )
  await page.waitForFunction(() => (window as any).releaseEncryption !== undefined)

  await page.goBack()
  await page.waitForURL('/history/prefetch/home')
  await expect(page.getByText('This is the home page.')).toBeVisible()

  await page.evaluate(() => (window as any).releaseEncryption())
  await page.evaluate(() => new Promise((resolve) => window.testing.Inertia.reload({ onFinish: resolve })))

  await expect(page).toHaveURL('/history/prefetch/home')
  expect(consoleMessages.messages).not.toContain('push success')
  expect(consoleMessages.messages).toContain('push finish')
})

test('it does not load the deferred props of a page that the back button overtook', async ({ page }) => {
  await page.goto('/history/prefetch/home')
  await page.evaluate(() => window.testing.Inertia.visit('/history/prefetch/dashboard'))
  await page.waitForURL('/history/prefetch/dashboard')
  await expect(page.getByText('This is the dashboard page.')).toBeVisible()

  await holdNextEncryption(page)

  // Stands in for a client-side visit to a page that has deferred props
  await page.evaluate(() =>
    window.testing.Inertia.push({
      url: '/history/prefetch/dashboard?tab=extra',
      deferredProps: { default: ['extra'] },
    } as any),
  )
  await page.waitForFunction(() => (window as any).releaseEncryption !== undefined)

  await page.goBack()
  await page.waitForURL('/history/prefetch/home')
  await expect(page.getByText('This is the home page.')).toBeVisible()

  requests.listen(page)

  await page.evaluate(() => (window as any).releaseEncryption())

  // The next page that is set has the dropped page's URL, and must not load the deferred props that page asked for
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        window.testing.Inertia.visit('/history/prefetch/dashboard?tab=extra', { onFinish: resolve }),
      ),
  )
  await expect(page.getByText('This is the dashboard page.')).toBeVisible()

  // A deferred props request starts once the page is shown, so this reload only finishes after it was sent
  await page.evaluate(() => new Promise((resolve) => window.testing.Inertia.reload({ onFinish: resolve })))

  expect(requests.requests.map((request) => request.headers()['x-inertia-partial-data'])).not.toContain('extra')
})

test('it does not announce an initial page that the back button overtook', async ({ page }) => {
  await page.goto('/history/prefetch/home')
  await page.evaluate(() => window.testing.Inertia.visit('/history/prefetch/dashboard'))
  await page.waitForURL('/history/prefetch/dashboard')
  await expect(page.getByText('This is the dashboard page.')).toBeVisible()

  // Holds the encryption of the first history entry that is written after the reload
  await page.addInitScript(() => {
    const encrypt = window.crypto.subtle.encrypt.bind(window.crypto.subtle)
    const held = new Promise((resolve) => ((window as any).releaseEncryption = resolve))

    window.crypto.subtle.encrypt = (...args) => {
      ;(window as any).encrypting = true

      return held.then(() => encrypt(...args))
    }

    ;(window as any).navigations = []
    document.addEventListener('inertia:navigate', (event) => (window as any).navigations.push(event.detail.type))
  })
  await page.reload()
  await page.waitForFunction(() => (window as any).encrypting)

  await page.goBack()
  await page.waitForURL('/history/prefetch/home')
  await expect(page.getByText('This is the home page.')).toBeVisible()

  await page.evaluate(() => (window as any).releaseEncryption())
  await page.evaluate(() => new Promise((resolve) => window.testing.Inertia.reload({ onFinish: resolve })))

  expect(await page.evaluate(() => (window as any).navigations)).toEqual(['history'])
})

test('it does not keep the optimistic update of an instant visit that the back button overtook', async ({ page }) => {
  await page.goto('/history/prefetch/home')
  await page.evaluate(() => window.testing.Inertia.visit('/history/prefetch/dashboard'))
  await page.waitForURL('/history/prefetch/dashboard')
  await expect(page.getByText('This is the dashboard page.')).toBeVisible()

  await holdNextEncryption(page)
  await page.evaluate(() =>
    window.testing.Inertia.visit('/history/prefetch/dashboard?tab=instant', {
      component: 'History/Prefetch',
      optimistic: () => ({ page: 'optimistic' }),
    }),
  )
  await page.waitForFunction(() => (window as any).releaseEncryption !== undefined)

  await page.goBack()
  await page.waitForURL('/history/prefetch/home')
  await expect(page.getByText('This is the home page.')).toBeVisible()

  await page.evaluate(() => (window as any).releaseEncryption())

  // Rolling back a failed update replays the updates that are still registered
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        window.testing.Inertia.post(
          '/optimistic/server-error',
          {},
          { optimistic: () => ({ loadedAt: 0 }), onHttpException: () => false, onFinish: resolve },
        ),
      ),
  )
  await expect(page.getByText('Loaded at: 0', { exact: true })).not.toBeVisible()
  await expect(page.getByText('This is the home page.')).toBeVisible()
})

test('it does not load the deferred props of the first of two pages that the back button overtook', async ({
  page,
}) => {
  await page.goto('/history/prefetch/home')
  await page.evaluate(() => window.testing.Inertia.visit('/history/prefetch/dashboard'))
  await page.waitForURL('/history/prefetch/dashboard')
  await expect(page.getByText('This is the dashboard page.')).toBeVisible()

  await holdNextEncryption(page)
  await page.evaluate(() =>
    window.testing.Inertia.visit('/history/prefetch/settings', {
      onBeforeUpdate: (page) => (page.deferredProps = { default: ['extra'] }),
    }),
  )
  await page.waitForFunction(() => (window as any).releaseEncryption !== undefined)
  await page.evaluate(() =>
    window.testing.Inertia.push({
      url: '/history/prefetch/dashboard?tab=extra',
      deferredProps: { default: ['other'] },
    } as any),
  )

  await page.goBack()
  await page.waitForURL('/history/prefetch/home')
  await expect(page.getByText('This is the home page.')).toBeVisible()

  requests.listen(page)

  await page.evaluate(() => (window as any).releaseEncryption())
  await page.evaluate(() => window.testing.Inertia.visit('/history/prefetch/settings'))
  await expect(page.getByText('This is the settings page.')).toBeVisible()

  // A deferred props request starts once the page is shown, so this reload only finishes after it was sent
  await page.evaluate(() => new Promise((resolve) => window.testing.Inertia.reload({ onFinish: resolve })))

  expect(requests.requests.map((request) => request.headers()['x-inertia-partial-data'])).not.toContain('extra')
})
