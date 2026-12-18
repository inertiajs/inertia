import type { createHeadManager } from '@inertiajs/core'
import { createContext } from 'solid-js'

export type HeadManager = ReturnType<typeof createHeadManager>

const HeadContext = createContext<HeadManager | null>(null)

export default HeadContext
