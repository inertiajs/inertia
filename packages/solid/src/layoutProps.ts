import { createLayoutPropsStore, type LayoutProps, type NamedLayoutProps } from '@inertiajs/core'
import { isServer } from '@solidjs/web'

export const store = createLayoutPropsStore()

export function setLayoutProps(props: Partial<LayoutProps>): void
export function setLayoutProps<K extends keyof NamedLayoutProps>(name: K, props: Partial<NamedLayoutProps[K]>): void
export function setLayoutProps<T = never>(props: Partial<NoInfer<T>>): void
export function setLayoutProps<T = never>(name: string, props: Partial<NoInfer<T>>): void
export function setLayoutProps(nameOrProps: string | Record<string, unknown>, props?: Record<string, unknown>): void {
  // SSR ignores `layoutPropsStore` (`App` initializes `dynamicLayoutProps` with `{ shared: {}, named: {} }`);
  // skipping writes avoids scheduling server microtasks and retaining per-request objects in memory.
  if (isServer) {
    return
  }

  if (typeof nameOrProps === 'string') {
    store.setFor(nameOrProps, props!)
  } else {
    store.set(nameOrProps)
  }
}

export function resetLayoutProps(): void {
  if (isServer) {
    return
  }

  store.reset()
}
