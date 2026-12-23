import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, posix, resolve } from 'node:path'
import { Readable } from 'node:stream'
import { normalizePath } from 'vite'
import { describe, expect, it, vi } from 'vitest'
import inertia from '../src'

describe('plugin', () => {
  it('has correct name', () => {
    expect(inertia().name).toBe('@inertiajs/vite')
  })
})

describe('pages property transform', () => {
  describe('string path', () => {
    it('transforms for Vue', () => {
      const result = transform(`
        import { createInertiaApp } from '@inertiajs/vue3'
        export default createInertiaApp({ pages: './Pages' })
      `)

      expect(result).toContain('resolve: async (name, page)')
      expect(result).toContain("import.meta.glob('./Pages/**/*.vue', { eager: false })")
      expect(result).toContain('./Pages/${name}.vue')
    })

    it('transforms for React with tsx/jsx fallback', () => {
      const result = transform(`
        import { createInertiaApp } from '@inertiajs/react'
        export default createInertiaApp({ pages: './Pages' })
      `)

      expect(result).toContain("import.meta.glob('./Pages/**/*{.tsx,.jsx}', { eager: false })")
      expect(result).toContain('${name}.tsx')
      expect(result).toContain('${name}.jsx')
    })

    it('transforms for Svelte', () => {
      const result = transform(`
        import { createInertiaApp } from '@inertiajs/svelte'
        export default createInertiaApp({ pages: './Pages' })
      `)

      expect(result).toContain("import.meta.glob('./Pages/**/*.svelte', { eager: false })")
      expect(result).toContain('${name}.svelte')
    })

    it('strips trailing slash', () => {
      const result = transform(`
        import { createInertiaApp } from '@inertiajs/vue3'
        export default createInertiaApp({ pages: './Pages/' })
      `)

      expect(result).toContain('./Pages/${name}.vue')
      expect(result).not.toContain('./Pages//')
    })
  })

  describe('object config', () => {
    it('transforms with path', () => {
      const result = transform(`
        import { createInertiaApp } from '@inertiajs/vue3'
        export default createInertiaApp({ pages: { path: './Custom' } })
      `)

      expect(result).toContain("import.meta.glob('./Custom/**/*.vue', { eager: false })")
      expect(result).toContain('./Custom/${name}.vue')
    })

    it('transforms with custom extension', () => {
      const result = transform(`
        import { createInertiaApp } from '@inertiajs/react'
        export default createInertiaApp({ pages: { path: './Pages', extension: '.jsx' } })
      `)

      expect(result).toContain("import.meta.glob('./Pages/**/*.jsx', { eager: false })")
      expect(result).toContain('./Pages/${name}.jsx')
      expect(result).not.toContain('.tsx')
    })

    it('transforms with transform function', () => {
      const result = transform(`
        import { createInertiaApp } from '@inertiajs/vue3'
        export default createInertiaApp({
          pages: {
            path: './Pages',
            transform: (name) => name.replace('/', '-')
          }
        })
      `)

      expect(result).toContain('const resolvedName = ')
      expect(result).toContain('resolvedName')
    })
  })

  describe('default resolver injection', () => {
    it('injects default resolver for empty call', () => {
      const result = transform(`
        import { createInertiaApp } from '@inertiajs/vue3'
        export default createInertiaApp()
      `)

      expect(result).toContain('resolve: async (name, page)')
      expect(result).toContain('./pages/')
      expect(result).toContain('./Pages/')
    })

    it('injects default resolver for empty object', () => {
      const result = transform(`
        import { createInertiaApp } from '@inertiajs/vue3'
        export default createInertiaApp({})
      `)

      expect(result).toContain('resolve: async (name, page)')
    })

    it('injects default resolver with other options', () => {
      const result = transform(`
        import { createInertiaApp } from '@inertiajs/vue3'
        export default createInertiaApp({ title: t => t })
      `)

      expect(result).toContain('resolve: async (name, page)')
      expect(result).toContain('title: t => t')
    })
  })

  describe('edge cases', () => {
    it('preserves other options', () => {
      const result = transform(`
        import { createInertiaApp } from '@inertiajs/vue3'
        export default createInertiaApp({
          pages: './Pages',
          setup({ app }) { app.use(router) },
          progress: { color: 'red' },
        })
      `)

      expect(result).toContain('setup({ app })')
      expect(result).toContain("progress: { color: 'red' }")
    })

    it('does not transform non-JS files', () => {
      const plugin = inertia()
      const result = plugin.transform.handler("pages: './Pages'", 'app.vue')

      expect(result).toBeNull()
    })

    it('does not transform without Inertia import', () => {
      const result = transform(`const config = { pages: './Pages' }`)

      expect(result).toBeNull()
    })

    it('does not transform unknown framework', () => {
      const result = transform(`
        import { createInertiaApp } from 'some-other-package'
        export default createInertiaApp({ pages: './Pages' })
      `)

      expect(result).toBeNull()
    })

    it('does not transform when resolve already specified', () => {
      const result = transform(`
        import { createInertiaApp } from '@inertiajs/vue3'
        export default createInertiaApp({
          resolve: (name) => import(\`./Pages/\${name}.vue\`)
        })
      `)

      expect(result).toBeNull()
    })
  })
})

function transform(code: string): string | null {
  const plugin = inertia()
  const result = plugin.transform.handler(code, 'app.ts') as { code: string } | null
  return result?.code ?? null
}

describe('page warmup', () => {
  const tmpDir = resolve(__dirname, '.tmp-warmup-test')
  const pagesDir = join(tmpDir, 'Pages')

  function setup() {
    mkdirSync(join(pagesDir, 'Auth'), { recursive: true })
    writeFileSync(join(pagesDir, 'Home.vue'), '<template>Home</template>')
    writeFileSync(join(pagesDir, 'About.vue'), '<template>About</template>')
    writeFileSync(join(pagesDir, 'Auth', 'Login.vue'), '<template>Login</template>')
  }

  function cleanup() {
    rmSync(tmpDir, { recursive: true, force: true })
  }

  it('calls warmupRequest with root-relative urls for page files inside the root', async () => {
    setup()

    try {
      const warmupRequest = vi.fn()
      const plugin = inertia({ ssr: false })

      plugin.configureServer!({ warmupRequest, config: { root: tmpDir } } as any)

      const appFile = join(tmpDir, 'app.ts')
      const code = `import { createInertiaApp } from '@inertiajs/vue3'
export default createInertiaApp()`

      plugin.transform.handler(code, appFile)

      await vi.waitFor(() => {
        expect(warmupRequest).toHaveBeenCalledTimes(3)
      })

      const warmedUrls = warmupRequest.mock.calls.map((call: any) => call[0]).sort()

      expect(warmedUrls).toEqual(['/Pages/About.vue', '/Pages/Auth/Login.vue', '/Pages/Home.vue'])
    } finally {
      cleanup()
    }
  })

  it('calls warmupRequest with /@fs/ urls for page files outside the root', async () => {
    setup()

    try {
      const warmupRequest = vi.fn()
      const plugin = inertia({ ssr: false })

      plugin.configureServer!({ warmupRequest, config: { root: join(tmpDir, 'frontend') } } as any)

      const appFile = join(tmpDir, 'app.ts')
      const code = `import { createInertiaApp } from '@inertiajs/vue3'
export default createInertiaApp()`

      plugin.transform.handler(code, appFile)

      await vi.waitFor(() => {
        expect(warmupRequest).toHaveBeenCalledTimes(3)
      })

      const warmedFiles = warmupRequest.mock.calls.map((call: any) => call[0]).sort()

      expect(warmedFiles).toEqual([
        posix.join('/@fs/', normalizePath(join(pagesDir, 'About.vue'))),
        posix.join('/@fs/', normalizePath(join(pagesDir, 'Auth', 'Login.vue'))),
        posix.join('/@fs/', normalizePath(join(pagesDir, 'Home.vue'))),
      ])
    } finally {
      cleanup()
    }
  })

  it('does not call warmupRequest when server is not available', () => {
    const plugin = inertia({ ssr: false })

    const code = `import { createInertiaApp } from '@inertiajs/vue3'
export default createInertiaApp({ pages: './Pages' })`

    const result = plugin.transform.handler(code, 'app.ts')

    expect(result).not.toBeNull()
  })

  it('handles glob errors gracefully', async () => {
    const warmupRequest = vi.fn()
    const plugin = inertia({ ssr: false })

    plugin.configureServer!({ warmupRequest } as any)

    const code = `import { createInertiaApp } from '@inertiajs/vue3'
export default createInertiaApp({ pages: './NonExistentDir' })`

    plugin.transform.handler(code, '/some/fake/path/app.ts')

    await new Promise((resolve) => setTimeout(resolve, 50))

    expect(warmupRequest).not.toHaveBeenCalled()
  })

  function setupSSRWarmup({
    imports = {},
    transformRequest = async () => {},
    render = vi.fn(),
  }: {
    imports?: Record<string, string[]>
    transformRequest?: (url: string) => Promise<void>
    render?: () => Promise<{ head: string[]; body: string }>
  } = {}) {
    const appFile = join(tmpDir, 'app.ts')
    const appCode = `import { createInertiaApp } from '@inertiajs/vue3'\nexport default createInertiaApp()\n`
    writeFileSync(appFile, appCode)

    let onListening: (() => void) | undefined
    let middleware: ((req: any, res: any, next: () => void) => Promise<void>) | undefined
    let transformed = false

    const ssrLoadModule = vi.fn(async (id: string) => {
      if (id === appFile && !transformed) {
        transformed = true
        plugin.transform.handler(appCode, appFile, { ssr: true })
      }
      return { default: render }
    })

    const ssrTransformRequest = vi.fn(transformRequest)
    const getModuleByUrl = vi.fn(async (url: string) => ({
      importedModules: new Set((imports[url] ?? []).map((importedUrl) => ({ url: importedUrl }))),
    }))

    const plugin = inertia({ ssr: appFile })
    plugin.configResolved!({ root: tmpDir, logger: { info: vi.fn(), warn: vi.fn() } } as any)
    plugin.configureServer!({
      warmupRequest: vi.fn(),
      ssrLoadModule,
      ssrFixStacktrace: vi.fn(),
      environments: {
        ssr: { transformRequest: ssrTransformRequest, moduleGraph: { getModuleById: vi.fn(), getModuleByUrl } },
      },
      resolvedUrls: { local: ['http://localhost:5173/'], network: [] },
      middlewares: {
        use: vi.fn((_path: string, handler: typeof middleware) => {
          middleware = handler
        }),
      },
      config: { logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }, base: '/', root: tmpDir, server: {} },
      httpServer: {
        on: vi.fn(),
        once: vi.fn((event: string, cb: () => void) => {
          if (event === 'listening') {
            onListening = cb
          }
        }),
      },
    } as any)

    return {
      appFile,
      ssrLoadModule,
      transformRequest: ssrTransformRequest,
      start: () => onListening!(),
      getMiddleware: () => middleware!,
    }
  }

  it('compiles page files and their imports for SSR without running them', async () => {
    setup()

    try {
      const { appFile, ssrLoadModule, transformRequest, start } = setupSSRWarmup({
        imports: {
          '/Pages/Home.vue': ['/Layouts/Default.vue'],
          '/Pages/About.vue': ['/Layouts/Default.vue'],
          '/Layouts/Default.vue': ['/Components/Nav.vue'],
        },
        transformRequest: async (url) => {
          if (url === '/Layouts/Default.vue') {
            throw new Error('Failed to compile')
          }
        },
      })

      start()

      await vi.waitFor(() => {
        expect(transformRequest).toHaveBeenCalledTimes(4)
      })

      const transformedUrls = transformRequest.mock.calls.map((call: any) => call[0]).sort()

      expect(transformedUrls).toEqual([
        '/Layouts/Default.vue',
        '/Pages/About.vue',
        '/Pages/Auth/Login.vue',
        '/Pages/Home.vue',
      ])
      expect(ssrLoadModule).toHaveBeenCalledExactlyOnceWith(appFile)
    } finally {
      cleanup()
    }
  })

  it('pauses SSR page warmup while an SSR request is in flight', async () => {
    setup()

    try {
      let resolveFirstPage!: () => void
      const firstPageTransformed = new Promise<void>((resolve) => {
        resolveFirstPage = resolve
      })
      let resolveRender!: (value: { head: string[]; body: string }) => void
      const renderPending = new Promise<{ head: string[]; body: string }>((resolve) => {
        resolveRender = resolve
      })
      const render = vi.fn(() => renderPending)

      let pageWarmups = 0
      const { start, getMiddleware } = setupSSRWarmup({
        render,
        transformRequest: async () => {
          pageWarmups++

          if (pageWarmups === 1) {
            await firstPageTransformed
          }
        },
      })

      start()

      await vi.waitFor(() => {
        expect(pageWarmups).toBe(1)
      })

      const req = Object.assign(
        Readable.from([Buffer.from(JSON.stringify({ component: 'Home', props: {} }))], { objectMode: false }),
        { method: 'POST' },
      )
      const res = { setHeader: vi.fn(), statusCode: 200, end: vi.fn() }
      const requestDone = getMiddleware()(req, res, vi.fn())

      await vi.waitFor(() => {
        expect(render).toHaveBeenCalledTimes(1)
      })

      resolveFirstPage()
      await new Promise((resolve) => setTimeout(resolve, 20))

      expect(pageWarmups).toBe(1)

      resolveRender({ head: [], body: '<div>Home</div>' })
      await requestDone

      await vi.waitFor(() => {
        expect(pageWarmups).toBe(3)
      })
    } finally {
      cleanup()
    }
  })
})
