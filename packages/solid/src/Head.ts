import { createComponent, isServer, type JSX, resolveSSRNode } from '@solidjs/web'
import { escape } from 'es-toolkit/compat'
import {
  children,
  createEffect,
  createSignal,
  isHydrating,
  onCleanup,
  onHydrationEnd,
  useContext,
  NoHydration,
} from 'solid-js'
import HeadContext from './HeadContext'

export interface InertiaHeadProps {
  title?: string
  children?: JSX.Element
}

const UNARY_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'keygen',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
])

function serializeDOMElement(el: Element): string {
  const tag = el.tagName.toLowerCase()
  const headKey = el.getAttribute('head-key')
  const inertiaAttr = headKey !== null ? headKey : ''

  let attrs = ''
  let hasDataInertia = false

  for (let i = 0; i < el.attributes.length; i++) {
    const attr = el.attributes[i]
    if (attr.name === 'head-key') {
      continue
    }
    if (attr.name === 'data-inertia') {
      hasDataInertia = true
    }

    if (attr.value === '') {
      attrs += ` ${attr.name}`
    } else {
      attrs += ` ${attr.name}="${escape(attr.value)}"`
    }
  }

  if (!hasDataInertia) {
    attrs += inertiaAttr === '' ? ' data-inertia=""' : ` data-inertia="${escape(inertiaAttr)}"`
  }

  if (UNARY_TAGS.has(tag)) {
    return `<${tag}${attrs}>`
  }

  return `<${tag}${attrs}>${el.innerHTML}</${tag}>`
}

function normalizeSSRTag(rawTag: string): string {
  const openTagMatch = rawTag.match(/^<([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)(\/?)>([\s\S]*)$/)
  if (!openTagMatch) {
    return rawTag
  }

  const [, tagName, rawAttrs, , rest] = openTagMatch
  let headKey: string | null = null
  let hasDataInertia = false
  const keptAttrs: string[] = []

  const attrRegex = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  let attrMatch: RegExpExecArray | null
  while ((attrMatch = attrRegex.exec(rawAttrs)) !== null) {
    const [full, name, dq, sq, bare] = attrMatch
    const lower = name.toLowerCase()
    if (lower === '_hk') {
      continue
    }
    if (lower === 'head-key') {
      headKey = dq ?? sq ?? bare ?? ''
      continue
    }
    if (lower === 'data-inertia') {
      hasDataInertia = true
    }
    keptAttrs.push(full)
  }

  if (!hasDataInertia) {
    keptAttrs.unshift(headKey !== null ? `data-inertia="${headKey.replace(/"/g, '&quot;')}"` : 'data-inertia=""')
  }

  const attrStr = keptAttrs.length ? ` ${keptAttrs.join(' ')}` : ''
  return `<${tagName}${attrStr}>${rest}`
}

function extractSSRStrings(node: unknown): string[] {
  if (node == null || typeof node === 'boolean') {
    return []
  }

  if (Array.isArray(node)) {
    return node.flatMap(extractSSRStrings)
  }

  if (typeof node === 'function') {
    return extractSSRStrings((node as () => unknown)())
  }

  if (typeof node === 'string') {
    const trimmed = node.trim()
    return trimmed ? [trimmed] : []
  }

  if (typeof node === 'object') {
    const resolved = resolveSSRNode(node as JSX.Element) as unknown
    if (typeof resolved === 'string') {
      const trimmed = resolved.trim()
      return trimmed ? [trimmed] : []
    }
    if (resolved && typeof resolved === 'object' && 't' in resolved) {
      const t = (resolved as { t: string | string[] }).t
      const html = Array.isArray(t) ? t.join('') : String(t)
      const trimmed = html.trim()
      return trimmed ? [trimmed] : []
    }
  }

  return []
}

function splitTopLevelTags(html: string): string[] {
  // Match paired tags (e.g. <title>...</title>, <style>...</style>, <script>...</script>)
  // or standalone/void tags (e.g. <meta ...>, <link ...>), handling `>` inside quoted attribute values.
  const tags: string[] = []
  const regex = /<([a-zA-Z][a-zA-Z0-9-]*)(?=\s|\/|>)((?:"[^"]*"|'[^']*'|[^>"'])*)>(?:[\s\S]*?<\/\1>)?/g
  let match: RegExpExecArray | null

  while ((match = regex.exec(html)) !== null) {
    tags.push(match[0])
  }

  return tags
}

function appendTitleIfMissing(elements: string[], title?: string): string[] {
  if (title && !elements.find((tag) => tag.startsWith('<title'))) {
    elements.push(`<title data-inertia="">${escape(title)}</title>`)
  }
  return elements
}

export default function Head(props: InertiaHeadProps): JSX.Element {
  const headManager = useContext(HeadContext)

  if (!headManager) {
    return null
  }

  const provider = headManager.createProvider()

  // Keep owner computation structure identical between SSR and client hydration, and
  // evaluate head elements inside NoHydration so off-body tags never consume body `_hk` keys.
  if (isServer) {
    let ssrNode: unknown = createComponent(NoHydration, {
      get children() {
        const rawHtml = extractSSRStrings(props.children).join('')
        const elements = splitTopLevelTags(rawHtml).map(normalizeSSRTag)
        provider.update(appendTitleIfMissing(elements, props.title))
        return null
      },
    })
    while (typeof ssrNode === 'function') {
      ssrNode = (ssrNode as () => unknown)()
    }
  } else {
    let clientNode: unknown = createComponent(NoHydration, {
      get children() {
        return null
      },
    })
    while (typeof clientNode === 'function') {
      clientNode = (clientNode as () => unknown)()
    }
  }

  // Defer client NoHydration evaluation until hydration completes: in Solid 2.0,
  // NoHydration returns undefined while isHydrating() is true, which would otherwise
  // wipe SSR head tags and skip subscribing to reactive head children.
  const initialCanResolve = !isServer && !isHydrating()
  const [canResolve, setCanResolve] = createSignal(initialCanResolve)
  let disposed = false

  if (!isServer && !initialCanResolve) {
    onHydrationEnd(() => {
      if (!disposed) {
        setCanResolve(true)
      }
    })
  }

  const resolved = children(() =>
    !canResolve()
      ? null
      : createComponent(NoHydration, {
          get children() {
            return props.children
          },
        }),
  )

  const collectElements = (nodes: unknown[], title?: string): string[] => {
    const elements: string[] = []

    for (const node of nodes) {
      if (node instanceof Element) {
        elements.push(serializeDOMElement(node))
      }
    }

    return appendTitleIfMissing(elements, title)
  }

  createEffect(
    () => {
      if (!canResolve()) {
        return null
      }
      return {
        nodes: resolved.toArray(),
        title: props.title,
      }
    },
    (state) => {
      if (!state) {
        return
      }

      const { nodes, title } = state
      provider.reconnect()
      provider.update(collectElements(nodes, title))

      // Observe reactive attribute/text mutations on resolved DOM elements
      // (e.g., <title>{count()}</title> or <meta content={desc()} />)
      const observer =
        typeof MutationObserver !== 'undefined'
          ? new MutationObserver(() => {
              provider.update(collectElements(nodes, title))
            })
          : null

      if (observer) {
        for (const node of nodes) {
          if (node instanceof Element) {
            observer.observe(node, {
              attributes: true,
              childList: true,
              characterData: true,
              subtree: true,
            })
          }
        }
      }

      return () => {
        observer?.disconnect()
      }
    },
  )

  onCleanup(() => {
    disposed = true
    if (!isServer) {
      provider.disconnect()
    }
  })

  return null
}
