import type { LiveEnvelope } from '@inertiajs/core'
import { Head, router, useHttp, useProp } from '@inertiajs/solid'
import { createSignal, onSettled, For, Show } from 'solid-js'

export default function Live(props: {
  order: { id: number; reference: string; status: string; total: number; updated_at: string }
  stats: { orders: number; revenue: number }
  activity: { at: string; message: string }[]
  renderedAt: string
  socketIdHeader: string | null
}) {
  const orderProp = useProp('order')
  const activityProp = useProp('activity')

  const [triggeredAt, setTriggeredAt] = createSignal('never')
  const [partialReloads, setPartialReloads] = createSignal(0)
  const [events, setEvents] = createSignal(0)
  const [lastRequest, setLastRequest] = createSignal('none')
  const [log, setLog] = createSignal<{ id: number; line: string }[]>([])

  let logId = 0

  const stamp = () => new Date().toLocaleTimeString('en-GB', { hour12: false })

  const note = (message: string) =>
    setLog((entries) => [{ id: ++logId, line: `${stamp()} ${message}` }, ...entries].slice(0, 12))

  // A plain HTTP call rather than a visit, so it never touches the page
  const triggers = useHttp<Record<string, never>, { triggeredAt: string }>({})

  const trigger = (url: string) =>
    triggers.post(url).then((response) => {
      setTriggeredAt(response.triggeredAt)
    })

  onSettled(() => {
    const stopListeners = [
      router.on('live', (event) => {
        setEvents((count) => count + 1)

        const carried = Object.keys((event.detail.payload as LiveEnvelope)?.__inertia?.props ?? {})
        const how = carried.length > 0 ? `carrying [${carried.join(', ')}]` : 'carrying nothing'

        note(`event ${event.detail.event.split('\\').pop()} to [${event.detail.props.join(', ')}] ${how}`)
      }),
      router.on('start', (event) => {
        const { only, reset, prefetch } = event.detail.visit
        const requested = [...only, ...reset]

        // A full page load asks for nothing in particular, and a prefetch is aimed
        // at another page, so neither is a partial reload
        if (prefetch || requested.length === 0) {
          return
        }

        setPartialReloads((count) => count + 1)
        setLastRequest(`only=[${requested.join(', ')}]`)
        note(`partial reload only=[${requested.join(', ')}]`)
      }),
    ]

    return () => stopListeners.forEach((stop) => stop())
  })

  return (
    <>
      <Head title="Live Props" />

      <div class="space-y-6">
        <div>
          <h1 class="text-2xl font-bold">Live props over Reverb</h1>
          <p class="mt-1 text-slate-600">
            Open this page in two windows side by side. Everything below updates without a page reload.
          </p>
        </div>

        <div class="grid gap-4 md:grid-cols-3">
          <div
            class={`rounded-lg border-2 p-4 ${orderProp.loading ? 'border-amber-400 bg-amber-50' : 'border-slate-200'}`}
          >
            <div class="flex items-center justify-between">
              <h2 class="font-semibold">order</h2>
              <Show when={orderProp.loading}>
                <span class="text-sm text-amber-700">refreshing…</span>
              </Show>
            </div>
            <dl class="mt-2 space-y-1 text-sm">
              <div>
                <span class="text-slate-500">reference</span> {props.order.reference}
              </div>
              <div>
                <span class="text-slate-500">status</span> <span class="font-mono font-bold">{props.order.status}</span>
              </div>
              <div>
                <span class="text-slate-500">total</span> {props.order.total}
              </div>
              <div>
                <span class="text-slate-500">changed at</span> {props.order.updated_at}
              </div>
            </dl>
          </div>

          <div class="rounded-lg border-2 border-slate-200 p-4">
            <h2 class="font-semibold">stats</h2>
            <p class="mt-1 text-xs text-slate-500">
              Same channel and event as the order, so both refresh in one request.
            </p>
            <dl class="mt-2 space-y-1 text-sm">
              <div>
                <span class="text-slate-500">orders</span> {props.stats.orders}
              </div>
              <div>
                <span class="text-slate-500">revenue</span> {props.stats.revenue}
              </div>
            </dl>
          </div>

          <div
            class={`rounded-lg border-2 p-4 ${
              activityProp.loading ? 'border-amber-400 bg-amber-50' : 'border-slate-200'
            }`}
          >
            <div class="flex items-center justify-between">
              <h2 class="font-semibold">activity</h2>
              <Show when={activityProp.loading}>
                <span class="text-sm text-amber-700">refreshing…</span>
              </Show>
            </div>
            <p class="mt-1 text-xs text-slate-500">Throttled to 4s by the manifest.</p>
            <ul class="mt-2 space-y-1 text-sm">
              <For each={props.activity}>
                {(entry) => (
                  <li class="font-mono text-xs">
                    {entry.at} {entry.message}
                  </li>
                )}
              </For>
            </ul>
          </div>
        </div>

        <div class="flex flex-wrap gap-2">
          <button class="rounded bg-slate-800 px-4 py-2 text-white" onClick={() => trigger('/live/order')}>
            Broadcast to everyone
          </button>
          <button
            class="rounded bg-indigo-700 px-4 py-2 text-white"
            onClick={() => trigger('/live/order-with-payload')}
          >
            Advance order (payload, no reload)
          </button>
          <button class="rounded bg-emerald-700 px-4 py-2 text-white" onClick={() => trigger('/live/order-to-others')}>
            Broadcast toOthers()
          </button>
          <button class="rounded bg-slate-800 px-4 py-2 text-white" onClick={() => trigger('/live/activity')}>
            Broadcast activity
          </button>
          <button class="rounded bg-slate-800 px-4 py-2 text-white" onClick={() => trigger('/live/both')}>
            Broadcast both events
          </button>
          <button class="rounded bg-slate-800 px-4 py-2 text-white" onClick={() => trigger('/live/burst')}>
            Burst of 8
          </button>
          <button class="rounded border border-slate-300 px-4 py-2" onClick={() => router.reload({ only: ['order'] })}>
            Refresh order
          </button>
          <button class="rounded border border-slate-300 px-4 py-2" onClick={() => trigger('/live/reset')}>
            Reset
          </button>
        </div>

        <div class="grid gap-4 md:grid-cols-2">
          <dl class="rounded-lg bg-slate-100 p-4 text-sm">
            <div>
              <span class="text-slate-500">page rendered at</span> <b>{props.renderedAt}</b> (never changes here)
            </div>
            <div>
              <span class="text-slate-500">last trigger at</span> {triggeredAt()}
            </div>
            <div>
              <span class="text-slate-500">socket id the server saw</span> {props.socketIdHeader ?? 'none'}
            </div>
            <div>
              <span class="text-slate-500">broadcast events received</span> {events()}
            </div>
            <div>
              <span class="text-slate-500">partial reloads</span> {partialReloads()}
            </div>
            <div>
              <span class="text-slate-500">last partial request</span> <code>{lastRequest()}</code>
            </div>
          </dl>

          <div class="rounded-lg bg-slate-900 p-4 font-mono text-xs text-slate-100">
            <For each={log()}>{(entry) => <div>{entry.line}</div>}</For>
            <Show when={log().length === 0}>
              <div>waiting for events…</div>
            </Show>
          </div>
        </div>
      </div>
    </>
  )
}
