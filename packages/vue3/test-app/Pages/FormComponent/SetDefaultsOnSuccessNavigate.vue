<script setup lang="ts">
import { Form } from '@inertiajs/vue3'
</script>

<template>
  <div>
    <h1>Set Defaults On Success Navigate</h1>

    <Form action="/redirect" method="post" set-defaults-on-success>
      <input type="text" name="name" id="name" value="John" />
      <button type="submit">Submit</button>
    </Form>
  </div>
</template>
