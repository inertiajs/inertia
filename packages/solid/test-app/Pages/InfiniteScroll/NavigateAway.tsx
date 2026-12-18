import { InfiniteScroll, Link } from '@inertiajs/solid'
import { For } from 'solid-js'
import UserCard, { type User } from './UserCard'

export default (props: { users: { data: User[] } }) => {
  return (
    <div>
      <Link href="/article" id="leave">
        Leave to /article
      </Link>
      <Link href="/infinite-scroll/navigate-away/slow-article" id="leave-slowly">
        Leave slowly to /article
      </Link>
      <Link href="/infinite-scroll/navigate-away?order=desc" id="sort-slowly">
        Slowly sort descending
      </Link>
      <InfiniteScroll
        data="users"
        style={{ display: 'grid', gap: '20px' }}
        loading={() => <div style={{ 'text-align': 'center', padding: '20px' }}>Loading...</div>}
      >
        <For each={props.users.data}>{(user) => <UserCard user={user} />}</For>
      </InfiniteScroll>
    </div>
  )
}
