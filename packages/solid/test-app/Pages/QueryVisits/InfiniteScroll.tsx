import { InfiniteScroll, Link } from '@inertiajs/solid'
import { For } from 'solid-js'
import UserCard, { type User } from '../InfiniteScroll/UserCard'

export default (props: { term: string | null; users: { data: User[] } }) => {
  return (
    <div>
      <p id="term">Term: {props.term ?? 'nothing'}</p>

      <Link method="query" href="/query-visits/infinite-scroll" data={{ term: 'Apple' }}>
        Search Apple
      </Link>

      <InfiniteScroll
        data="users"
        style={{ display: 'grid', gap: '20px' }}
        manual
        next={(slot) => (
          <>
            <p>Has more next items: {slot.hasMore.toString()}</p>
            <button onClick={() => slot.fetch()}>{slot.loading ? 'Loading next items...' : 'Load next items'}</button>
          </>
        )}
      >
        <For each={props.users.data}>{(user) => <UserCard user={user} />}</For>
      </InfiniteScroll>
    </div>
  )
}
