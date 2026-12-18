import { usePoll } from '@inertiajs/solid'
import { createSignal, onSettled } from 'solid-js'

export default () => {
  const [replaceStateCalls, setReplaceStateCalls] = createSignal(0)
  const [pollsFinished, setPollsFinished] = createSignal(0)

  onSettled(() => {
    const original = window.history.replaceState.bind(window.history)
    window.history.replaceState = function (...args) {
      setReplaceStateCalls((c) => c + 1)
      return original(...args)
    }

    return () => {
      window.history.replaceState = original
    }
  })

  usePoll(500, {
    only: ['custom_prop'],
    onFinish: () => setPollsFinished((c) => c + 1),
  })

  return (
    <div>
      <p>
        replaceState calls: <span class="replaceStateCalls">{replaceStateCalls()}</span>
      </p>
      <p>
        polls finished: <span class="pollsFinished">{pollsFinished()}</span>
      </p>
    </div>
  )
}
