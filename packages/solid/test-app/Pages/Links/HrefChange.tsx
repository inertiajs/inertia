import { Link } from '@inertiajs/solid'
import { createSignal } from 'solid-js'

export default () => {
  const [href, setHref] = createSignal('/dump/get?step=one')

  return (
    <div>
      <button onClick={() => setHref('/dump/get?step=two')}>Change URL</button>
      <Link href={href()}>The Link</Link>
      <Link href={href()} data={{ page: 2 }}>
        The Data Link
      </Link>
      <Link href={href()} prefetch>
        The Prefetch Link
      </Link>
    </div>
  )
}
