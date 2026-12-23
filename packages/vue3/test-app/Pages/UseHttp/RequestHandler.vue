<script setup lang="ts">
import { http, useHttp } from '@inertiajs/vue3'
import { ref } from 'vue'

interface NestedResponse {
  success: boolean
  received: Record<string, unknown>
}

const form = useHttp<{ user: { name: string } }, NestedResponse>({ user: { name: 'John' } })
const handlerDataType = ref('')
const received = ref('')

const submit = async () => {
  const response = await form.post('/api/nested')
  received.value = JSON.stringify(response.received)
}

const submitWithHandler = async () => {
  const removeHandler = http.onRequest((config) => {
    handlerDataType.value = typeof config.data

    if (typeof config.data === 'object') {
      ;(config.data as { user: { name: string } }).user.name = 'Changed by handler'
    }

    return config
  })

  await submit().finally(removeHandler)
}

const submitObject = () => {
  form.transform((data) => data)

  return submitWithHandler()
}

const submitBigInteger = () => {
  form.transform((data) => ({ ...data, id: 111222333444555666n }))

  return submitWithHandler()
}

const submitAndEdit = () => {
  form.transform((data) => data)

  const submission = submit()
  form.user.name = 'Edited after submit'

  return submission
}
</script>

<template>
  <div>
    <h1>useHttp Request Handler Test</h1>

    <button @click="submitObject">Submit with handler</button>
    <button @click="submitBigInteger">Submit big integer with handler</button>
    <button @click="submitAndEdit">Submit and edit</button>

    <p id="form-name">Form name: {{ form.user.name }}</p>
    <p id="handler-data-type">Handler data type: {{ handlerDataType }}</p>
    <p id="received">Received: {{ received }}</p>
  </div>
</template>
