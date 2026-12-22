<script lang="ts">
  import { useHttp } from '@inertiajs/svelte'

  interface TransformResponse {
    success: boolean
    received: {
      transformed_name: string
      transformed_email: string
      original_name: string
    }
  }

  const transformTest = useHttp<{ name: string; email: string }, TransformResponse>({
    name: '',
    email: '',
  })

  let lastTransformResponse: TransformResponse | null = $state(null)

  let transformError = $state('')
  let transformCallbacks: string[] = $state([])

  const performFailingTransform = async () => {
    transformTest.transform(() => {
      throw new Error('Transform failed')
    })

    await transformTest
      .post('/api/transform', {
        onNetworkError: () => {
          transformCallbacks.push('onNetworkError')
        },
        onFinish: () => {
          transformCallbacks.push('onFinish')
        },
      })
      .catch((error: Error) => {
        transformError = error.message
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
      lastTransformResponse = result
    } catch (e) {
      console.error('Transform failed:', e)
    }
  }
</script>

<div>
  <h1>useHttp Transform Test</h1>

  <!-- Transform Test -->
  <section id="transform-test">
    <h2>Transform</h2>
    <label>
      Name
      <input type="text" id="transform-name" bind:value={transformTest.name} />
    </label>
    <label>
      Email
      <input type="email" id="transform-email" bind:value={transformTest.email} />
    </label>
    <button onclick={performTransform} id="transform-button">Submit with Transform</button>
    {#if lastTransformResponse}
      <div id="transform-result">
        Transformed Name: {lastTransformResponse.received.transformed_name}
        <br />
        Transformed Email: {lastTransformResponse.received.transformed_email}
        <br />
        Original Name: {lastTransformResponse.received.original_name}
      </div>
    {/if}
    <button onclick={performFailingTransform}>Submit with failing transform</button>
    <p id="transform-error">Error: {transformError}</p>
    <p id="transform-processing">Processing: {transformTest.processing ? 'yes' : 'no'}</p>
    <p id="transform-callbacks">Callbacks: {transformCallbacks.join(', ')}</p>
  </section>
</div>
