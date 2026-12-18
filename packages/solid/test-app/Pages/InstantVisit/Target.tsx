export default (props: {
  greeting?: string
  timestamp?: number
  auth?: { user: string }
  errors?: Record<string, string>
}) => {
  return (
    <div>
      <div id="target">This is Target</div>
      <div id="greeting">Greeting: {props.greeting ?? 'none'}</div>
      <div id="timestamp">Timestamp: {props.timestamp ?? 'none'}</div>
      <div id="auth">Auth: {props.auth?.user ?? 'none'}</div>
      <div id="errors">
        Errors: {Object.keys(props.errors ?? {}).length > 0 ? JSON.stringify(props.errors) : 'none'}
      </div>
      <hr style={{ padding: '500px 0' }} />
      <div id="after-scroll">After scroll</div>
    </div>
  )
}
