import { InfiniteScroll } from '@inertiajs/solid'
import { createMemo, onSettled, For } from 'solid-js'

export default (props: { users: { data: { id: number; name: string }[] } }) => {
  const reversedUsers = createMemo(() => [...props.users.data].reverse())
  let container: HTMLDivElement | undefined

  // Pins the container to its bottom whenever its content changes, the way a chat transcript follows its newest message
  onSettled(() => {
    const element = container!
    const observer = new MutationObserver(() => {
      element.scrollTop = element.scrollHeight - element.clientHeight
    })

    observer.observe(element, { childList: true, subtree: true })

    return () => observer.disconnect()
  })

  return (
    <div style={{ display: 'flex', 'flex-direction': 'column', height: '100vh' }}>
      <div ref={(el) => (container = el)} data-testid="scroll-container" style={{ flex: 1, 'overflow-y': 'auto' }}>
        <InfiniteScroll data="users" style={{ display: 'grid', gap: '4px', padding: '20px' }} reverse>
          <For each={reversedUsers()}>
            {(user) => (
              <div data-user-id={user.id} style={{ height: '20.25px', border: '1px solid #ddd', 'font-size': '13px' }}>
                {user.name}
              </div>
            )}
          </For>
        </InfiniteScroll>
      </div>
    </div>
  )
}
