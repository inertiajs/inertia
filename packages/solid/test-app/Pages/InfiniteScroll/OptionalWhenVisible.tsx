import { InfiniteScroll, usePage, WhenVisible } from '@inertiajs/solid'
import { For } from 'solid-js'
import UserCard, { type User } from './UserCard'

const Users = () => {
  const page = usePage<{ users: { data: User[] } }>()

  return (
    <InfiniteScroll
      data="users"
      style={{ display: 'grid', gap: '20px' }}
      manual
      previous={(slot) => (
        <>
          <p>Has more previous items: {slot.hasMore.toString()}</p>
          <button onClick={() => slot.fetch()}>
            {slot.loading ? 'Loading previous items...' : 'Load previous items'}
          </button>
        </>
      )}
      next={(slot) => (
        <>
          <p>Has more next items: {slot.hasMore.toString()}</p>
          <button onClick={() => slot.fetch()}>{slot.loading ? 'Loading next items...' : 'Load next items'}</button>
        </>
      )}
    >
      <For each={page.props.users.data}>{(user) => <UserCard user={user} />}</For>
    </InfiniteScroll>
  )
}

export default (props: { users?: { data: User[] } }) => {
  return (
    <div>
      <h1>Optional Scroll Prop + WhenVisible</h1>

      <div id="initial-state">Users prop present: {(!!props.users).toString()}</div>

      <div style={{ 'margin-top': '2000px' }}>
        <WhenVisible data="users" fallback={<div>Loading optional scroll prop...</div>}>
          <Users />
        </WhenVisible>
      </div>
    </div>
  )
}
