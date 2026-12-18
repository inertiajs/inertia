import { createMemo, createRoot } from 'solid-js'

// Extract Solid 2.0's internal $REFRESH symbol once from a detached memo getter
// (present on client signals/memos/control-flow accessors and non-sync SSR memos)
// so client detection remains reliable even when production minifiers rename internal functions.
const SOLID_REFRESH_SYMBOL: symbol | undefined = createRoot((dispose) => {
  const getter = createMemo(() => 0)
  const sym = Object.getOwnPropertySymbols(getter).find((s) => s.description === 'refresh')
  dispose()
  return sym
})

/**
 * Distinguishes SolidJS 2.0 internal reactive accessors (client `<Show>`, `<For>`,
 * `<Switch>`, `createMemo`, and `createSignal`, plus non-sync SSR `createMemo`)
 * from user-supplied render functions so slot/children/fallback helpers invoke user
 * callbacks (including 0-arg, default-parameter, and rest-parameter callbacks)
 * without eagerly unwrapping reactive DOM accessors.
 */
export function isSolidAccessor(value: unknown): value is () => unknown {
  if (typeof value !== 'function') {
    return false
  }

  return SOLID_REFRESH_SYMBOL !== undefined && SOLID_REFRESH_SYMBOL in value
}
