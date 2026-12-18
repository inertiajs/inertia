import { InfiniteScroll, usePage } from '@inertiajs/solid'
import { For } from 'solid-js'
import UserCard, { type User } from './UserCard'

export default (props: { users: { data: User[] } }) => {
  const page = usePage()

  if (typeof window !== 'undefined') {
    window.testing = {
      ...window.testing,
      get pageUrl() {
        return page.url
      },
    } as typeof window.testing
  }

  return (
    <InfiniteScroll
      data="users"
      style={{ display: 'grid', gap: '20px' }}
      loading={() => <div style={{ 'text-align': 'center', padding: '20px' }}>Loading...</div>}
    >
      <For each={props.users.data}>{(user) => <UserCard user={user} />}</For>
    </InfiniteScroll>
  )
}
