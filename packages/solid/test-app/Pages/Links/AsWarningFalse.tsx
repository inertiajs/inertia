import type { Method } from '@inertiajs/core'
import { Link } from '@inertiajs/solid'

export default (props: { method: Method }) => {
  return (
    <div>
      <span class="text">This is the links page that demonstrates inertia-links without the 'as' warning</span>

      <Link method={props.method} href="/example" class="get" as="button">
        {props.method} button Link
      </Link>
    </div>
  )
}
