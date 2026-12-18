import { router } from '@inertiajs/solid'

export default (props: {
  auth: {
    user: string
    token?: string
    sessionId?: string
  }
}) => {
  return (
    <>
      <p id="user">User: {props.auth.user}</p>
      <p id="token">Token: {props.auth.token}</p>
      <p id="session-id">Session: {props.auth.sessionId}</p>
      <button onClick={() => router.reload({ except: ['auth.token'] })}>Reload Without Token</button>
      <button onClick={() => router.reload({ except: ['auth.token', 'auth.sessionId'] })}>
        Reload Without Token and Session
      </button>
    </>
  )
}
