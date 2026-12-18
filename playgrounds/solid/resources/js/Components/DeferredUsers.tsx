import { usePage } from '@inertiajs/solid'
import { For } from 'solid-js'

interface DeferredUser {
  id: number
  name: string
  email: string
}

export default function DeferredUsers() {
  const page = usePage<{ users?: DeferredUser[] }>()

  return (
    <For each={page.props.users ?? []}>
      {(user) => (
        <div>
          <p>
            #{user.id}: {user.name} ({user.email})
          </p>
        </div>
      )}
    </For>
  )
}
