import { Deferred, router, usePage } from '@inertiajs/solid'

export default () => {
  const page = usePage<{
    auth: { user?: string; token?: string; notifications?: string[] }
    status: string
  }>()

  return (
    <>
      <p id="user">User: {page.props.auth.user}</p>
      <p id="token">Token: {page.props.auth.token}</p>
      <p id="status">Status: {page.props.status}</p>

      <Deferred
        data="auth.notifications"
        fallback={<div id="loading">Loading notifications...</div>}
        rescue={
          <button
            id="reload-except"
            onClick={() => router.reload({ except: ['auth.notifications'], headers: { 'X-Test-Retry': 'true' } })}
          >
            Reload without notifications
          </button>
        }
      >
        <p id="notifications">Notifications: {page.props.auth.notifications?.join(', ')}</p>
      </Deferred>
    </>
  )
}
