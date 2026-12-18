import type { PageProps } from '@inertiajs/core'
import { createContext } from 'solid-js'
import type { SolidPage } from './types'

const PageContext = createContext<SolidPage<PageProps> | null>(null)

export default PageContext
