import type { PageProps } from '@inertiajs/core'
import { useContext } from 'solid-js'
import PageContext from './PageContext'
import type { SolidPage } from './types'

export default function usePage<TPageProps extends PageProps = PageProps>(): SolidPage<TPageProps> {
  const page = useContext(PageContext)

  if (!page) {
    throw new Error('usePage must be used within the Inertia component')
  }

  return page as SolidPage<TPageProps>
}
