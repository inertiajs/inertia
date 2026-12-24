<!-- This component is used for checking the TypeScript implementation; there is no Playwright test depending on it. -->
<script setup lang="ts">
import { createForm, Form } from '@inertiajs/vue3'
import { useTemplateRef } from 'vue'

interface UserForm {
  name: string
  email: string
}

const TypedForm = createForm<UserForm>()

const form = useTemplateRef('form')
const typedForm = useTemplateRef('typedForm')

const submit = () => {
  form.value?.submit()
  typedForm.value?.reset('email')

  // @ts-expect-error - 'invalid_field' should not be a valid key
  typedForm.value?.reset('invalid_field')

  // @ts-expect-error - 'invalidMethod' should not exist on the ref
  form.value?.invalidMethod()
}
</script>

<template>
  <Form ref="form" action="/users" method="post">
    <input name="name" />
  </Form>

  <TypedForm ref="typedForm" action="/users" method="post">
    <input name="name" />
    <input name="email" />
  </TypedForm>

  <button @click="submit">Submit</button>
</template>
