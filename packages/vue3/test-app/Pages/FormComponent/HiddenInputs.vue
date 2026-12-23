<script setup lang="ts">
import { Form } from '@inertiajs/vue3'
import { ref } from 'vue'

const token = ref('abc123')
const showOption = ref(false)
</script>

<template>
  <Form action="/dump/post" method="post" v-slot="{ isDirty }">
    <h1>Hidden Inputs</h1>

    <div>Form is <span v-if="isDirty">dirty</span><span v-else>clean</span></div>

    <input type="hidden" name="token" id="token" :value="token" />

    <span v-if="showOption">
      <input type="hidden" name="options[]" value="extra" />
    </span>

    <button type="button" @click="token = token === 'abc123' ? 'def456' : 'abc123'">Toggle token</button>
    <button type="button" @click="showOption = !showOption">Toggle option</button>
  </Form>
</template>
