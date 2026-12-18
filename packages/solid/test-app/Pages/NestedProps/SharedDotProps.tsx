import { router } from '@inertiajs/solid'

export default (props: {
  auth: {
    user: {
      name: string
      email: string
      permissions?: string[]
    }
  }
}) => {
  return (
    <>
      <p id="name">Name: {props.auth.user.name}</p>
      <p id="email">Email: {props.auth.user.email}</p>
      <p id="permissions">Permissions: {props.auth.user.permissions?.join(', ')}</p>
      <button onClick={() => router.reload({ only: ['auth.user.permissions'] })}>Reload Permissions</button>
    </>
  )
}
