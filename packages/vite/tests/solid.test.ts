import { describe, expect, it } from 'vitest'
import { defaultFrameworks } from '../src/frameworks'
import { transformPageResolution } from '../src/pagesTransform'
import { wrapWithServerBootstrap } from '../src/ssrTransform'

const solidFramework = defaultFrameworks['@inertiajs/solid']

describe('SolidJS framework support in @inertiajs/vite', () => {
  it('registers @inertiajs/solid in defaultFrameworks', () => {
    expect(solidFramework).toBeDefined()
    expect(solidFramework.package).toBe('@inertiajs/solid')
    expect(solidFramework.extensions).toEqual(['.tsx', '.jsx'])
    expect(solidFramework.extractDefault).toBe(true)
  })

  it('transforms createInertiaApp page resolution for SolidJS', () => {
    const code = `import { createInertiaApp } from '@inertiajs/solid'\nexport default createInertiaApp({ pages: './Pages' })`
    const result = transformPageResolution(code, defaultFrameworks)

    expect(result).not.toBeNull()
    const transformed = result!.code.toString()
    expect(transformed).toContain('import.meta.glob')
    expect(transformed).toContain('.tsx')
    expect(transformed).toContain('.jsx')
  })

  it('transforms createInertiaApp for SolidJS SSR', () => {
    const code = `import { createInertiaApp } from '@inertiajs/solid'\ncreateInertiaApp({ resolve: (name) => name })`
    const result = wrapWithServerBootstrap(code, {}, defaultFrameworks)

    expect(result).not.toBeNull()
    const transformed = result!.toString()
    expect(transformed).toContain("import createServer from '@inertiajs/solid/server'")
    expect(transformed).toContain("import { renderToString } from '@solidjs/web'")
    expect(transformed).toContain('return render(page, renderToString)')
    expect(transformed).toContain('createServer(renderPage)')
    expect(transformed).toContain('export default renderPage')
  })

  it('transforms createInertiaApp for SolidJS SSR with custom server options', () => {
    const code = `import { createInertiaApp } from '@inertiajs/solid'\ncreateInertiaApp({ resolve: (name) => name })`
    const result = wrapWithServerBootstrap(code, { port: 13722 }, defaultFrameworks)

    expect(result).not.toBeNull()
    const transformed = result!.toString()
    expect(transformed).toContain('createServer(renderPage, {"port":13722})')
  })
})
