import { PollOptions, ReloadOptions, router } from '@inertiajs/core'
import { isServer } from '@solidjs/web'
import { createSignal, onSettled } from 'solid-js'

export interface UsePollResult {
  stop: () => void
  start: () => void
  readonly polling: boolean
}

export default function usePoll(
  interval: number,
  requestOptions: ReloadOptions | (() => ReloadOptions) = {},
  options: PollOptions = {
    autoStart: true,
  },
): UsePollResult {
  const autoStart = options.autoStart ?? true
  const [polling, setPolling] = createSignal(autoStart)

  let poll: ReturnType<typeof router.poll> | null = null
  let pendingState: boolean | null = null

  onSettled(() => {
    if (isServer) {
      return
    }

    const shouldStart = pendingState ?? autoStart
    pendingState = null

    poll = router.poll(interval, requestOptions, { ...options, autoStart: shouldStart })

    return () => {
      poll?.destroy()
      poll = null
    }
  })

  const stop = () => {
    if (poll) {
      poll.stop()
    } else {
      pendingState = false
    }
    setPolling(false)
  }

  const start = () => {
    if (poll) {
      poll.start()
    } else {
      pendingState = true
    }
    setPolling(true)
  }

  return {
    stop,
    start,
    get polling() {
      return polling()
    },
  }
}
