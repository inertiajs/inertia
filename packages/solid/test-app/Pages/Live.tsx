import type { LiveEventDetails } from '@inertiajs/core'
import { Link, router } from '@inertiajs/solid'
import { createSignal, onSettled } from 'solid-js'

export default (props: {
  order: string
  stats: string
  feed: string
  throttled: string
  notes: string
  multi: string
  plain: string
  account: { balance: string; currency: string }
  optional?: string
  socketIdHeader: string | null
}) => {
  const [events, setEvents] = createSignal(0)
  const [lastEvent, setLastEvent] = createSignal<LiveEventDetails | null>(null)
  const [cancel, setCancel] = createSignal(false)
  const [subscriptions, setSubscriptions] = createSignal<string[]>([])

  const showSubscriptions = () => setSubscriptions(window.__inertiaLive.subscriptions())

  onSettled(() => {
    showSubscriptions()

    return router.on('live', (event) => {
      setEvents((count) => count + 1)

      setLastEvent(event.detail)

      if (cancel()) {
        return false
      }
    })
  })

  return (
    <div>
      <h1>Live Props</h1>

      <dl>
        <dt>order</dt>
        <dd id="order">{props.order}</dd>

        <dt>stats</dt>
        <dd id="stats">{props.stats}</dd>

        <dt>feed</dt>
        <dd id="feed">{props.feed}</dd>

        <dt>throttled</dt>
        <dd id="throttled">{props.throttled}</dd>

        <dt>notes</dt>
        <dd id="notes">{props.notes}</dd>

        <dt>multi</dt>
        <dd id="multi">{props.multi}</dd>

        <dt>plain</dt>
        <dd id="plain">{props.plain}</dd>

        <dt>account.balance</dt>
        <dd id="account-balance">{props.account.balance}</dd>

        <dt>account.currency</dt>
        <dd id="account-currency">{props.account.currency}</dd>

        <dt>optional</dt>
        <dd id="optional">{props.optional ?? 'not loaded'}</dd>

        <dt>socket id header</dt>
        <dd id="socket-id-header">{props.socketIdHeader ?? 'none'}</dd>

        <dt>events</dt>
        <dd id="events">{events()}</dd>

        <dt>last channel</dt>
        <dd id="last-channel">{lastEvent() ? `${lastEvent()!.channel.type}:${lastEvent()!.channel.name}` : 'none'}</dd>

        <dt>last event</dt>
        <dd id="last-event">{lastEvent()?.event ?? 'none'}</dd>

        <dt>last props</dt>
        <dd id="last-props">{lastEvent()?.props.join(', ') ?? 'none'}</dd>

        <dt>last payload</dt>
        <dd id="last-payload">{lastEvent() ? JSON.stringify(lastEvent()!.payload) : 'none'}</dd>

        <dt>subscriptions</dt>
        <dd id="subscriptions">{subscriptions().join(', ') || 'none'}</dd>

        <dt>subscription count</dt>
        <dd id="subscription-count">{subscriptions().length}</dd>
      </dl>

      <button onClick={showSubscriptions}>Show Subscriptions</button>
      <button onClick={() => setCancel((value) => !value)}>Toggle Cancel: {String(cancel())}</button>
      <button onClick={() => router.reload({ only: ['plain'] })}>Reload Plain</button>
      <button onClick={() => router.reload({ only: ['optional'] })}>Load Optional</button>

      <Link href="/">Leave</Link>
    </div>
  )
}
