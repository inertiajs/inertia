import { InfiniteScroll } from '@inertiajs/solid'
import { For } from 'solid-js'
import type { User } from './UserCard'

export default (props: { users: { data: User[] } }) => {
  return (
    <div style={{ 'overflow-x': 'hidden' }}>
      <InfiniteScroll data="users">
        <For each={props.users.data}>
          {(user) => (
            <div data-user-id={user.id}>
              <div>{user.name}</div>
            </div>
          )}
        </For>
      </InfiniteScroll>
    </div>
  )
}
