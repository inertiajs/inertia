import { describe, expect, it, vi } from 'vitest'
import createHeadManager, { resolveServerHead } from '../src/head'
import { Page } from '../src/types'

const page = (props: Page['props'] = {}): Page => ({
  component: 'Users/Index',
  props: {
    errors: {},
    ...props,
  },
  url: '/users',
  version: null,
  rescuedProps: [],
  flash: {},
  rememberedState: {},
})

describe('createHeadManager', () => {
  describe('server head', () => {
    it('normalizes server head elements into Inertia managed elements', () => {
      expect(resolveServerHead(page(), () => ['<meta name="description" content="Users">'])).toEqual([
        '<meta data-inertia="server-head-0" name="description" content="Users">',
      ])
    })

    it('trims surrounding whitespace and drops empty entries', () => {
      expect(resolveServerHead(page(), () => ['  <meta name="description" content="Users">  ', '   ', ''])).toEqual([
        '<meta data-inertia="server-head-0" name="description" content="Users">',
      ])
    })

    it('can resolve server head elements from a page prop', () => {
      expect(resolveServerHead(page({ head: ['<title>Users</title>'] }), true)).toEqual([
        '<title data-inertia="server-head-0">Users</title>',
      ])
    })

    it('updates server head elements using a reserved provider', () => {
      const collected: string[][] = []

      const manager = createHeadManager(
        true,
        (title) => title,
        (elements) => collected.push(elements),
        ['<meta data-inertia="description" name="description" content="Users">'],
      )

      manager.updateServerHead(['<meta data-inertia="description" name="description" content="Organizations">'])

      expect(collected[collected.length - 1]).toEqual([
        '<meta data-inertia="description" name="description" content="Organizations">',
      ])

      manager.updateServerHead()

      expect(collected[collected.length - 1]).toEqual([])
    })

    it('allows page head elements to override server head elements with the same key', () => {
      const collected: string[][] = []

      const manager = createHeadManager(
        true,
        (title) => title,
        (elements) => collected.push(elements),
        ['<meta data-inertia="description" name="description" content="Default">'],
      )

      const provider = manager.createProvider()
      provider.update(['<meta data-inertia="description" name="description" content="Page-specific">'])

      expect(collected[collected.length - 1]).toEqual([
        '<meta data-inertia="description" name="description" content="Page-specific">',
      ])
    })

    it('deduplicates single-quoted data-inertia keys', () => {
      const collected: string[][] = []

      const manager = createHeadManager(
        true,
        (title) => title,
        (elements) => collected.push(elements),
        ["<meta data-inertia='description' name='description' content='Default'>"],
      )

      const provider = manager.createProvider()
      provider.update(["<meta data-inertia='description' name='description' content='Page-specific'>"])

      expect(collected[collected.length - 1]).toEqual([
        "<meta data-inertia='description' name='description' content='Page-specific'>",
      ])
    })
  })

  describe('SSR title escaping', () => {
    it('escapes HTML in the title element to prevent XSS injection via newline bypass', () => {
      const collected: string[][] = []

      const manager = createHeadManager(
        true,
        (title) => title,
        (elements) => collected.push(elements),
      )

      const provider = manager.createProvider()
      provider.update([`<title data-inertia="">Safe Title\n</title><script>alert('xss')</script></title>`])

      const head = collected[collected.length - 1].join('')

      expect(head).not.toContain('<script>alert(')
    })
  })

  describe('titleCallback', () => {
    it('decodes HTML entities before passing the title to titleCallback', () => {
      const received: string[] = []
      const collected: string[][] = []

      const manager = createHeadManager(
        true,
        (title) => {
          received.push(title)
          return title ? `${title} - My App` : 'My App'
        },
        (elements) => collected.push(elements),
      )

      const provider = manager.createProvider()
      provider.update(['<title data-inertia="">Tom &amp; Jerry&#39;s</title>'])

      expect(received[received.length - 1]).toBe("Tom & Jerry's")
      expect(collected[collected.length - 1]).toEqual([
        '<title data-inertia="">Tom &amp; Jerry&#39;s - My App</title>',
      ])
    })

    it('decodes server-escaped entities and uppercase/hex references without double-decoding', () => {
      const received: string[] = []
      const collected: string[][] = []

      createHeadManager(
        true,
        (title) => {
          received.push(title)
          return title
        },
        (elements) => collected.push(elements),
        [
          '<title data-inertia="server-head-0">' +
            'Rock &#039;n&#039; Roll &quot;&lt;Live&gt;&quot; &#x27;26 &#X27; &apos; ' +
            '&AMP; &LT; &GT; &QUOT; &amp;copy;' +
            '</title>',
        ],
      )

      expect(received[received.length - 1]).toBe(`Rock 'n' Roll "<Live>" '26 ' ' & < > " &copy;`)
      expect(collected[collected.length - 1]).toEqual([
        '<title data-inertia="server-head-0">' +
          'Rock &#39;n&#39; Roll &quot;&lt;Live&gt;&quot; &#39;26 &#39; &#39; ' +
          '&amp; &lt; &gt; &quot; &amp;copy;' +
          '</title>',
      ])
    })

    it('escapes the return value of titleCallback for both page titles and default titles', () => {
      const collected: string[][] = []

      const manager = createHeadManager(
        true,
        (title) => (title ? `${title} · R&amp;D & <script>` : 'R&amp;D & &copy;'),
        (elements) => collected.push(elements),
      )

      expect(collected[0]).toEqual(['<title data-inertia="">R&amp;amp;D &amp; &amp;copy;</title>'])

      const provider = manager.createProvider()
      provider.update(['<title data-inertia="">Tom &amp; Jerry&#39;s</title>'])

      expect(collected[collected.length - 1]).toEqual([
        '<title data-inertia="">Tom &amp; Jerry&#39;s · R&amp;amp;D &amp; &lt;script&gt;</title>',
      ])
    })

    it('follows HTML5 numeric character reference rules for C1 and invalid code points', () => {
      const received: string[] = []

      createHeadManager(
        true,
        (title) => {
          received.push(title)
          return title
        },
        () => {},
        ['<title data-inertia="server-head-0">&#0; &#xD800; &#99999999; &#151; &#128; &#65;</title>'],
      )

      expect(received[received.length - 1]).toBe('\ufffd \ufffd \ufffd — € A')
    })

    it('produces identical decoded titles and markup on SSR and client for named entities', () => {
      const ssrReceived: string[] = []
      const ssrCollected: string[][] = []
      const clientReceived: string[] = []
      const renderedHtml: string[] = []

      const input = '<title data-inertia="server-head-0">Acme &copy; &mdash; Docs &middot; Tom &amp; Jerry&#39;s</title>'

      createHeadManager(
        true,
        (title) => {
          ssrReceived.push(title)
          return title ? `${title} · R&amp;D` : ''
        },
        (elements) => ssrCollected.push(elements),
        [input],
      )

      try {
        vi.useFakeTimers()

        class StubTitleElement {
          outerHTML: string
          constructor(html: string) {
            this.outerHTML = html
          }
          getAttribute() {
            return ''
          }
          isEqualNode() {
            return false
          }
        }

        vi.stubGlobal('Node', { ELEMENT_NODE: 1 })
        vi.stubGlobal('HTMLTitleElement', StubTitleElement)
        vi.stubGlobal('document', {
          head: {
            childNodes: [],
            querySelectorAll: () => [],
            appendChild: (el: StubTitleElement) => renderedHtml.push(el.outerHTML),
          },
          createElement: (tag: string) => {
            if (tag === 'template') {
              return {
                content: { firstChild: null as StubTitleElement | null },
                set innerHTML(html: string) {
                  this.content.firstChild = new StubTitleElement(html)
                },
              }
            }
            return {}
          },
        })

        createHeadManager(
          false,
          (title) => {
            clientReceived.push(title)
            return title ? `${title} · R&amp;D` : ''
          },
          () => {},
          [input],
        )

        vi.advanceTimersByTime(1)

        expect(ssrReceived[ssrReceived.length - 1]).toBe("Acme © — Docs · Tom & Jerry's")
        expect(clientReceived[clientReceived.length - 1]).toBe(ssrReceived[ssrReceived.length - 1])
        expect(renderedHtml).toEqual(ssrCollected[ssrCollected.length - 1])
        expect(ssrCollected[ssrCollected.length - 1]).toEqual([
          '<title data-inertia="server-head-0">Acme © — Docs · Tom &amp; Jerry&#39;s · R&amp;amp;D</title>',
        ])
      } finally {
        vi.unstubAllGlobals()
        vi.useRealTimers()
      }
    })

    it('handles HTML5 RCDATA closing tag variants safely without allowing XSS injection', () => {
      const variants = [
        `<title data-inertia="">Safe Title</TITLE><script>alert('xss')</script></title>`,
        `<title data-inertia="">Safe Title</title ><script>alert('xss')</script>`,
        `<title data-inertia="">Safe Title</title\n><script>alert('xss')</script>`,
        `<title data-inertia="">Safe Title</title/><script>alert('xss')</script>`,
        `<TITLE data-inertia="server-head-0">Safe Title</TITLE foo><script>alert('xss')</script>`,
      ]

      for (const variant of variants) {
        const collected: string[][] = []
        const manager = createHeadManager(
          true,
          (title) => title,
          (elements) => collected.push(elements),
        )

        const provider = manager.createProvider()
        provider.update([variant])

        const head = collected[collected.length - 1].join('')
        expect(head).not.toContain('<script>')
        expect(head).toMatch(/^<title [^>]+>Safe Title<\/title>$/i)
      }
    })

    it('does not prematurely close on non-matching tags like </titlebar>', () => {
      const received: string[] = []
      const collected: string[][] = []

      const manager = createHeadManager(
        true,
        (title) => {
          received.push(title)
          return title
        },
        (elements) => collected.push(elements),
      )

      const provider = manager.createProvider()
      provider.update(['<title data-inertia="">Hello </titlebar> World</title>'])

      expect(received[received.length - 1]).toBe('Hello </titlebar> World')
      expect(collected[collected.length - 1]).toEqual([
        '<title data-inertia="">Hello &lt;/titlebar&gt; World</title>',
      ])
    })

    it('escapes RCDATA breakout payloads returned by titleCallback', () => {
      const payloads = [
        '</title><img src=x onerror=alert(1)>',
        '</title ><script>alert(1)</script>',
        '</title/><script>alert(1)</script>',
      ]

      for (const payload of payloads) {
        const collected: string[][] = []
        const manager = createHeadManager(
          true,
          () => payload,
          (elements) => collected.push(elements),
        )

        const provider = manager.createProvider()
        provider.update(['<title data-inertia="">Page</title>'])

        const head = collected[collected.length - 1].join('')
        expect(head).not.toContain('<script>')
        expect(head).not.toContain('<img ')
        expect(head).toMatch(/^<title data-inertia="">&lt;\/title[^<]*<\/title>$/)
      }
    })

    it('handles prototype entity names, overflow numeric entities, empty, bare, multiline, and unclosed titles safely', () => {
      const received: string[] = []
      const collected: string[][] = []

      const manager = createHeadManager(
        true,
        (title) => {
          received.push(title)
          return title
        },
        (elements) => collected.push(elements),
      )

      const provider = manager.createProvider()

      provider.update(['<title>&constructor; &toString; &__proto__; &#999999999999999; &amp;lt; &#38;amp;</title>'])
      expect(received[received.length - 1]).toBe('&constructor; &toString; &__proto__; \ufffd &lt; &amp;')
      expect(collected[collected.length - 1]).toEqual([
        '<title>&amp;constructor; &amp;toString; &amp;__proto__; \ufffd &amp;lt; &amp;amp;</title>',
      ])

      provider.update(['<title></title>'])
      expect(received[received.length - 1]).toBe('')
      expect(collected[collected.length - 1]).toEqual(['<title></title>'])

      provider.update(['<title data-inertia="x">Line 1\nLine 2 &amp; 3</title>'])
      expect(received[received.length - 1]).toBe('Line 1\nLine 2 & 3')
      expect(collected[collected.length - 1]).toEqual(['<title data-inertia="x">Line 1\nLine 2 &amp; 3</title>'])

      const unclosed = '<title>' + '</title '.repeat(20_000)
      provider.update([unclosed])
      expect(collected[collected.length - 1]).toEqual([unclosed])
    })
  })
})
