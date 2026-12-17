<script setup lang="ts">
import { Form } from '@inertiajs/vue3'
import { useTemplateRef } from 'vue'

const switchInput = useTemplateRef<HTMLInputElement>('switchInput')

// Mimics how Radix and Zag update a hidden checkbox and dispatch a plain click event
const toggleSwitch = () => {
  const input = switchInput.value!
  const setChecked = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'checked')!.set!

  setChecked.call(input, !input.checked)
  input.dispatchEvent(new Event('click', { bubbles: true }))
}
</script>

<template>
  <Form action="/dump/post" method="post" v-slot="{ isDirty }">
    <h1>Synthetic Click</h1>

    <div>Form is <span v-if="isDirty">dirty</span><span v-else>clean</span></div>

    <button type="button" @click="toggleSwitch">Toggle switch</button>
    <input ref="switchInput" type="checkbox" name="switch" id="switch" aria-hidden="true" hidden />

    <label>
      <input type="checkbox" name="newsletter" id="newsletter" />
      Newsletter
    </label>
  </Form>
</template>
