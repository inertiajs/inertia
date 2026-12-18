import { Deferred, router, usePage } from '@inertiajs/solid'

const Notifications = () => {
  const page = usePage<{ auth: { notifications?: string[] } }>()

  return <p id="notifications">Notifications: {page.props.auth.notifications?.join(', ')}</p>
}

export default () => {
  const page = usePage<{ auth: { user?: string; notifications?: string[] } }>()

  return (
    <>
      <p id="user">User: {page.props.auth.user}</p>

      <Deferred
        data="auth.notifications"
        fallback={<div id="loading">Loading notifications...</div>}
        rescue={
          <button id="retry" onClick={() => router.reload({ only: ['auth'], headers: { 'X-Test-Retry': 'true' } })}>
            Retry auth
          </button>
        }
      >
        <Notifications />
      </Deferred>
    </>
  )
}
