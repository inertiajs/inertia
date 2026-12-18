import {
  buildSSRBody,
  configureLive,
  CreateInertiaAppOptions,
  CreateInertiaAppOptionsForCSR,
  CreateInertiaAppOptionsForSSR,
  exposeInterceptors,
  getInitialPageFromDOM,
  http as httpModule,
  InertiaAppSSRResponse,
  LiveAppOption,
  Page,
  PageProps,
  router,
  setupProgress,
  SharedPageProps,
} from '@inertiajs/core'
import {
  createComponent,
  generateHydrationScript,
  hydrate,
  isServer,
  type JSX,
  render as solidRender,
  renderToString,
} from '@solidjs/web'
import App, { type InertiaApp, type InertiaAppProps } from './App'
import { config } from './config'
import type { SolidComponent, SolidInertiaAppConfig } from './types'

export type SetupOptions<ElementType, SharedProps extends PageProps> = {
  el: ElementType
  App: InertiaApp<SharedProps>
  props: InertiaAppProps<SharedProps>
}

type ComponentResolver = (
  name: string,
  page?: Page<SharedPageProps>,
) => SolidComponent | Promise<SolidComponent> | { default: SolidComponent }

type SolidWithApp<SharedProps extends PageProps> = (
  app: () => JSX.Element,
  options: { ssr: boolean; page: Page<SharedProps> },
) => JSX.Element

// Accept `PromiseLike<string>` so `@solidjs/web`'s `renderToStream` (a thenable, not a full
// Promise) type-checks directly alongside `renderToString` and custom async renderers.
type SSRRenderFn = (fn: () => JSX.Element, options?: { nonce?: string }) => string | PromiseLike<string>

type InertiaAppOptionsForCSR<SharedProps extends PageProps> = CreateInertiaAppOptionsForCSR<
  SharedProps,
  ComponentResolver,
  SetupOptions<HTMLElement, SharedProps>,
  void,
  SolidInertiaAppConfig
> &
  LiveAppOption & {
    withApp?: never
  }

type InertiaAppOptionsForSSR<SharedProps extends PageProps> = CreateInertiaAppOptionsForSSR<
  SharedProps,
  ComponentResolver,
  SetupOptions<null, SharedProps>,
  (() => JSX.Element) | JSX.Element,
  SolidInertiaAppConfig
> & {
  render: typeof renderToString | SSRRenderFn
  withApp?: never
  live?: never
}

type InertiaAppOptionsAuto<SharedProps extends PageProps> = Omit<
  CreateInertiaAppOptions<
    ComponentResolver,
    SetupOptions<HTMLElement | null, SharedProps>,
    (() => JSX.Element) | JSX.Element | void,
    SolidInertiaAppConfig
  >,
  'setup'
> &
  LiveAppOption & {
    page?: Page<SharedProps>
    render?: undefined
  } & (
    | { setup?: undefined; withApp?: SolidWithApp<SharedProps> }
    | {
        setup: (options: SetupOptions<HTMLElement | null, SharedProps>) => (() => JSX.Element) | JSX.Element | void
        withApp?: never
      }
  )

type RenderFunction<SharedProps extends PageProps> = (
  page: Page<SharedProps>,
  renderToStringFn: SSRRenderFn,
) => Promise<InertiaAppSSRResponse>

export default async function createInertiaApp<SharedProps extends PageProps = PageProps & SharedPageProps>(
  options: InertiaAppOptionsForCSR<SharedProps>,
): Promise<void>
export default async function createInertiaApp<SharedProps extends PageProps = PageProps & SharedPageProps>(
  options: InertiaAppOptionsForSSR<SharedProps>,
): Promise<InertiaAppSSRResponse>
export default async function createInertiaApp<SharedProps extends PageProps = PageProps & SharedPageProps>(
  options?: InertiaAppOptionsAuto<SharedProps>,
): Promise<void | RenderFunction<SharedProps>>
export default async function createInertiaApp<SharedProps extends PageProps = PageProps & SharedPageProps>(
  {
    id = 'app',
    resolve,
    setup,
    title,
    progress = {},
    page,
    render,
    defaults = {},
    nonce,
    http,
    layout,
    live,
    serverHead,
    withApp,
    dev = !!import.meta.env?.DEV,
  }:
    | InertiaAppOptionsForCSR<SharedProps>
    | InertiaAppOptionsForSSR<SharedProps>
    | InertiaAppOptionsAuto<SharedProps> = {} as InertiaAppOptionsAuto<SharedProps>,
): Promise<InertiaAppSSRResponse | RenderFunction<SharedProps> | void> {
  // ⚠️ INVARIANT: Capture the per-call nonce locally before any `await` so
  // concurrent SSR renders cannot overwrite each other's CSP nonce through
  // the module-level `config` singleton.
  const resolvedNonce = nonce ?? defaults.nonce
  const server = isServer || typeof window === 'undefined'

  config.replace(defaults)

  // Only mirror `nonce` into the global `config` singleton on the client (where
  // core's dialog/progress helpers read it); SSR uses `resolvedNonce` per call.
  if (nonce && !server) {
    config.set('nonce', nonce)
  }

  if (http) {
    httpModule.setClient(http)
  }

  if (live) {
    configureLive(live)
  }

  if (dev) {
    exposeInterceptors()
  }

  const resolveComponent = (name: string, targetPage?: Page) =>
    Promise.resolve(resolve!(name, targetPage)).then((module) => {
      return ((module as { default?: SolidComponent }).default || module) as SolidComponent
    })

  // SSR render function factory used by @inertiajs/vite's SSR transform
  if (server && !page && !render) {
    return async (targetPage: Page<SharedProps>, renderFn: SSRRenderFn) => {
      let head: string[] = []

      const initialComponent = await resolveComponent(targetPage.component, targetPage)

      const props: InertiaAppProps<SharedProps> = {
        initialPage: targetPage,
        initialComponent,
        resolveComponent,
        titleCallback: title,
        onHeadUpdate: (elements: string[]) => (head = elements),
        defaultLayout: layout,
        serverHead,
        hydrated: false,
      }

      const renderTree = (): JSX.Element => {
        if (setup) {
          const result = (setup as (options: SetupOptions<null, SharedProps>) => (() => JSX.Element) | JSX.Element)({
            el: null,
            App,
            props,
          })
          return typeof result === 'function' ? (result as () => JSX.Element)() : result
        }

        if (withApp) {
          // Pass a lazy thunk so Solid instantiates App under withApp's providers/boundaries
          return withApp(() => createComponent(App<SharedProps>, props), {
            ssr: true,
            page: targetPage,
          })
        }

        return createComponent(App<SharedProps>, props)
      }

      // Forward the per-call `resolvedNonce` to `renderToString` so Solid's internal SSR
      // scripts (e.g. `<Loading>`) carry the nonce without reading module-level `config`.
      const html = resolvedNonce ? await renderFn(renderTree, { nonce: resolvedNonce }) : await renderFn(renderTree)
      const body = buildSSRBody(id, targetPage, html)
      const hydrationScript = generateHydrationScript({ nonce: resolvedNonce })

      return { head: [hydrationScript, ...head], body }
    }
  }

  const initialPage = page || getInitialPageFromDOM<Page<SharedProps>>(id)!

  let head: string[] = []

  const ssrFactory = await Promise.all([
    resolveComponent(initialPage.component, initialPage),
    server ? Promise.resolve() : router.decryptHistory().catch(() => {}),
  ]).then(([initialComponent]) => {
    const el = server ? null : document.getElementById(id)!
    const isHydrating = !server && !!el?.hasAttribute('data-server-rendered')

    const props: InertiaAppProps<SharedProps> = {
      initialPage,
      initialComponent,
      resolveComponent,
      titleCallback: title,
      onHeadUpdate: server ? (elements: string[]) => (head = elements) : undefined,
      defaultLayout: layout,
      serverHead,
      ...(server || isHydrating ? { hydrated: false } : {}),
    }

    if (server) {
      return () => {
        if (setup) {
          const result = (setup as (options: SetupOptions<null, SharedProps>) => (() => JSX.Element) | JSX.Element)({
            el: null,
            App,
            props,
          })
          return typeof result === 'function' ? (result as () => JSX.Element)() : result
        }

        if (withApp) {
          return withApp(() => createComponent(App<SharedProps>, props), {
            ssr: true,
            page: initialPage,
          })
        }

        return createComponent(App<SharedProps>, props)
      }
    }

    if (setup) {
      ;(setup as (options: SetupOptions<HTMLElement, SharedProps>) => void)({
        el: el!,
        App,
        props,
      })
      return undefined
    }

    const createApp = (): JSX.Element => {
      if (withApp) {
        return withApp(() => createComponent(App<SharedProps>, props), {
          ssr: false,
          page: initialPage,
        })
      }

      return createComponent(App<SharedProps>, props)
    }

    if (isHydrating) {
      hydrate(createApp, el!)
    } else {
      solidRender(createApp, el!)
    }

    return undefined
  })

  if (!server && progress) {
    setupProgress(progress)
  }

  if (server && render && ssrFactory) {
    const html = resolvedNonce ? await render(ssrFactory, { nonce: resolvedNonce }) : await render(ssrFactory)
    const body = buildSSRBody(id, initialPage, html)
    const hydrationScript = generateHydrationScript({ nonce: resolvedNonce })

    return { head: [hydrationScript, ...head], body }
  }
}
