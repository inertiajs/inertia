import { useHttp } from '@inertiajs/react'
import { useState } from 'react'

interface TransformResponse {
  success: boolean
  received: {
    transformed_name: string
    transformed_email: string
    original_name: string
  }
}

export default () => {
  const transformTest = useHttp<{ name: string; email: string }, TransformResponse>({
    name: '',
    email: '',
  })

  const [lastTransformResponse, setLastTransformResponse] = useState<TransformResponse | null>(null)

  const [transformError, setTransformError] = useState('')
  const [transformCallbacks, setTransformCallbacks] = useState<string[]>([])

  const performFailingTransform = async () => {
    transformTest.transform(() => {
      throw new Error('Transform failed')
    })

    await transformTest
      .post('/api/transform', {
        onNetworkError: () => {
          setTransformCallbacks((callbacks) => [...callbacks, 'onNetworkError'])
        },
        onFinish: () => {
          setTransformCallbacks((callbacks) => [...callbacks, 'onFinish'])
        },
      })
      .catch((error: Error) => {
        setTransformError(error.message)
      })
  }

  const performTransform = async () => {
    try {
      transformTest.transform((data) => ({
        transformed_name: data.name.toUpperCase(),
        transformed_email: data.email.toLowerCase(),
        original_name: data.name,
      }))
      const result = await transformTest.post('/api/transform')
      setLastTransformResponse(result)
    } catch (e) {
      console.error('Transform failed:', e)
    }
  }

  return (
    <div>
      <h1>useHttp Transform Test</h1>

      {/* Transform Test */}
      <section id="transform-test">
        <h2>Transform</h2>
        <label>
          Name
          <input
            type="text"
            id="transform-name"
            value={transformTest.data.name}
            onChange={(e) => transformTest.setData('name', e.target.value)}
          />
        </label>
        <label>
          Email
          <input
            type="email"
            id="transform-email"
            value={transformTest.data.email}
            onChange={(e) => transformTest.setData('email', e.target.value)}
          />
        </label>
        <button onClick={performTransform} id="transform-button">
          Submit with Transform
        </button>
        {lastTransformResponse && (
          <div id="transform-result">
            Transformed Name: {lastTransformResponse.received.transformed_name}
            <br />
            Transformed Email: {lastTransformResponse.received.transformed_email}
            <br />
            Original Name: {lastTransformResponse.received.original_name}
          </div>
        )}
        <button onClick={performFailingTransform}>Submit with failing transform</button>
        <p id="transform-error">Error: {transformError}</p>
        <p id="transform-processing">Processing: {transformTest.processing ? 'yes' : 'no'}</p>
        <p id="transform-callbacks">Callbacks: {transformCallbacks.join(', ')}</p>
      </section>
    </div>
  )
}
