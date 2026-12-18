import { Link } from '@inertiajs/solid'
import type { JSX } from '@solidjs/web'

export default (props: { children?: JSX.Element }) => {
  return (
    <div>
      <Link href="/prefetch/swr/2" prefetch cacheFor="1s">
        1s Expired
      </Link>
      <Link href="/prefetch/swr/3" prefetch cacheFor={1000}>
        1s Expired (Number)
      </Link>
      <Link href="/prefetch/swr/4" prefetch cacheFor={['1s', '3s']}>
        1s Stale, 2s Expired
      </Link>
      <Link href="/prefetch/swr/5" prefetch cacheFor={[1000, 3000]}>
        1s Stale, 2s Expired (Number)
      </Link>
      <div>{props.children}</div>
    </div>
  )
}
