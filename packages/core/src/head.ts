import { escape } from 'es-toolkit/compat'
import debounce from './debounce'
import type { HeadManager, HeadManagerOnUpdateCallback, Page, ServerHeadOption } from './types'

const serverHeadProviderId = 'server'

const htmlEntities: Record<string, string> = {
  amp: '&',
  AMP: '&',
  lt: '<',
  LT: '<',
  gt: '>',
  GT: '>',
  quot: '"',
  QUOT: '"',
  apos: "'",
  nbsp: '\u00a0',
  copy: '©',
  COPY: '©',
  reg: '®',
  REG: '®',
  trade: '™',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  middot: '·',
  bull: '•',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  euro: '€',
  pound: '£',
  yen: '¥',
  cent: '¢',
  times: '×',
  divide: '÷',
  plusmn: '±',
  deg: '°',
  sect: '§',
  para: '¶',
  larr: '←',
  rarr: '→',
  uarr: '↑',
  darr: '↓',
  harr: '↔',
}

const html5C1Replacements: Record<number, number> = {
  0x80: 0x20ac,
  0x82: 0x201a,
  0x83: 0x0192,
  0x84: 0x201e,
  0x85: 0x2026,
  0x86: 0x2020,
  0x87: 0x2021,
  0x88: 0x02c6,
  0x89: 0x2030,
  0x8a: 0x0160,
  0x8b: 0x2039,
  0x8c: 0x0152,
  0x8e: 0x017d,
  0x91: 0x2018,
  0x92: 0x2019,
  0x93: 0x201c,
  0x94: 0x201d,
  0x95: 0x2022,
  0x96: 0x2013,
  0x97: 0x2014,
  0x98: 0x02dc,
  0x99: 0x2122,
  0x9a: 0x0161,
  0x9b: 0x203a,
  0x9c: 0x0153,
  0x9e: 0x017e,
  0x9f: 0x0178,
}

function decodeNumericCodePoint(codePoint: number): string {
  if (
    Number.isNaN(codePoint) ||
    codePoint === 0 ||
    codePoint > 0x10ffff ||
    (codePoint >= 0xd800 && codePoint <= 0xdfff)
  ) {
    return '\ufffd'
  }

  return String.fromCodePoint(html5C1Replacements[codePoint] ?? codePoint)
}

function decodeTitleText(value: string): string {
  if (!value.includes('&')) {
    return value
  }

  return value.replace(
    /&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([a-zA-Z]+));/g,
    (match, dec: string | undefined, hex: string | undefined, named: string | undefined) => {
      if (dec !== undefined) {
        return decodeNumericCodePoint(Number.parseInt(dec, 10))
      }

      if (hex !== undefined) {
        return decodeNumericCodePoint(Number.parseInt(hex, 16))
      }

      return named !== undefined && Object.prototype.hasOwnProperty.call(htmlEntities, named)
        ? htmlEntities[named]
        : match
    },
  )
}

function ensureElementHasInertiaAttribute(element: string, index: number): string {
  if (element.match(/\sdata-inertia(=|\s|>)/)) {
    return element
  }

  // Use positional keys by default; callers can provide `data-inertia` for stable identity.
  return element.replace(/^<([a-zA-Z][^\s/>]*)/, `<$1 data-inertia="server-head-${index}"`)
}

export function resolveServerHead(page: Page, serverHead?: ServerHeadOption): string[] {
  if (!serverHead) {
    return []
  }

  const elements =
    typeof serverHead === 'function' ? serverHead(page) : page.props[serverHead === true ? 'head' : serverHead]

  if (!Array.isArray(elements)) {
    return []
  }

  return elements
    .map((element) => (typeof element === 'string' ? element.trim() : element))
    .filter((element): element is string => typeof element === 'string' && element.length > 0)
    .map(ensureElementHasInertiaAttribute)
}

const Renderer = {
  buildDOMElement(tag: string): ChildNode {
    const template = document.createElement('template')
    template.innerHTML = tag
    const node = template.content.firstChild as Element

    if (!tag.startsWith('<script ')) {
      return node
    }

    const script = document.createElement('script')
    script.innerHTML = node.innerHTML
    node.getAttributeNames().forEach((name) => {
      script.setAttribute(name, node.getAttribute(name) || '')
    })

    return script
  },

  isInertiaManagedElement(element: Element): boolean {
    return element.nodeType === Node.ELEMENT_NODE && element.getAttribute('data-inertia') !== null
  },

  findMatchingElementIndex(element: Element, elements: Array<Element>): number {
    const key = element.getAttribute('data-inertia')
    if (key !== null) {
      return elements.findIndex((element) => element.getAttribute('data-inertia') === key)
    }

    return -1
  },

  update: debounce(function (elements: Array<string>) {
    const sourceElements = elements.map((element) => this.buildDOMElement(element))
    const targetElements = Array.from(document.head.childNodes).filter((element) =>
      this.isInertiaManagedElement(element as Element),
    )

    if (sourceElements.some((element) => element instanceof HTMLTitleElement)) {
      document.head.querySelectorAll('title:not([data-inertia])').forEach((title) => title.remove())
    }

    targetElements.forEach((targetElement) => {
      const index = this.findMatchingElementIndex(targetElement as Element, sourceElements)
      if (index === -1) {
        targetElement.remove()
        return
      }

      const sourceElement = sourceElements.splice(index, 1)[0]
      if (sourceElement && !targetElement.isEqualNode(sourceElement)) {
        targetElement.replaceWith(sourceElement)
      }
    })

    sourceElements.forEach((element) => {
      document.head.appendChild(element)
    })
  }, 1),
}

export default function createHeadManager(
  isServer: boolean,
  titleCallback: (title: string) => string,
  onUpdate: HeadManagerOnUpdateCallback,
  initialServerHead: Array<string> = [],
): HeadManager {
  const states: Record<string, Array<string>> = initialServerHead.length
    ? { [serverHeadProviderId]: initialServerHead }
    : {}
  let lastProviderId = 0

  function connect(): string {
    const id = (lastProviderId += 1)
    states[id] = []
    return id.toString()
  }

  function disconnect(id: string): void {
    if (id === null || Object.keys(states).indexOf(id) === -1) {
      return
    }

    delete states[id]
    commit()
  }

  function reconnect(id: string): void {
    if (Object.keys(states).indexOf(id) === -1) {
      states[id] = []
    }
  }

  function update(id: string, elements: Array<string> = []): void {
    if (id !== null && Object.keys(states).indexOf(id) > -1) {
      states[id] = elements
    }

    commit()
  }

  function updateServerHead(elements: Array<string> = []): void {
    if (elements.length) {
      states[serverHeadProviderId] = elements
    } else {
      delete states[serverHeadProviderId]
    }

    commit()
  }

  function collect(): Array<string> {
    const title = titleCallback('')
    const serverHead = states[serverHeadProviderId] || []
    const providerHead = Object.keys(states)
      .filter((id) => id !== serverHeadProviderId)
      .flatMap((id) => states[id])

    const defaults: Record<string, string> = {
      ...(title ? { title: `<title data-inertia="">${escape(title)}</title>` } : {}),
    }

    const elements = serverHead.concat(providerHead).reduce((carry, element) => {
      if (element.indexOf('<') === -1) {
        return carry
      }

      if (/^<title[\s>]/i.test(element)) {
        const openTagEnd = element.indexOf('>')
        if (openTagEnd !== -1) {
          const openTag = element.slice(0, openTagEnd + 1)
          const rest = element.slice(openTagEnd + 1)
          const closeTagStart = rest.search(/<\/title(?:>|[\t\n\f\r /])/i)
          if (closeTagStart !== -1 && rest.indexOf('>', closeTagStart + 7) !== -1) {
            carry.title = `${openTag}${escape(titleCallback(decodeTitleText(rest.slice(0, closeTagStart))))}</title>`
            return carry
          }
        }
        carry.title = element
        return carry
      }

      const match = element.match(/ data-inertia=(["'])[^"']+\1/)
      if (match) {
        carry[match[0]] = element
      } else {
        carry[Object.keys(carry).length] = element
      }

      return carry
    }, defaults)

    return Object.values(elements)
  }

  function commit(): void {
    isServer ? onUpdate(collect()) : Renderer.update(collect())
  }

  // By committing during initialization, we can guarantee that the default
  // tags are set, as well as that they exist during SSR itself.
  commit()

  return {
    forceUpdate: commit,
    updateServerHead,
    createProvider: function () {
      const id = connect()

      return {
        reconnect: () => reconnect(id),
        update: (elements) => update(id, elements),
        disconnect: () => disconnect(id),
      }
    },
  }
}
