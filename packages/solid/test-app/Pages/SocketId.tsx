import { router, socketId, useHttp } from '@inertiajs/solid'
import { createSignal, onSettled } from 'solid-js'

export default (props: { socketIdHeader: string | null }) => {
  const [resolved, setResolved] = createSignal<string | null>(socketId.resolve())
  const external = useHttp({})

  onSettled(() => () => socketId.resolveUsing(null))

  const registerResolver = () => {
    socketId.resolveUsing(() => 'socket-abc-123')
    setResolved(socketId.resolve())
  }

  const registerEmptyResolver = () => {
    socketId.resolveUsing(() => null)
    setResolved(socketId.resolve())
  }

  const clearResolver = () => {
    socketId.resolveUsing(null)
    setResolved(socketId.resolve())
  }

  const reload = () => {
    router.reload({ only: ['socketIdHeader'] })
  }

  const visitDump = () => {
    router.get('/dump/get')
  }

  const visitDumpWithOwnSocketId = () => {
    router.get('/dump/get', {}, { headers: { 'X-Socket-ID': 'socket-set-by-app' } })
  }

  return (
    <div>
      <h1>Socket Id</h1>

      <p>
        Resolved socket id: <span id="resolved">{resolved() ?? 'none'}</span>
      </p>
      <p>
        Header received by the server: <span id="header">{props.socketIdHeader ?? 'none'}</span>
      </p>

      <button onClick={registerResolver}>Register Resolver</button>
      <button onClick={registerEmptyResolver}>Register Empty Resolver</button>
      <button onClick={clearResolver}>Clear Resolver</button>
      <button onClick={reload}>Reload</button>
      <button onClick={visitDump}>Visit Dump Page</button>
      <button onClick={visitDumpWithOwnSocketId}>Send Own Socket Id</button>
      <button onClick={() => external.get('https://external.example/socket-id')}>Cross-origin HTTP</button>
    </div>
  )
}
