import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Page, router } from '@inertiajs/core'
import { createComponent, dynamic, hydrate } from '@solidjs/web'
import { createSignal, flush } from 'solid-js'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { App, Form, Head, usePoll, usePrefetch, useProp, useRemember, WhenMounted } from '../src'
import { __resetRouterStateForTests } from '../src/App'

function makePage(): Page {
  return {
    component: 'HydrationPage',
    props: { errors: {}, user: { name: 'Ada' } },
    url: '/hydration',
    version: '1',
    clearHistory: false,
    encryptHistory: false,
    rescuedProps: [],
    flash: {},
    rememberedState: {},
  }
}

describe('SSR-to-client hydration key (_hk) alignment', () => {
  const ssrEntry = resolve(import.meta.dirname, '../node_modules/.cache/inertia-solid-ssr-hydration-entry.mjs')
  const ssrEntryUrl = pathToFileURL(ssrEntry).href
  let container: HTMLDivElement
  let dispose: (() => void) | undefined

  beforeAll(() => {
    mkdirSync(dirname(ssrEntry), { recursive: true })
    const entrySrc = resolve(import.meta.dirname, '../src/index.ts')
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import { build } from 'esbuild'; await build({ entryPoints: [${JSON.stringify(entrySrc)}], bundle: true, format: 'esm', platform: 'node', target: 'es2022', outfile: ${JSON.stringify(ssrEntry)}, external: ['solid-js', '@solidjs/web', '@inertiajs/core', 'es-toolkit', 'laravel-precognition'] });`,
      ],
      { cwd: resolve(import.meta.dirname, '..'), encoding: 'utf8' },
    )
  })

  afterAll(() => {
    rmSync(ssrEntry, { force: true })
  })

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
  })

  afterEach(() => {
    dispose?.()
    dispose = undefined
    container.remove()
    document.head.innerHTML = ''
    __resetRouterStateForTests()
    vi.restoreAllMocks()
  })

  it('hydrates SSR HTML containing Head, Form, WhenMounted, useProp, useRemember, usePoll, and usePrefetch with zero _hk mismatches', async () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})
    vi.spyOn(router, 'poll').mockReturnValue({ start: vi.fn(), stop: vi.fn(), destroy: vi.fn() } as any)
    vi.spyOn(router, 'remember').mockImplementation(() => {})
    vi.spyOn(router, 'restore').mockReturnValue(undefined)

    const distEntry = ssrEntryUrl

    // Render identical component tree on real Node SSR (`--conditions=node`)
    const ssrScript = `
      import { createComponent, dynamic, renderToString } from '@solidjs/web';
      import { App, Head, Form, WhenMounted, useProp, useRemember, usePoll, usePrefetch } from ${JSON.stringify(distEntry)};

      const Div = dynamic(() => 'div');
      const Span = dynamic(() => 'span');
      const Meta = dynamic(() => 'meta');

      function HydrationPage() {
        const userProp = useProp('user.name');
        const [draft] = useRemember({ text: 'hello' }, 'hydration-draft');
        usePoll(10000, {}, { autoStart: false });
        usePrefetch();

        return [
          createComponent(Head, {
            title: 'Hydration Test',
            get children() {
              return createComponent(Meta, { name: 'description', content: 'SSR Hydration', 'head-key': 'desc' });
            },
          }),
          createComponent(Form, {
            action: '/submit',
            method: 'post',
            get children() {
              return createComponent(Div, { 'data-testid': 'inside-form', get children() { return draft().text; } });
            },
          }),
          createComponent(WhenMounted, {
            get fallback() {
              return createComponent(Span, { 'data-testid': 'wm-fallback', get children() { return 'SSR'; } });
            },
            get children() {
              return createComponent(Span, { 'data-testid': 'wm-client', get children() { return 'Client'; } });
            },
          }),
          createComponent(Div, {
            'data-testid': 'after-all',
            get children() {
              return userProp.value;
            },
          }),
        ];
      }

      const page = ${JSON.stringify(makePage())};
      const html = await renderToString(() =>
        createComponent(App, {
          initialPage: page,
          initialComponent: HydrationPage,
          resolveComponent: () => HydrationPage,
          hydrated: false,
        })
      );
      process.stdout.write(html);
    `

    const ssrHtml = execFileSync(process.execPath, ['--conditions=node', '--input-type=module', '-e', ssrScript], {
      encoding: 'utf8',
    })

    expect(ssrHtml).toContain('data-testid="after-all"')
    expect(ssrHtml).toContain('Ada')

    document.head.innerHTML =
      '<title data-inertia="">Hydration Test</title><meta name="description" content="SSR Hydration" data-inertia="desc">'
    container.innerHTML = ssrHtml
    const formBefore = container.querySelector('form')
    const afterAllBefore = container.querySelector('[data-testid="after-all"]')
    expect(formBefore).not.toBeNull()
    expect(afterAllBefore).not.toBeNull()

    ;(globalThis as any)._$HY = { events: [], completed: new WeakSet(), r: {} }
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const Div = dynamic(() => 'div')
    const Span = dynamic(() => 'span')
    const Meta = dynamic(() => 'meta')

    const [desc, setDesc] = createSignal('SSR Hydration')

    function HydrationPage() {
      const userProp = useProp<string>('user.name')
      const [draft] = useRemember({ text: 'hello' }, 'hydration-draft')
      usePoll(10000, {}, { autoStart: false })
      usePrefetch()

      return [
        createComponent(Head, {
          title: 'Hydration Test',
          get children() {
            return createComponent(Meta, {
              name: 'description',
              get content() {
                return desc()
              },
              'head-key': 'desc',
            } as any)
          },
        }),
        createComponent(Form, {
          action: '/submit',
          method: 'post' as const,
          get children() {
            return createComponent(Div, {
              'data-testid': 'inside-form',
              get children() {
                return draft().text
              },
            } as any)
          },
        }),
        createComponent(WhenMounted, {
          get fallback() {
            return createComponent(Span, {
              'data-testid': 'wm-fallback',
              get children() {
                return 'SSR'
              },
            } as any)
          },
          get children() {
            return createComponent(Span, {
              'data-testid': 'wm-client',
              get children() {
                return 'Client'
              },
            } as any)
          },
        }),
        createComponent(Div, {
          'data-testid': 'after-all',
          get children() {
            return userProp.value
          },
        } as any),
      ]
    }

    dispose = hydrate(
      () =>
        createComponent(App, {
          initialPage: makePage(),
          initialComponent: HydrationPage,
          resolveComponent: () => HydrationPage,
          hydrated: false,
        }),
      container,
    )

    flush()
    await Promise.resolve()
    flush()

    const allDiagnostics = [...warnSpy.mock.calls, ...errorSpy.mock.calls].map((args) => args.join(' '))
    expect(allDiagnostics.filter((m) => m.includes('Hydration') || m.includes('_hk'))).toEqual([])

    // Exact SSR DOM nodes must be claimed and reused by hydration
    expect(container.querySelector('form')).toBe(formBefore)
    expect(container.querySelector('[data-testid="after-all"]')).toBe(afterAllBefore)
    expect(container.querySelector('[data-testid="after-all"]')?.textContent).toBe('Ada')
    // WhenMounted switches to client branch after settle
    expect(container.querySelector('[data-testid="wm-client"]')?.textContent).toBe('Client')

    // SSR <meta> head tag must survive hydration and remain reactively bound
    expect(document.head.querySelector('meta[name="description"]')?.getAttribute('content')).toBe('SSR Hydration')

    setDesc('Updated Meta')
    flush()
    await new Promise((r) => setTimeout(r, 25))
    flush()
    expect(document.head.querySelector('meta[name="description"]')?.getAttribute('content')).toBe('Updated Meta')
  })

  it('hydrates a page with a layout render function without emitting _hk hydration key misses', async () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})
    const distEntry = ssrEntryUrl

    const ssrScript = `
      import { createComponent, dynamic, renderToString } from '@solidjs/web';
      import { App } from ${JSON.stringify(distEntry)};

      const Section = dynamic(() => 'section');
      const Div = dynamic(() => 'div');

      function SiteLayout(props) {
        return createComponent(Section, {
          'data-testid': 'site-layout',
          get children() { return props.children; },
        });
      }

      function LayoutHydrationPage() {
        return createComponent(Div, {
          'data-testid': 'my-page',
          get children() { return 'Hello Layout'; },
        });
      }
      LayoutHydrationPage.layout = (page) => createComponent(SiteLayout, { get children() { return page; } });

      const page = ${JSON.stringify(makePage())};
      const html = await renderToString(() =>
        createComponent(App, {
          initialPage: page,
          initialComponent: LayoutHydrationPage,
          resolveComponent: () => LayoutHydrationPage,
          hydrated: false,
        })
      );
      process.stdout.write(html);
    `

    const ssrHtml = execFileSync(process.execPath, ['--conditions=node', '--input-type=module', '-e', ssrScript], {
      encoding: 'utf8',
    })

    container.innerHTML = ssrHtml
    const layoutBefore = container.querySelector('[data-testid="site-layout"]')
    const pageBefore = container.querySelector('[data-testid="my-page"]')
    expect(layoutBefore).not.toBeNull()
    expect(pageBefore).not.toBeNull()

    ;(globalThis as any)._$HY = { events: [], completed: new WeakSet(), r: {} }
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const Section = dynamic(() => 'section')
    const Div = dynamic(() => 'div')

    function SiteLayout(props: { children?: any }) {
      return createComponent(Section, {
        'data-testid': 'site-layout',
        get children() {
          return props.children
        },
      } as any)
    }

    function LayoutHydrationPage() {
      return createComponent(Div, {
        'data-testid': 'my-page',
        get children() {
          return 'Hello Layout'
        },
      } as any)
    }
    ;(LayoutHydrationPage as any).layout = (page: any) =>
      createComponent(SiteLayout, {
        get children() {
          return page
        },
      })

    dispose = hydrate(
      () =>
        createComponent(App, {
          initialPage: makePage(),
          initialComponent: LayoutHydrationPage,
          resolveComponent: () => LayoutHydrationPage,
          hydrated: false,
        }),
      container,
    )

    flush()
    await Promise.resolve()
    flush()

    const allDiagnostics = [...warnSpy.mock.calls, ...errorSpy.mock.calls].map((args) => args.join(' '))
    expect(allDiagnostics.filter((m) => m.includes('Hydration') || m.includes('_hk'))).toEqual([])
    expect(container.querySelector('[data-testid="site-layout"]')).toBe(layoutBefore)
    expect(container.querySelector('[data-testid="my-page"]')).toBe(pageBefore)
  })

  it('hydrates an inline host-element layout render function calling page() before a trailing sibling with zero key misses', async () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})
    const distEntry = ssrEntryUrl

    const ssrScript = `
      import { createComponent, dynamic, renderToString } from '@solidjs/web';
      import { App } from ${JSON.stringify(distEntry)};

      const Section = dynamic(() => 'section');
      const Div = dynamic(() => 'div');
      const FooterEl = dynamic(() => 'footer');

      function Footer() {
        return createComponent(FooterEl, {
          'data-testid': 'layout-footer',
          get children() { return 'Footer'; },
        });
      }

      function InlineLayoutPage() {
        return createComponent(Div, {
          'data-testid': 'inline-page',
          get children() { return 'Body'; },
        });
      }
      InlineLayoutPage.layout = (page) =>
        createComponent(Section, {
          'data-testid': 'inline-shell',
          get children() {
            return [page(), createComponent(Footer, {})];
          },
        });

      const page = ${JSON.stringify(makePage())};
      const html = await renderToString(() =>
        createComponent(App, {
          initialPage: page,
          initialComponent: InlineLayoutPage,
          resolveComponent: () => InlineLayoutPage,
          hydrated: false,
        })
      );
      process.stdout.write(html);
    `

    const ssrHtml = execFileSync(process.execPath, ['--conditions=node', '--input-type=module', '-e', ssrScript], {
      encoding: 'utf8',
    })

    container.innerHTML = ssrHtml
    const shellBefore = container.querySelector('[data-testid="inline-shell"]')
    const pageBefore = container.querySelector('[data-testid="inline-page"]')
    const footerBefore = container.querySelector('[data-testid="layout-footer"]')
    expect(shellBefore).not.toBeNull()
    expect(pageBefore).not.toBeNull()
    expect(footerBefore).not.toBeNull()

    ;(globalThis as any)._$HY = { events: [], completed: new WeakSet(), r: {} }
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const Section = dynamic(() => 'section')
    const Div = dynamic(() => 'div')
    const FooterEl = dynamic(() => 'footer')

    function Footer() {
      return createComponent(FooterEl, {
        'data-testid': 'layout-footer',
        get children() {
          return 'Footer'
        },
      } as any)
    }

    function InlineLayoutPage() {
      return createComponent(Div, {
        'data-testid': 'inline-page',
        get children() {
          return 'Body'
        },
      } as any)
    }
    ;(InlineLayoutPage as any).layout = (page: () => any) =>
      createComponent(Section, {
        'data-testid': 'inline-shell',
        get children() {
          return [page(), createComponent(Footer, {})]
        },
      } as any)

    dispose = hydrate(
      () =>
        createComponent(App, {
          initialPage: makePage(),
          initialComponent: InlineLayoutPage,
          resolveComponent: () => InlineLayoutPage,
          hydrated: false,
        }),
      container,
    )

    flush()
    await Promise.resolve()
    flush()

    const allDiagnostics = [...warnSpy.mock.calls, ...errorSpy.mock.calls].map((args) => args.join(' '))
    expect(
      allDiagnostics.filter((m) => m.includes('Hydration') || m.includes('_hk') || m.includes('UNSCOPED_HOLE')),
    ).toEqual([])
    expect(container.querySelector('[data-testid="inline-shell"]')).toBe(shellBefore)
    expect(container.querySelector('[data-testid="inline-page"]')).toBe(pageBefore)
    expect(container.querySelector('[data-testid="layout-footer"]')).toBe(footerBefore)
  })

  it('hydrates WhenMounted with function-form fallback before a trailing sibling with zero _hk key shifts', async () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})
    const distEntry = ssrEntryUrl

    const ssrScript = `
      import { createComponent, dynamic, renderToString } from '@solidjs/web';
      import { App, WhenMounted } from ${JSON.stringify(distEntry)};

      const Span = dynamic(() => 'span');
      const Div = dynamic(() => 'div');

      function PageWithFnFallback() {
        return [
          createComponent(WhenMounted, {
            fallback: () => createComponent(Span, { 'data-testid': 'fn-fallback', get children() { return 'SSR'; } }),
            children: () => createComponent(Span, { 'data-testid': 'fn-client', get children() { return 'Client'; } }),
          }),
          createComponent(Div, { 'data-testid': 'trailing-sibling', get children() { return 'After'; } }),
        ];
      }

      const page = ${JSON.stringify(makePage())};
      const html = await renderToString(() =>
        createComponent(App, {
          initialPage: page,
          initialComponent: PageWithFnFallback,
          resolveComponent: () => PageWithFnFallback,
          hydrated: false,
        })
      );
      process.stdout.write(html);
    `

    const ssrHtml = execFileSync(process.execPath, ['--conditions=node', '--input-type=module', '-e', ssrScript], {
      encoding: 'utf8',
    })

    container.innerHTML = ssrHtml
    const trailingBefore = container.querySelector('[data-testid="trailing-sibling"]')
    expect(container.querySelector('[data-testid="fn-fallback"]')?.textContent).toBe('SSR')
    expect(trailingBefore).not.toBeNull()

    ;(globalThis as any)._$HY = { events: [], completed: new WeakSet(), r: {} }
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const Span = dynamic(() => 'span')
    const Div = dynamic(() => 'div')

    function PageWithFnFallback() {
      return [
        createComponent(WhenMounted, {
          fallback: () =>
            createComponent(Span, {
              'data-testid': 'fn-fallback',
              get children() {
                return 'SSR'
              },
            } as any),
          children: () =>
            createComponent(Span, {
              'data-testid': 'fn-client',
              get children() {
                return 'Client'
              },
            } as any),
        }),
        createComponent(Div, {
          'data-testid': 'trailing-sibling',
          get children() {
            return 'After'
          },
        } as any),
      ]
    }

    dispose = hydrate(
      () =>
        createComponent(App, {
          initialPage: makePage(),
          initialComponent: PageWithFnFallback,
          resolveComponent: () => PageWithFnFallback,
          hydrated: false,
        }),
      container,
    )

    flush()
    await Promise.resolve()
    flush()

    const allDiagnostics = [...warnSpy.mock.calls, ...errorSpy.mock.calls].map((args) => args.join(' '))
    expect(
      allDiagnostics.filter((m) => m.includes('Hydration') || m.includes('_hk') || m.includes('UNSCOPED_HOLE')),
    ).toEqual([])
    expect(container.querySelector('[data-testid="trailing-sibling"]')).toBe(trailingBefore)
    expect(container.querySelector('[data-testid="fn-client"]')?.textContent).toBe('Client')
  })

  it('hydrates <Show> and <For> directly inside <Form> and <Deferred> with zero _hk mismatches', async () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})
    const distEntry = ssrEntryUrl

    const ssrScript = `
      import { createComponent, dynamic, renderToString } from '@solidjs/web';
      import { For, Show } from 'solid-js';
      import { App, Deferred, Form } from ${JSON.stringify(distEntry)};

      const Span = dynamic(() => 'span');
      const Div = dynamic(() => 'div');

      function PageWithFlowChildren() {
        return [
          createComponent(Form, {
            action: '/submit',
            get children() {
              return createComponent(For, {
                each: ['A', 'B'],
                children: (item) =>
                  createComponent(Span, { 'data-testid': 'form-item-' + item, get children() { return item; } }),
              });
            },
          }),
          createComponent(Deferred, {
            data: 'ready',
            fallback: () => createComponent(Span, { 'data-testid': 'def-fb', get children() { return 'Loading'; } }),
            get children() {
              return createComponent(Show, {
                when: true,
                get children() {
                  return createComponent(Span, { 'data-testid': 'def-show', get children() { return 'Ready'; } });
                },
              });
            },
          }),
          createComponent(Div, { 'data-testid': 'flow-trailing', get children() { return 'After'; } }),
        ];
      }

      const page = ${JSON.stringify({ ...makePage(), props: { errors: {}, ready: true } })};
      const html = await renderToString(() =>
        createComponent(App, {
          initialPage: page,
          initialComponent: PageWithFlowChildren,
          resolveComponent: () => PageWithFlowChildren,
          hydrated: false,
        })
      );
      process.stdout.write(html);
    `

    const ssrHtml = execFileSync(process.execPath, ['--conditions=node', '--input-type=module', '-e', ssrScript], {
      encoding: 'utf8',
    })

    container.innerHTML = ssrHtml
    const itemABefore = container.querySelector('[data-testid="form-item-A"]')
    const itemBBefore = container.querySelector('[data-testid="form-item-B"]')
    const defShowBefore = container.querySelector('[data-testid="def-show"]')
    const trailingBefore = container.querySelector('[data-testid="flow-trailing"]')
    expect(itemABefore).not.toBeNull()
    expect(itemBBefore).not.toBeNull()
    expect(defShowBefore).not.toBeNull()
    expect(trailingBefore).not.toBeNull()

    ;(globalThis as any)._$HY = { events: [], completed: new WeakSet(), r: {} }
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const { For, Show } = await import('solid-js')
    const { Deferred, Form: DynamicForm } = await import('../src')
    const Span = dynamic(() => 'span')
    const Div = dynamic(() => 'div')

    function PageWithFlowChildren() {
      return [
        createComponent(DynamicForm, {
          action: '/submit',
          get children() {
            return createComponent(For as any, {
              each: ['A', 'B'],
              children: (item: string) =>
                createComponent(Span, {
                  'data-testid': `form-item-${item}`,
                  get children() {
                    return item
                  },
                } as any),
            })
          },
        }),
        createComponent(Deferred, {
          data: 'ready',
          fallback: () =>
            createComponent(Span, {
              'data-testid': 'def-fb',
              get children() {
                return 'Loading'
              },
            } as any),
          get children() {
            return createComponent(Show as any, {
              when: true,
              get children() {
                return createComponent(Span, {
                  'data-testid': 'def-show',
                  get children() {
                    return 'Ready'
                  },
                } as any)
              },
            })
          },
        }),
        createComponent(Div, {
          'data-testid': 'flow-trailing',
          get children() {
            return 'After'
          },
        } as any),
      ]
    }

    dispose = hydrate(
      () =>
        createComponent(App, {
          initialPage: { ...makePage(), props: { errors: {}, ready: true } },
          initialComponent: PageWithFlowChildren,
          resolveComponent: () => PageWithFlowChildren,
          hydrated: false,
        }),
      container,
    )

    flush()
    await Promise.resolve()
    flush()

    const allDiagnostics = [...warnSpy.mock.calls, ...errorSpy.mock.calls].map((args) => args.join(' '))
    expect(
      allDiagnostics.filter((m) => m.includes('Hydration') || m.includes('_hk') || m.includes('UNSCOPED_HOLE')),
    ).toEqual([])
    expect(container.querySelector('[data-testid="form-item-A"]')).toBe(itemABefore)
    expect(container.querySelector('[data-testid="form-item-B"]')).toBe(itemBBefore)
    expect(container.querySelector('[data-testid="def-show"]')).toBe(defShowBefore)
    expect(container.querySelector('[data-testid="flow-trailing"]')).toBe(trailingBefore)
  })

  it('hydrates App directly via hydrate() without passing internal hydrated={false} prop', async () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})
    const distEntry = ssrEntryUrl

    const ssrScript = `
      import { createComponent, dynamic, renderToString } from '@solidjs/web';
      import { App, WhenMounted } from ${JSON.stringify(distEntry)};

      const Span = dynamic(() => 'span');
      const Div = dynamic(() => 'div');

      function DirectHydratePage() {
        return createComponent(Div, {
          'data-testid': 'direct-root',
          get children() {
            return createComponent(WhenMounted, {
              get fallback() {
                return createComponent(Span, { 'data-testid': 'wm-ssr', get children() { return 'SSR'; } });
              },
              get children() {
                return createComponent(Span, { 'data-testid': 'wm-client', get children() { return 'Client'; } });
              },
            });
          },
        });
      }

      const page = ${JSON.stringify(makePage())};
      const html = await renderToString(() =>
        createComponent(App, {
          initialPage: page,
          initialComponent: DirectHydratePage,
          resolveComponent: () => DirectHydratePage,
        })
      );
      process.stdout.write(html);
    `

    const ssrHtml = execFileSync(process.execPath, ['--conditions=node', '--input-type=module', '-e', ssrScript], {
      encoding: 'utf8',
    })

    container.innerHTML = ssrHtml
    const rootBefore = container.querySelector('[data-testid="direct-root"]')
    expect(rootBefore).not.toBeNull()
    expect(container.querySelector('[data-testid="wm-ssr"]')?.textContent).toBe('SSR')

    ;(globalThis as any)._$HY = { events: [], completed: new WeakSet(), r: {} }
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const Span = dynamic(() => 'span')
    const Div = dynamic(() => 'div')

    function DirectHydratePage() {
      return createComponent(Div, {
        'data-testid': 'direct-root',
        get children() {
          return createComponent(WhenMounted, {
            get fallback() {
              return createComponent(Span, {
                'data-testid': 'wm-ssr',
                get children() {
                  return 'SSR'
                },
              })
            },
            get children() {
              return createComponent(Span, {
                'data-testid': 'wm-client',
                get children() {
                  return 'Client'
                },
              })
            },
          })
        },
      })
    }

    dispose = hydrate(
      () =>
        createComponent(App, {
          initialPage: makePage(),
          initialComponent: DirectHydratePage,
          resolveComponent: () => DirectHydratePage,
        }),
      container,
    )

    flush()
    await Promise.resolve()
    flush()

    const allDiagnostics = [...warnSpy.mock.calls, ...errorSpy.mock.calls].map((args) => args.join(' '))
    expect(allDiagnostics.filter((m) => m.includes('Hydration') || m.includes('_hk'))).toEqual([])
    expect(container.querySelector('[data-testid="direct-root"]')).toBe(rootBefore)
    expect(container.querySelector('[data-testid="wm-client"]')?.textContent).toBe('Client')
  })

  it('hydrates WhenMounted rendered outside App (e.g. sibling in withApp) without getting stuck on fallback', async () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})
    const distEntry = ssrEntryUrl

    const ssrScript = `
      import { createComponent, dynamic, renderToString } from '@solidjs/web';
      import { App, WhenMounted } from ${JSON.stringify(distEntry)};

      const Div = dynamic(() => 'div');
      const Span = dynamic(() => 'span');

      function InnerPage() {
        return createComponent(Div, { 'data-testid': 'inner-page', get children() { return 'Body'; } });
      }

      const page = ${JSON.stringify(makePage())};
      const html = await renderToString(() =>
        createComponent(Div, {
          'data-testid': 'shell',
          get children() {
            return [
              createComponent(App, {
                initialPage: page,
                initialComponent: InnerPage,
                resolveComponent: () => InnerPage,
              }),
              createComponent(WhenMounted, {
                get fallback() {
                  return createComponent(Span, { 'data-testid': 'outer-wm', get children() { return 'SSR-FALLBACK'; } });
                },
                get children() {
                  return createComponent(Span, { 'data-testid': 'outer-wm', get children() { return 'CLIENT-MOUNTED'; } });
                },
              }),
            ];
          },
        })
      );
      process.stdout.write(html);
    `

    const ssrHtml = execFileSync(process.execPath, ['--conditions=node', '--input-type=module', '-e', ssrScript], {
      encoding: 'utf8',
    })

    container.innerHTML = ssrHtml
    expect(container.querySelector('[data-testid="outer-wm"]')?.textContent).toBe('SSR-FALLBACK')

    ;(globalThis as any)._$HY = { events: [], completed: new WeakSet(), r: {} }
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const Div = dynamic(() => 'div')
    const Span = dynamic(() => 'span')

    function InnerPage() {
      return createComponent(Div, {
        'data-testid': 'inner-page',
        get children() {
          return 'Body'
        },
      })
    }

    dispose = hydrate(
      () =>
        createComponent(Div, {
          'data-testid': 'shell',
          get children() {
            return [
              createComponent(App, {
                initialPage: makePage(),
                initialComponent: InnerPage,
                resolveComponent: () => InnerPage,
              }),
              createComponent(WhenMounted, {
                get fallback() {
                  return createComponent(Span, {
                    'data-testid': 'outer-wm',
                    get children() {
                      return 'SSR-FALLBACK'
                    },
                  })
                },
                get children() {
                  return createComponent(Span, {
                    'data-testid': 'outer-wm',
                    get children() {
                      return 'CLIENT-MOUNTED'
                    },
                  })
                },
              }),
            ]
          },
        }),
      container,
    )

    flush()
    await Promise.resolve()
    flush()

    const allDiagnostics = [...warnSpy.mock.calls, ...errorSpy.mock.calls].map((args) => args.join(' '))
    expect(allDiagnostics.filter((m) => m.includes('Hydration') || m.includes('_hk'))).toEqual([])
    expect(container.querySelector('[data-testid="outer-wm"]')?.textContent).toBe('CLIENT-MOUNTED')
  })

  it('hydrates App with custom children using renderPage() and a persistent layout with zero _hk mismatches', async () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})
    const distEntry = ssrEntryUrl

    const ssrScript = `
      import { createComponent, dynamic, renderToString } from '@solidjs/web';
      import { App } from ${JSON.stringify(distEntry)};

      const Section = dynamic(() => 'section');
      const Div = dynamic(() => 'div');
      const Span = dynamic(() => 'span');

      function ShellLayout(props) {
        return createComponent(Section, {
          'data-testid': 'shell-layout',
          'data-title': props.title ?? '',
          get children() { return props.children; },
        });
      }

      function ChildPage() {
        return createComponent(Span, {
          'data-testid': 'render-page-body',
          get children() { return 'Hello RenderPage'; },
        });
      }
      ChildPage.layout = [ShellLayout, { title: 'SSR Shell' }];

      const page = ${JSON.stringify(makePage())};
      const html = await renderToString(() =>
        createComponent(App, {
          initialPage: page,
          initialComponent: ChildPage,
          resolveComponent: () => ChildPage,
          hydrated: false,
          children: ({ renderPage }) =>
            createComponent(Div, {
              'data-testid': 'custom-render-wrapper',
              get children() { return renderPage(); },
            }),
        })
      );
      process.stdout.write(html);
    `

    const ssrHtml = execFileSync(process.execPath, ['--conditions=node', '--input-type=module', '-e', ssrScript], {
      encoding: 'utf8',
    })

    container.innerHTML = ssrHtml
    const wrapperBefore = container.querySelector('[data-testid="custom-render-wrapper"]')
    const layoutBefore = container.querySelector('[data-testid="shell-layout"]')
    const pageBefore = container.querySelector('[data-testid="render-page-body"]')
    expect(wrapperBefore).not.toBeNull()
    expect(layoutBefore).not.toBeNull()
    expect(layoutBefore?.getAttribute('data-title')).toBe('SSR Shell')
    expect(pageBefore).not.toBeNull()

    ;(globalThis as any)._$HY = { events: [], completed: new WeakSet(), r: {} }
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const Section = dynamic(() => 'section')
    const Div = dynamic(() => 'div')
    const Span = dynamic(() => 'span')

    function ShellLayout(props: { title?: string; children?: any }) {
      return createComponent(Section, {
        'data-testid': 'shell-layout',
        'data-title': props.title ?? '',
        get children() {
          return props.children
        },
      } as any)
    }

    function ChildPage() {
      return createComponent(Span, {
        'data-testid': 'render-page-body',
        get children() {
          return 'Hello RenderPage'
        },
      } as any)
    }
    ;(ChildPage as any).layout = [ShellLayout, { title: 'SSR Shell' }]

    dispose = hydrate(
      () =>
        createComponent(App, {
          initialPage: makePage(),
          initialComponent: ChildPage,
          resolveComponent: () => ChildPage,
          hydrated: false,
          children: ({ renderPage }: any) =>
            createComponent(Div, {
              'data-testid': 'custom-render-wrapper',
              get children() {
                return renderPage()
              },
            } as any),
        }),
      container,
    )

    flush()
    await Promise.resolve()
    flush()

    const allDiagnostics = [...warnSpy.mock.calls, ...errorSpy.mock.calls].map((args) => args.join(' '))
    expect(
      allDiagnostics.filter((m) => m.includes('Hydration') || m.includes('_hk') || m.includes('UNSCOPED_HOLE')),
    ).toEqual([])
    expect(container.querySelector('[data-testid="custom-render-wrapper"]')).toBe(wrapperBefore)
    expect(container.querySelector('[data-testid="shell-layout"]')).toBe(layoutBefore)
    expect(container.querySelector('[data-testid="render-page-body"]')).toBe(pageBefore)
  })

  it('hydrates App with legacy children ({ Component, props, key }) with zero _hk mismatches', async () => {
    vi.spyOn(router, 'init').mockImplementation(() => {})
    const distEntry = ssrEntryUrl

    const ssrScript = `
      import { createComponent, dynamic, renderToString } from '@solidjs/web';
      import { App } from ${JSON.stringify(distEntry)};

      const Div = dynamic(() => 'div');
      const Span = dynamic(() => 'span');

      function LegacyPage(props) {
        return createComponent(Span, {
          'data-testid': 'legacy-child-body',
          get children() { return props.user?.name ?? ''; },
        });
      }

      const page = ${JSON.stringify(makePage())};
      const html = await renderToString(() =>
        createComponent(App, {
          initialPage: page,
          initialComponent: LegacyPage,
          resolveComponent: () => LegacyPage,
          hydrated: false,
          children: ({ Component, props, key }) =>
            createComponent(Div, {
              'data-testid': 'legacy-child-wrapper',
              'data-key': String(key),
              get children() { return createComponent(Component, props); },
            }),
        })
      );
      process.stdout.write(html);
    `

    const ssrHtml = execFileSync(process.execPath, ['--conditions=node', '--input-type=module', '-e', ssrScript], {
      encoding: 'utf8',
    })

    container.innerHTML = ssrHtml
    const wrapperBefore = container.querySelector('[data-testid="legacy-child-wrapper"]')
    const bodyBefore = container.querySelector('[data-testid="legacy-child-body"]')
    expect(wrapperBefore).not.toBeNull()
    expect(bodyBefore).not.toBeNull()
    expect(bodyBefore?.textContent).toBe('Ada')

    ;(globalThis as any)._$HY = { events: [], completed: new WeakSet(), r: {} }
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const Div = dynamic(() => 'div')
    const Span = dynamic(() => 'span')

    function LegacyPage(props: { user?: { name?: string } }) {
      return createComponent(Span, {
        'data-testid': 'legacy-child-body',
        get children() {
          return props.user?.name ?? ''
        },
      } as any)
    }

    dispose = hydrate(
      () =>
        createComponent(App, {
          initialPage: makePage(),
          initialComponent: LegacyPage,
          resolveComponent: () => LegacyPage,
          hydrated: false,
          children: ({ Component, props, key }: any) =>
            createComponent(Div, {
              'data-testid': 'legacy-child-wrapper',
              'data-key': String(key),
              get children() {
                return createComponent(Component, props)
              },
            } as any),
        }),
      container,
    )

    flush()
    await Promise.resolve()
    flush()

    const allDiagnostics = [...warnSpy.mock.calls, ...errorSpy.mock.calls].map((args) => args.join(' '))
    expect(
      allDiagnostics.filter((m) => m.includes('Hydration') || m.includes('_hk') || m.includes('UNSCOPED_HOLE')),
    ).toEqual([])
    expect(container.querySelector('[data-testid="legacy-child-wrapper"]')).toBe(wrapperBefore)
    expect(container.querySelector('[data-testid="legacy-child-body"]')).toBe(bodyBefore)
  })
})
