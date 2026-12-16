<script setup lang="ts">
import { Deferred } from '@inertiajs/vue3'

defineProps<{ comments?: string }>()
</script>

<template>
  <div id="page-url">{{ $page.url }}</div>

  <Deferred data="comments">
    <template #fallback>
      <div>Loading comments...</div>
    </template>
    <div>{{ comments }}</div>
  </Deferred>
</template>
