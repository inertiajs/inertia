import { useHttp } from '@inertiajs/solid'
import { createSignal, Show } from 'solid-js'

interface HeadersResponse {
  headers: Record<string, string>
  method: string
}

export default () => {
  const headersTest = useHttp<{ data: string }, HeadersResponse>({
    data: 'test',
  })

  const [lastHeadersResponse, setLastHeadersResponse] = createSignal<HeadersResponse | null>(null)

  const performHeadersTest = async () => {
    try {
      const result = await headersTest.post('/api/headers', {
        headers: {
          'X-Custom-Header': 'custom-value',
          'X-Another-Header': 'another-value',
        },
      })
      setLastHeadersResponse(result)
    } catch (e) {
      console.error('Headers test failed:', e)
    }
  }

  return (
    <div>
      <h1>useHttp Headers Test</h1>

      {/* Headers Test */}
      <section id="headers-test">
        <h2>Custom Headers</h2>
        <button onClick={performHeadersTest} id="headers-button">
          Send with Custom Headers
        </button>
        <Show when={lastHeadersResponse()}>
          {(response) => (
            <div id="headers-result">
              Custom Header Received: {response().headers['x-custom-header'] || 'none'}
              <br />
              Another Header: {response().headers['x-another-header'] || 'none'}
              <br />
              Content-Type: {response().headers['content-type'] || 'none'}
            </div>
          )}
        </Show>
      </section>
    </div>
  )
}
