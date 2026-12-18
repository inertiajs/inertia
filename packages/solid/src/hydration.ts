import { createContext, useContext } from 'solid-js'

export interface HydrationState {
  readonly hydrated: boolean
}

export const HydrationContext = createContext<HydrationState | null>(null)

export function useHydrationContext(): HydrationState | null {
  return useContext(HydrationContext)
}
