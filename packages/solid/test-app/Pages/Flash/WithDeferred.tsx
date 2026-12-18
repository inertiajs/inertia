import { Deferred, router, usePage } from '@inertiajs/solid'
import { createSignal, onCleanup } from 'solid-js'

export default (props: { data?: string }) => {
  const page = usePage()
  const [flashEventCount, setFlashEventCount] = createSignal(0)

  const removeListener = router.on('flash', () => {
    setFlashEventCount((n) => n + 1)
  })
  onCleanup(removeListener)

  return (
    <div>
      <span id="flash">{JSON.stringify(page.flash)}</span>
      <span id="flash-event-count">{flashEventCount()}</span>

      <Deferred data="data" fallback={<div id="loading">Loading...</div>}>
        <div id="data">{props.data}</div>
      </Deferred>
    </div>
  )
}
