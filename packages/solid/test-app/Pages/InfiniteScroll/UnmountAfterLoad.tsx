import { InfiniteScrollRef } from '@inertiajs/core'
import { InfiniteScroll } from '@inertiajs/solid'
import { createSignal, For, Show } from 'solid-js'
import UserCard, { User } from './UserCard'

export default (props: { users: { data: User[] } }) => {
  let infRef: InfiniteScrollRef | undefined
  const [show, setShow] = createSignal(true)

  const loadNextAndUnmount = () => {
    infRef?.fetchNext({ onFinish: () => setShow(false) })
  }

  return (
    <div>
      <button onClick={loadNextAndUnmount}>Load Next and Unmount</button>
      <p id="status">Mounted: {String(show())}</p>

      <Show when={show()}>
        <InfiniteScroll ref={(el) => (infRef = el)} data="users" style={{ display: 'grid', gap: '20px' }} manual>
          <For each={props.users.data}>{(user) => <UserCard user={user} />}</For>
        </InfiniteScroll>
      </Show>
    </div>
  )
}
