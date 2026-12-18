import type { Method } from '@inertiajs/core'
import { Link } from '@inertiajs/solid'

export default (props: { method: Method }) => {
  return (
    <div>
      <span class="text">This is the links page that demonstrates inertia-links with an 'as' warning</span>

      <Link method={props.method} href="/example" class="get">
        {props.method} Link
      </Link>
    </div>
  )
}
