import { InfiniteScroll, router } from '@inertiajs/react'
import { useEffect, useRef, useState } from 'react'
import UserCard, { User } from './UserCard'

export default ({ users }: { users: { data: User[] } }) => {
  const [blockWithListener, setBlockWithListener] = useState(false)
  const [blockWithOnBefore, setBlockWithOnBefore] = useState(false)
  const blockWithListenerRef = useRef(blockWithListener)
  const blockWithOnBeforeRef = useRef(blockWithOnBefore)

  blockWithListenerRef.current = blockWithListener
  blockWithOnBeforeRef.current = blockWithOnBefore

  useEffect(() => router.on('before', () => (blockWithListenerRef.current ? false : undefined)), [])

  return (
    <>
      <label>
        <input type="checkbox" checked={blockWithListener} onChange={(e) => setBlockWithListener(e.target.checked)} />
        Block with before listener
      </label>
      <label>
        <input type="checkbox" checked={blockWithOnBefore} onChange={(e) => setBlockWithOnBefore(e.target.checked)} />
        Block with onBefore
      </label>

      <InfiniteScroll
        data="users"
        style={{ display: 'grid', gap: '20px' }}
        manual
        params={{ onBefore: () => (blockWithOnBeforeRef.current ? false : undefined) }}
        next={({ loading, fetch, hasMore }) => (
          <>
            <p>Has more next items: {hasMore.toString()}</p>
            <button onClick={fetch}>{loading ? 'Loading next items...' : 'Load next items'}</button>
          </>
        )}
      >
        {users.data.map((user) => (
          <UserCard key={user.id} user={user} />
        ))}
      </InfiniteScroll>
    </>
  )
}
