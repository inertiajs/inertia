import { InfiniteScroll } from '@inertiajs/solid'
import { For } from 'solid-js'
import type { User } from './UserCard'

export default (props: { users: { data: User[] } }) => {
  return (
    <InfiniteScroll data="users" itemsElement="tbody">
      {() => (
        <table style={{ width: '100%', 'border-collapse': 'collapse' }}>
          <tbody>
            <For each={props.users.data}>
              {(user) => (
                <tr data-user-id={user.id}>
                  <td style={{ padding: '10px', border: '1px solid #ccc' }}>{user.id}</td>
                  <td style={{ padding: '10px', border: '1px solid #ccc' }}>{user.name}</td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      )}
    </InfiniteScroll>
  )
}
