import { Deferred, Link, router, usePage } from '@inertiajs/solid'
import { For, Show } from 'solid-js'

const WithPartialReload = (props: { withOnly?: string[]; withExcept?: string[] }) => {
  const handleTriggerPartialReload = () => {
    router.reload({
      only: props.withOnly,
      except: props.withExcept,
    })
  }

  return (
    <div>
      <Deferred data="users" fallback={<span>Loading...</span>}>
        {(slot) => (
          <>
            <Show when={slot.reloading}>
              <span id="reloading-indicator">Reloading...</span>
            </Show>
            <DeferredUsers />
          </>
        )}
      </Deferred>
      <button onClick={handleTriggerPartialReload}>Trigger a partial reload</button>
      <Link href="/deferred-props/page-1" prefetch="hover">
        Prefetch
      </Link>
    </div>
  )
}

const DeferredUsers = () => {
  const page = usePage<{ users?: Array<{ id: number; name: string }> }>()

  return (
    <div>
      <For each={page.props.users}>{(user) => <span>{user.name}</span>}</For>
    </div>
  )
}

export default WithPartialReload
