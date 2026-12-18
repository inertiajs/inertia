import { InfiniteScroll, router } from '@inertiajs/solid'
import { For } from 'solid-js'
import UserCard, { type User } from './UserCard'

export default (props: { users: { data: User[] }; time: number }) => {
  const reloadTime = () => {
    router.reload({ only: ['time'] })
  }

  return (
    <div>
      <div>
        <button onClick={reloadTime} id="reload-button">
          Reload Time
        </button>
        <span id="time-display"> Current time: {props.time}</span>
      </div>

      <InfiniteScroll data="users">
        <For each={props.users.data}>{(user) => <UserCard user={user} />}</For>
      </InfiniteScroll>
    </div>
  )
}
