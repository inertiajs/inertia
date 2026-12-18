import { Link } from '@inertiajs/solid'
import { For } from 'solid-js'

interface User {
  id: number
  name: string
  email: string
}

export default (props: { users: User[] }) => {
  return (
    <div>
      <h1>Users Index</h1>
      <ul>
        <For each={props.users}>
          {(user) => (
            <li>
              <Link href={`/remember/users/${user.id}/edit`}>Edit {user.name}</Link>
            </li>
          )}
        </For>
      </ul>
    </div>
  )
}
