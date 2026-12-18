import { router } from '@inertiajs/solid'
import { createSignal, Show } from 'solid-js'

export default () => {
  const [error, setError] = createSignal(false)

  function makeRequest() {
    setError(false)
    router.get('/network-error', {}, { onNetworkError: () => setError(true) })
  }

  return (
    <div>
      <h1>Network Error</h1>
      <Show when={error()}>
        <div id="network-error">Network error occurred</div>
      </Show>
      <button id="make-request" onClick={makeRequest}>
        Make Request
      </button>
    </div>
  )
}
