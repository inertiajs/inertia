<script setup lang="ts">
import { useHttp } from '@inertiajs/vue3'
import { ref } from 'vue'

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

const lastTransformResponse = ref<TransformResponse | null>(null)

const transformError = ref('')
const transformCallbacks = ref<string[]>([])

const performFailingTransform = async () => {
  transformTest.transform(() => {
    throw new Error('Transform failed')
  })

  await transformTest
    .post('/api/transform', {
      onNetworkError: () => {
        transformCallbacks.value.push('onNetworkError')
      },
      onFinish: () => {
        transformCallbacks.value.push('onFinish')
      },
    })
    .catch((error: Error) => {
      transformError.value = error.message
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
    lastTransformResponse.value = result
  } catch (e) {
    console.error('Transform failed:', e)
  }
}
</script>

<template>
  <div>
    <h1>useHttp Transform Test</h1>

    <!-- Transform Test -->
    <section id="transform-test">
      <h2>Transform</h2>
      <label>
        Name
        <input type="text" id="transform-name" v-model="transformTest.name" />
      </label>
      <label>
        Email
        <input type="email" id="transform-email" v-model="transformTest.email" />
      </label>
      <button @click="performTransform" id="transform-button">Submit with Transform</button>
      <div v-if="lastTransformResponse" id="transform-result">
        Transformed Name: {{ lastTransformResponse.received.transformed_name }}
        <br />
        Transformed Email: {{ lastTransformResponse.received.transformed_email }}
        <br />
        Original Name: {{ lastTransformResponse.received.original_name }}
      </div>
      <button @click="performFailingTransform">Submit with failing transform</button>
      <p id="transform-error">Error: {{ transformError }}</p>
      <p id="transform-processing">Processing: {{ transformTest.processing ? 'yes' : 'no' }}</p>
      <p id="transform-callbacks">Callbacks: {{ transformCallbacks.join(', ') }}</p>
    </section>
  </div>
</template>
