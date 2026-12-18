import { createComponent, isServer, type JSX } from '@solidjs/web'
import { createSignal, isHydrating, onSettled, Show, untrack } from 'solid-js'
import { useHydrationContext } from './hydration'
import { isSolidAccessor } from './isSolidAccessor'

export interface WhenMountedProps {
  children: JSX.Element | (() => JSX.Element)
  fallback?: JSX.Element | (() => JSX.Element)
}

export default function WhenMounted(props: WhenMountedProps): JSX.Element {
  const hydration = useHydrationContext()
  const initialMounted = !isServer && !isHydrating() && untrack(() => hydration?.hydrated) !== false
  const [mounted, setMounted] = createSignal(initialMounted)

  onSettled(() => {
    if (!isServer && !initialMounted) {
      setMounted(true)
    }
  })

  return createComponent(Show as any, {
    get when() {
      return mounted()
    },
    get fallback() {
      const fb = props.fallback
      if (fb === undefined || fb === null) return null
      return typeof fb === 'function' && !isSolidAccessor(fb) ? (fb as () => JSX.Element)() : fb
    },
    get children() {
      const ch = props.children
      return typeof ch === 'function' && !isSolidAccessor(ch) ? (ch as () => JSX.Element)() : ch
    },
  })
}
