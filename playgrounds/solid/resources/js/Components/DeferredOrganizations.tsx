import { usePage } from '@inertiajs/solid'
import { For } from 'solid-js'

interface DeferredOrganization {
  id: number
  name: string
  url: string
}

export default function DeferredOrganizations() {
  const page = usePage<{ organizations?: DeferredOrganization[] }>()

  return (
    <For each={page.props.organizations ?? []}>
      {(org) => (
        <div>
          <p>
            #{org.id}: {org.name} ({org.url})
          </p>
        </div>
      )}
    </For>
  )
}
