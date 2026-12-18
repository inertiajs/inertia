import type { Page } from '@inertiajs/core'
import { type JSX, renderToString } from '@solidjs/web'
import { Show, createContext, merge } from 'solid-js'
import { describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import Head from '../src/Head'
import useForm from '../src/useForm'

function makePage(overrides: Partial<Page> = {}): Page {
  return {
    component: 'TestPage',
    props: { errors: {} },
    url: '/test',
    version: null,
    clearHistory: false,
    encryptHistory: false,
    ...overrides,
  } as Page
}

describe('Solid 2.0 JSX-compiled SSR layouts (_P$ props hoisting)', () => {
  it('renders PascalCase arrow LayoutFunction wrapping a JSX component without throwing on SSR', () => {
    function Shell(props: { children?: JSX.Element }) {
      return <section data-testid="ssr-shell">{props.children}</section>
    }

    const WithShell = (page: () => JSX.Element) => <Shell>{page()}</Shell>
    const PageComp: any = () => <span data-testid="ssr-page">SSR Body</span>
    PageComp.layout = WithShell

    const html = renderToString(() => (
      <App initialPage={makePage()} initialComponent={PageComp} resolveComponent={() => PageComp} />
    ))

    expect(html).toContain('data-testid="ssr-shell"')
    expect(html).toContain('SSR Body')
  })

  it('classifies anonymous arrow LayoutComponent wrapping a JSX component identically to named LayoutComponent on SSR', () => {
    function Shell(props: { children?: JSX.Element; title?: string }) {
      return (
        <section data-testid="ssr-wrap" data-title={props.title ?? ''}>
          {props.children}
        </section>
      )
    }

    const anonLayout = (props: { children?: JSX.Element; title?: string }) => (
      <Shell title={props.title}>{props.children}</Shell>
    )
    function NamedLayout(props: { children?: JSX.Element; title?: string }) {
      return <Shell title={props.title}>{props.children}</Shell>
    }

    const AnonPage: any = () => <span data-testid="ssr-body">Hello</span>
    AnonPage.layout = anonLayout

    const NamedPage: any = () => <span data-testid="ssr-body">Hello</span>
    NamedPage.layout = NamedLayout

    const page = makePage({ props: { errors: {}, title: 'Same' } })
    const anonHtml = renderToString(() => (
      <App initialPage={page} initialComponent={AnonPage} resolveComponent={() => AnonPage} />
    ))
    const namedHtml = renderToString(() => (
      <App initialPage={page} initialComponent={NamedPage} resolveComponent={() => NamedPage} />
    ))

    expect(anonHtml).toContain('data-title="Same"')
    expect(anonHtml).toContain('Hello')
    // Identical SSR HTML (including `_hk` hydration keys) confirms both take the same `<Show>` branch.
    expect(anonHtml).toBe(namedHtml)
  })

  it('does not duplicate <Head> tags during SSR probing when shell renders <Head> before children', () => {
    function ShellWithHead(props: { children?: JSX.Element }) {
      return (
        <div>
          <Head title="Shell Title">
            <meta name="theme-color" content="#111" />
          </Head>
          {props.children}
        </div>
      )
    }

    const anonWithHead = (props: { children?: JSX.Element }) => <ShellWithHead>{props.children}</ShellWithHead>
    const PageComp: any = () => <span>Body</span>
    PageComp.layout = anonWithHead

    let headTags: string[] = []
    renderToString(() => (
      <App
        initialPage={makePage()}
        initialComponent={PageComp}
        resolveComponent={() => PageComp}
        onHeadUpdate={(elements) => {
          headTags = elements
        }}
      />
    ))

    const themeMetaTags = headTags.filter((tag) => tag.includes('name="theme-color"'))
    expect(themeMetaTags).toHaveLength(1)
    expect(headTags.filter((tag) => tag.startsWith('<title'))).toHaveLength(1)
  })

  it('matches SSR _hk keys when wrapped shell reads nested props or gates children with <Show>', () => {
    function ShellWithUser(props: { children?: JSX.Element; user: { name: string }; ready?: boolean }) {
      return (
        <div data-user={props.user.name}>
          <Show when={props.ready}>{props.children}</Show>
        </div>
      )
    }

    const anonWithUser = (props: { children?: JSX.Element; user: { name: string }; ready?: boolean }) => (
      <ShellWithUser user={props.user} ready={props.ready}>
        {props.children}
      </ShellWithUser>
    )
    function NamedWithUser(props: { children?: JSX.Element; user: { name: string }; ready?: boolean }) {
      return (
        <ShellWithUser user={props.user} ready={props.ready}>
          {props.children}
        </ShellWithUser>
      )
    }

    const AnonPage: any = () => <span>Body</span>
    AnonPage.layout = anonWithUser

    const NamedPage: any = () => <span>Body</span>
    NamedPage.layout = NamedWithUser

    const page = makePage({ props: { errors: {}, user: { name: 'Alice' }, ready: true } })
    const anonHtml = renderToString(() => (
      <App initialPage={page} initialComponent={AnonPage} resolveComponent={() => AnonPage} />
    ))
    const namedHtml = renderToString(() => (
      <App initialPage={page} initialComponent={NamedPage} resolveComponent={() => NamedPage} />
    ))

    expect(anonHtml).toContain('data-user="Alice"')
    expect(anonHtml).toContain('Body')
    expect(anonHtml).toBe(namedHtml)
  })

  it('does not hang on SSR when wrapped shell renders non-children props as JSX child text before children', () => {
    function ShellWithTitleChild(props: { children?: JSX.Element; title?: string }) {
      return (
        <section>
          <h1>{props.title}</h1>
          {props.children}
        </section>
      )
    }

    const anonTitle = (props: { children?: JSX.Element; title?: string }) => (
      <ShellWithTitleChild title={props.title}>{props.children}</ShellWithTitleChild>
    )
    function NamedTitle(props: { children?: JSX.Element; title?: string }) {
      return <ShellWithTitleChild title={props.title}>{props.children}</ShellWithTitleChild>
    }

    const AnonPage: any = () => <span>Body</span>
    AnonPage.layout = anonTitle
    const NamedPage: any = () => <span>Body</span>
    NamedPage.layout = NamedTitle

    const page = makePage({ props: { errors: {}, title: 'Heading' } })
    const anonHtml = renderToString(() => (
      <App initialPage={page} initialComponent={AnonPage} resolveComponent={() => AnonPage} />
    ))
    const namedHtml = renderToString(() => (
      <App initialPage={page} initialComponent={NamedPage} resolveComponent={() => NamedPage} />
    ))

    expect(anonHtml).toContain('Heading')
    expect(anonHtml).toContain('Body')
    expect(anonHtml).toBe(namedHtml)
  })

  it('classifies lazy root wrappers (Context provider / Show) accurately on SSR for both LayoutFunction and LayoutComponent', () => {
    const MyCtx = createContext(0)

    const WithCtxFn = (page: () => JSX.Element) => <MyCtx value={1}>{page()}</MyCtx>
    const FnPage: any = () => <span>FnBody</span>
    FnPage.layout = WithCtxFn

    const fnHtml = renderToString(() => (
      <App initialPage={makePage()} initialComponent={FnPage} resolveComponent={() => FnPage} />
    ))
    expect(fnHtml).toContain('FnBody')

    function ShowShell(props: { children?: JSX.Element; ready?: boolean }) {
      return <Show when={props.ready}>{props.children}</Show>
    }

    const anonCtx = (props: { children?: JSX.Element }) => <MyCtx value={1}>{props.children}</MyCtx>
    function NamedCtx(props: { children?: JSX.Element }) {
      return <MyCtx value={1}>{props.children}</MyCtx>
    }
    const AnonCtxPage: any = () => <span>CtxBody</span>
    AnonCtxPage.layout = anonCtx
    const NamedCtxPage: any = () => <span>CtxBody</span>
    NamedCtxPage.layout = NamedCtx

    expect(
      renderToString(() => (
        <App initialPage={makePage()} initialComponent={AnonCtxPage} resolveComponent={() => AnonCtxPage} />
      )),
    ).toBe(
      renderToString(() => (
        <App initialPage={makePage()} initialComponent={NamedCtxPage} resolveComponent={() => NamedCtxPage} />
      )),
    )

    const anonShow = (props: { children?: JSX.Element; ready?: boolean }) => (
      <ShowShell ready={props.ready}>{props.children}</ShowShell>
    )
    function NamedShow(props: { children?: JSX.Element; ready?: boolean }) {
      return <ShowShell ready={props.ready}>{props.children}</ShowShell>
    }
    const AnonShowPage: any = () => <span>ShowBody</span>
    AnonShowPage.layout = anonShow
    const NamedShowPage: any = () => <span>ShowBody</span>
    NamedShowPage.layout = NamedShow

    const readyPage = makePage({ props: { errors: {}, ready: true } })
    expect(
      renderToString(() => (
        <App initialPage={readyPage} initialComponent={AnonShowPage} resolveComponent={() => AnonShowPage} />
      )),
    ).toBe(
      renderToString(() => (
        <App initialPage={readyPage} initialComponent={NamedShowPage} resolveComponent={() => NamedShowPage} />
      )),
    )
  })

  it('renders 2-arg (h, page) persistent LayoutRenderFunction and prop-spread layouts cleanly on SSR', () => {
    function MergeShell(props: { children?: JSX.Element; label?: string }) {
      const merged = merge({ label: 'default' }, props)
      return <div data-label={merged.label}>{merged.children}</div>
    }

    const anonSpread = (props: { children?: JSX.Element; label?: string }) => <MergeShell {...props} />

    const ArrayPage: any = () => <span>SpreadBody</span>
    ArrayPage.layout = [anonSpread]

    const RenderFnPage: any = () => <span>SpreadBody</span>
    RenderFnPage.layout = (h: any, page: any) => h(anonSpread, [page])

    const page = makePage({ props: { errors: {}, label: 'custom' } })
    const arrayHtml = renderToString(() => (
      <App initialPage={page} initialComponent={ArrayPage} resolveComponent={() => ArrayPage} />
    ))
    const renderFnHtml = renderToString(() => (
      <App initialPage={page} initialComponent={RenderFnPage} resolveComponent={() => RenderFnPage} />
    ))

    expect(arrayHtml).toContain('data-label="custom"')
    expect(arrayHtml).toContain('SpreadBody')
    expect(renderFnHtml).toBe(arrayHtml)
  })

  it('renders anonymous arrow layouts calling methods on non-children props on SSR without client/SSR divergence', () => {
    function ListShell(props: { children?: JSX.Element; items: string[] }) {
      return <section data-items={props.items.map((x) => x.toUpperCase()).join(',')}>{props.children}</section>
    }

    const anonListLayout = (props: { children?: JSX.Element; items: string[] }) => (
      <ListShell items={props.items}>{props.children}</ListShell>
    )
    const PageComp: any = () => <span>ListBody</span>
    PageComp.layout = anonListLayout

    const html = renderToString(() => (
      <App
        initialPage={makePage({ props: { errors: {}, items: ['a', 'b'] } })}
        initialComponent={PageComp}
        resolveComponent={() => PageComp}
      />
    ))

    expect(html).toContain('data-items="A,B"')
    expect(html).toContain('ListBody')
  })

  it('renders useForm with rememberKey and dontRemember cleanly on SSR without throwing or emitting SERVER_WRITE', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const FormPage: any = () => {
      const form = useForm('ssr-form', { name: 'Ada', secret: 'hidden' }).dontRemember('secret')
      return <input name="name" value={form.data.name} />
    }

    const html = renderToString(() => (
      <App
        initialPage={makePage({ props: { errors: {} } })}
        initialComponent={FormPage}
        resolveComponent={() => FormPage}
      />
    ))

    expect(html).toContain('value="Ada"')
    const diagnostics = [...warnSpy.mock.calls, ...errorSpy.mock.calls].map((args) => args.join(' '))
    expect(diagnostics.filter((m) => m.includes('SERVER_WRITE'))).toEqual([])
    warnSpy.mockRestore()
    errorSpy.mockRestore()
  })
})
