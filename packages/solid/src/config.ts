import { config as coreConfig } from '@inertiajs/core'
import type { SolidInertiaAppConfig } from './types'

// Kept in a leaf module so internal files never import `config` from `./index` (avoiding circular imports).
export const config = coreConfig.extend<SolidInertiaAppConfig>()
