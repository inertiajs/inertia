import { Link } from '@inertiajs/solid'
import { createSignal } from 'solid-js'

export default () => {
  const [href, setHref] = createSignal('/sleep')

  return (
    <div>
      <button onClick={() => setHref('/something-else')}>Change URL</button>
      <Link href={href()} class="get">
        The Link
      </Link>
    </div>
  )
}
