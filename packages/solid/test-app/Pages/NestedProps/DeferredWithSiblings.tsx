import { Deferred, usePage } from '@inertiajs/solid'

const DeferredContent = () => {
  const page = usePage<{
    auth: {
      notifications?: string[]
      roles?: string[]
    }
  }>()

  return (
    <>
      <p id="notifications">Notifications: {page.props.auth.notifications?.join(', ')}</p>
      <p id="roles">Roles: {page.props.auth.roles?.join(', ')}</p>
    </>
  )
}

export default (props: {
  auth: {
    user?: { name: string; email: string }
    token?: string
    notifications?: string[]
    roles?: string[]
  }
}) => {
  return (
    <>
      <p id="user">
        User: {props.auth.user?.name} ({props.auth.user?.email})
      </p>
      <p id="token">Token: {props.auth.token}</p>

      <Deferred data={['auth.notifications', 'auth.roles']} fallback={<div id="loading">Loading...</div>}>
        <DeferredContent />
      </Deferred>
    </>
  )
}
