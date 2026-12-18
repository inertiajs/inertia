import { InfiniteScroll, router, usePage } from '@inertiajs/solid'
import { createSignal, onCleanup, For } from 'solid-js'

export default (props: { users: { data: { id: number; name: string }[] } }) => {
  const page = usePage()
  const [flashEventCount, setFlashEventCount] = createSignal(0)

  const removeListener = router.on('flash', () => {
    setFlashEventCount((n) => n + 1)
  })
  onCleanup(removeListener)

  return (
    <div>
      <span id="flash">{JSON.stringify(page.flash)}</span>
      <span id="flash-event-count">{flashEventCount()}</span>

      <InfiniteScroll data="users" style={{ display: 'grid', gap: '20px' }}>
        <For each={props.users.data}>
          {(user) => <div style={{ height: '15vh', border: '1px solid #ccc' }}>{user.name}</div>}
        </For>
      </InfiniteScroll>
    </div>
  )
}
