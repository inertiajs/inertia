import { Page } from '@inertiajs/core'
import { createComponent, dynamic, renderToStream, renderToString } from '@solidjs/web'
import { createContext, useContext } from 'solid-js'
import { afterEach, describe, expect, it } from 'vitest'
import { config, createInertiaApp, Head, setLayoutProps } from '../src'
import { store as layoutPropsStore } from '../src/layoutProps'

describe('SolidJS 2.0 SSR via createInertiaApp and renderToString', () => {
  afterEach(() => {
    config.replace({})
  })

  it('renders page HTML with data-page and collects Head tags without hydration keys (including > in attributes)', async () => {
    const page: Page = {
      component: 'Welcome',
      props: { errors: {}, greeting: 'Hello from Solid SSR' },
      url: '/welcome',
      version: '1',
      clearHistory: false,
      encryptHistory: false,
      rescuedProps: [],
      flash: {},
      rememberedState: {},
    }

    const Div = dynamic(() => 'div')
    const H1 = dynamic(() => 'h1')
    const Meta = dynamic(() => 'meta')

    function Welcome(props: { greeting: string }) {
      return createComponent(Div, {
        get children() {
          return [
            createComponent(Head, {
              title: 'Welcome',
              get children() {
                return [
                  createComponent(Meta, {
                    name: 'description',
                    content: 'SSR Meta Description',
                    'head-key': 'desc',
                  } as any),
                  createComponent(Meta, {
                    name: 'breadcrumb',
                    content: 'Home > Products > Solid',
                    'head-key': 'crumb',
                  } as any),
                ]
              },
            }),
            createComponent(H1, {
              get children() {
                return props.greeting
              },
            }),
          ]
        },
      })
    }

    const result = await createInertiaApp({
      page,
      render: renderToString,
      title: (t) => `${t} - SSR App`,
      resolve: () => Welcome,
      setup: ({ App, props }) => createComponent(App, props),
    })

    expect(result).toBeDefined()
    expect(result!.body).toContain('Hello from Solid SSR')
    expect(result!.body).toContain('data-page=')
    expect(result!.body).toContain('id="app"')
    expect(result!.head.some((tag) => tag.includes('<title data-inertia="">Welcome - SSR App</title>'))).toBe(true)
    expect(
      result!.head.some(
        (tag) =>
          tag.includes('name="description"') &&
          tag.includes('content="SSR Meta Description"') &&
          tag.includes('data-inertia="desc"') &&
          !tag.includes('_hk='),
      ),
    ).toBe(true)
    expect(
      result!.head.some(
        (tag) =>
          (tag.includes('name="breadcrumb"') && tag.includes('Home &gt; Products &gt; Solid')) ||
          (tag.includes('name="breadcrumb"') && tag.includes('Home > Products > Solid')),
      ),
    ).toBe(true)
  })

  it('propagates Solid Context from withApp during SSR', async () => {
    const SSRContext = createContext('missing')
    const Div = dynamic(() => 'div')

    function SSRPage() {
      const value = useContext(SSRContext)
      return createComponent(Div, {
        get children() {
          return `ctx:${value}`
        },
      })
    }

    const renderPage = await createInertiaApp({
      resolve: () => SSRPage,
      withApp: (app) =>
        createComponent(SSRContext, {
          value: 'ssr-provided',
          get children() {
            return app()
          },
        }),
    })

    expect(typeof renderPage).toBe('function')

    const result = await (renderPage as any)(
      {
        component: 'SSRPage',
        props: { errors: {} },
        url: '/ssr',
        version: '1',
        clearHistory: false,
        encryptHistory: false,
        rescuedProps: [],
        flash: {},
        rememberedState: {},
      },
      renderToString,
    )

    expect(result.body).toContain('ctx:ssr-provided')
  })

  it('supports Fragment layout render functions containing Head and page on SSR', async () => {
    const Div = dynamic(() => 'div')

    function FragPage() {
      return createComponent(Div, {
        get children() {
          return 'Fragment SSR Body'
        },
      })
    }
    ;(FragPage as any).layout = (page: any) => [createComponent(Head, { title: 'Frag Title' }), page]

    const result = await createInertiaApp({
      page: {
        component: 'FragPage',
        props: { errors: {} },
        url: '/frag',
        version: '1',
        clearHistory: false,
        encryptHistory: false,
        rescuedProps: [],
        flash: {},
        rememberedState: {},
      },
      render: renderToString,
      resolve: () => FragPage,
      setup: ({ App, props }) => createComponent(App, props),
    })

    expect(result!.body).toContain('Fragment SSR Body')
    expect(result!.head.some((tag) => tag.includes('<title data-inertia="">Frag Title</title>'))).toBe(true)
  })

  it('includes Solid hydration bootstrap script with nonce in SSR head', async () => {
    const Div = dynamic(() => 'div')
    function SimplePage() {
      return createComponent(Div, {
        get children() {
          return 'Hello'
        },
      })
    }

    const result = await createInertiaApp({
      page: {
        component: 'SimplePage',
        props: { errors: {} },
        url: '/simple',
        version: '1',
        clearHistory: false,
        encryptHistory: false,
        rescuedProps: [],
        flash: {},
        rememberedState: {},
      },
      defaults: { nonce: 'test-csp-nonce' },
      render: renderToString,
      resolve: () => SimplePage,
      setup: ({ App, props }) => createComponent(App, props),
    })

    expect(result!.head[0]).toContain('_$HY')
    expect(result!.head[0]).toContain('nonce="test-csp-nonce"')
  })

  it('adds data-inertia to opening tags even when title text or attribute values contain data-inertia', async () => {
    const Title = dynamic(() => 'title')
    const Meta = dynamic(() => 'meta')
    const Div = dynamic(() => 'div')

    function DataInertiaTextPage() {
      return [
        createComponent(Head, {
          get children() {
            return [
              createComponent(Title, {
                get children() {
                  return 'About data-inertia attributes'
                },
              }),
              createComponent(Meta, {
                name: 'description',
                content: 'Uses data-inertia=1',
              }),
            ]
          },
        }),
        createComponent(Div, {
          get children() {
            return 'Body'
          },
        }),
      ]
    }

    const result = await createInertiaApp({
      page: {
        component: 'DataInertiaTextPage',
        props: { errors: {} },
        url: '/head-edge',
        version: '1',
        clearHistory: false,
        encryptHistory: false,
        rescuedProps: [],
        flash: {},
        rememberedState: {},
      },
      title: (t) => `${t} | App`,
      render: renderToString,
      resolve: () => DataInertiaTextPage,
      setup: ({ App, props }) => createComponent(App, props),
    })

    const titleTags = result!.head.filter((tag) => tag.startsWith('<title'))
    expect(titleTags).toHaveLength(1)
    expect(titleTags[0]).toBe('<title data-inertia="">About data-inertia attributes | App</title>')
    expect(
      result!.head.some(
        (tag) =>
          tag.startsWith('<meta data-inertia=""') &&
          tag.includes('name="description"') &&
          tag.includes('content="Uses data-inertia=1"'),
      ),
    ).toBe(true)
  })

  it('escapes special characters in head-key attributes during SSR', async () => {
    const page: Page = {
      component: 'EscapedHead',
      props: { errors: {} },
      url: '/escaped',
      version: '1',
      clearHistory: false,
      encryptHistory: false,
      rescuedProps: [],
      flash: {},
      rememberedState: {},
    }

    const Meta = dynamic(() => 'meta')

    function EscapedHeadPage() {
      return createComponent(Head, {
        get children() {
          return createComponent(Meta, {
            name: 'custom',
            content: 'safe',
            'head-key': 'k"v<1>',
          } as any)
        },
      })
    }

    const result = await createInertiaApp({
      page,
      render: renderToString,
      resolve: () => EscapedHeadPage,
      setup: ({ App, props }) => createComponent(App, props),
    })

    expect(result).toBeDefined()
    expect(result!.head.some((tag) => tag.includes('data-inertia="k&quot;v&lt;1>"'))).toBe(true)
  })

  it('isolates per-request CSP nonce across concurrent SSR renders', async () => {
    const makePage = (component: string, url: string): Page => ({
      component,
      props: { errors: {} },
      url,
      version: '1',
      clearHistory: false,
      encryptHistory: false,
      rescuedProps: [],
      flash: {},
      rememberedState: {},
    })

    const PageA = () => 'Page A'
    const PageB = () => 'Page B'

    let resolveA!: (comp: typeof PageA) => void
    const pendingA = new Promise<typeof PageA>((r) => {
      resolveA = r
    })

    const renderA = createInertiaApp({
      page: makePage('PageA', '/a'),
      render: renderToString,
      nonce: 'nonce-a',
      resolve: () => pendingA,
      setup: ({ App, props }) => createComponent(App, props),
    })

    const renderB = createInertiaApp({
      page: makePage('PageB', '/b'),
      render: renderToString,
      resolve: async () => PageB,
      setup: ({ App, props }) => createComponent(App, props),
    })

    const resultB = await renderB
    resolveA(PageA)
    const resultA = await renderA

    expect(resultA).toBeDefined()
    expect(resultB).toBeDefined()
    expect(resultA!.head[0]).toContain('nonce="nonce-a"')
    expect(resultB!.head[0]).not.toContain('nonce="nonce-a"')
  })

  it('does not mutate layoutPropsStore during SSR', async () => {
    const PageWithLayoutProps = () => {
      setLayoutProps({ title: 'Should Not Persist' } as any)
      setLayoutProps('header' as any, { badge: 'secret' } as any)
      return 'SSR Page'
    }

    const page: Page = {
      component: 'LayoutPropsPage',
      props: { errors: {} },
      url: '/layout-props',
      version: '1',
      clearHistory: false,
      encryptHistory: false,
      rescuedProps: [],
      flash: {},
      rememberedState: {},
    }

    await createInertiaApp({
      page,
      render: renderToString,
      resolve: () => PageWithLayoutProps,
      setup: ({ App, props }) => createComponent(App, props),
    })

    const snap = layoutPropsStore.get()
    expect(snap.shared).toEqual({})
    expect(snap.named).toEqual({})
  })

  it('does not leak global config nonce into SSR factory mode renders', async () => {
    const factory = (await createInertiaApp({
      resolve: () => () => 'Factory Page',
    })) as (page: Page, renderFn: typeof renderToString) => Promise<{ head: string[]; body: string }>

    // Mutate global config after factory creation to simulate another request or runtime write.
    config.set('nonce', 'leaked-global-nonce')

    const page: Page = {
      component: 'FactoryPage',
      props: { errors: {} },
      url: '/factory',
      version: '1',
      clearHistory: false,
      encryptHistory: false,
      rescuedProps: [],
      flash: {},
      rememberedState: {},
    }

    const result = await factory(page, renderToString)
    expect(result.head[0]).not.toContain('leaked-global-nonce')
  })

  it('forwards CSP nonce to renderToString options in manual and Vite-factory SSR without leaking to global config', async () => {
    const makePage = (component: string, url: string) => ({
      component,
      props: { errors: {} },
      url,
      version: '1',
      clearHistory: false,
      encryptHistory: false,
      rescuedProps: [],
      flash: {},
      rememberedState: {},
    })

    const PageA = () => 'Page A'
    const receivedManualOptions: Array<{ nonce?: string } | undefined> = []
    const receivedFactoryOptions: Array<{ nonce?: string } | undefined> = []

    const manualResult = await createInertiaApp({
      page: makePage('PageA', '/manual'),
      nonce: 'csp-manual-123',
      render: (fn: () => any, options?: { nonce?: string }) => {
        receivedManualOptions.push(options)
        return renderToString(fn, options)
      },
      resolve: async () => PageA,
      setup: ({ App, props }) => createComponent(App, props),
    })

    expect(receivedManualOptions).toEqual([{ nonce: 'csp-manual-123' }])
    expect(manualResult.head[0]).toContain('nonce="csp-manual-123"')

    const factory = await createInertiaApp({
      nonce: 'csp-factory-456',
      resolve: async () => PageA,
      setup: ({ App, props }) => createComponent(App, props),
    })

    expect(typeof factory).toBe('function')
    const factoryResult = await (factory as unknown as Function)(
      makePage('PageA', '/factory'),
      (fn: any, options?: { nonce?: string }) => {
        receivedFactoryOptions.push(options)
        return renderToString(fn, options)
      },
    )

    expect(receivedFactoryOptions).toEqual([{ nonce: 'csp-factory-456' }])
    expect(factoryResult.head[0]).toContain('nonce="csp-factory-456"')
  })

  it('accepts @solidjs/web renderToStream in both manual and Vite-factory SSR modes', async () => {
    const page: Page = {
      component: 'StreamPage',
      props: { errors: {} },
      url: '/stream',
      version: '1',
      clearHistory: false,
      encryptHistory: false,
      rescuedProps: [],
      flash: {},
      rememberedState: {},
    }

    const StreamPage = () => 'Streamed SSR Content'

    const manualResult = await createInertiaApp({
      page,
      render: renderToStream,
      resolve: async () => StreamPage,
      setup: ({ App, props }) => createComponent(App, props),
    })

    expect(manualResult.body).toContain('Streamed SSR Content')

    const factory = await createInertiaApp({
      resolve: async () => StreamPage,
    })

    expect(typeof factory).toBe('function')
    if (typeof factory === 'function') {
      const factoryResult = await factory(page, renderToStream)
      expect(factoryResult.body).toContain('Streamed SSR Content')
    }
  })
})
