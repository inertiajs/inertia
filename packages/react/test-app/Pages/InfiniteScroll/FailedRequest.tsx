import { InfiniteScroll } from '@inertiajs/react'
import { User } from './UserCard'

export default ({ users }: { users: { data: User[] } }) => {
  return (
    <InfiniteScroll
      data="users"
      itemsElement="tbody"
      previous={({ loading, failed, fetch }) => (
        <>
          {loading && <p>Loading previous users...</p>}
          {failed && (
            <>
              <p>Failed to load previous users.</p>
              <button onClick={fetch}>Retry previous</button>
            </>
          )}
        </>
      )}
      next={({ loading, failed, fetch }) => (
        <>
          {loading && <p>Loading next users...</p>}
          {failed && (
            <>
              <p>Failed to load next users.</p>
              <button onClick={fetch}>Retry next</button>
            </>
          )}
        </>
      )}
    >
      {({ failedNext }) => (
        <>
          <p>Next page failed: {failedNext.toString()}</p>

          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              {users.data.map((user) => (
                <tr key={user.id} data-user-id={user.id}>
                  <td style={{ padding: '10px', border: '1px solid #ccc' }}>{user.id}</td>
                  <td style={{ padding: '10px', border: '1px solid #ccc' }}>{user.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </InfiniteScroll>
  )
}
