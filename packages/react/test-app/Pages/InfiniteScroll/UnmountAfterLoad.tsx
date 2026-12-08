import { InfiniteScrollRef } from '@inertiajs/core'
import { InfiniteScroll } from '@inertiajs/react'
import { useRef, useState } from 'react'
import UserCard, { User } from './UserCard'

export default ({ users }: { users: { data: User[] } }) => {
  const infRef = useRef<InfiniteScrollRef>(null)
  const [show, setShow] = useState(true)

  const loadNextAndUnmount = () => {
    infRef.current?.fetchNext({ onFinish: () => setShow(false) })
  }

  return (
    <div>
      <button onClick={loadNextAndUnmount}>Load Next and Unmount</button>
      <p id="status">Mounted: {String(show)}</p>

      {show && (
        <InfiniteScroll ref={infRef} data="users" style={{ display: 'grid', gap: '20px' }} manual>
          {users.data.map((user) => (
            <UserCard key={user.id} user={user} />
          ))}
        </InfiniteScroll>
      )}
    </div>
  )
}
