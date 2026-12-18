import { Link, router } from '@inertiajs/solid'
import { createSignal, onSettled } from 'solid-js'

export default (props: {
  order: string
  stats: string
  room: string
  secret: string
  news: string
  socketIdHeader: string | null
}) => {
  const [log, setLog] = createSignal<string[]>([])

  const showLog = () => {
    setLog(window.__inertiaEcho?.log() ?? [])
  }

  onSettled(showLog)

  return (
    <div>
      <h1>Echo Transport</h1>

      <dl>
        <dt>order</dt>
        <dd id="order">{props.order}</dd>

        <dt>stats</dt>
        <dd id="stats">{props.stats}</dd>

        <dt>room</dt>
        <dd id="room">{props.room}</dd>

        <dt>secret</dt>
        <dd id="secret">{props.secret}</dd>

        <dt>news</dt>
        <dd id="news">{props.news}</dd>

        <dt>socket id header</dt>
        <dd id="socket-id-header">{props.socketIdHeader ?? 'none'}</dd>
      </dl>

      <pre id="log">{log().join('\n')}</pre>

      <button onClick={showLog}>Show Log</button>
      <button onClick={() => router.reload({ data: { drop: 'stats' } })}>Drop Stats</button>
      <button onClick={() => router.reload({ data: { swap: '1' } })}>Swap Events</button>

      <Link href="/">Leave</Link>
    </div>
  )
}
