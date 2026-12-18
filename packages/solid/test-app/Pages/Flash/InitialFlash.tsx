import { router, usePage } from '@inertiajs/solid'
import { createSignal, onCleanup } from 'solid-js'

export default () => {
  const page = usePage()
  const [flashEvents, setFlashEvents] = createSignal<Record<string, unknown>[]>([])

  const removeListener = router.on('flash', (e) => {
    setFlashEvents((prev) => [...prev, e.detail.flash])
  })
  onCleanup(removeListener)

  return (
    <div>
      <span id="flash">{page.flash ? JSON.stringify(page.flash) : 'no-flash'}</span>
      <span id="flash-events">{JSON.stringify(flashEvents())}</span>
    </div>
  )
}
