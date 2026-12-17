<script setup lang="ts">
import { Head } from '@inertiajs/vue3'

defineProps<{ titleSuffix: string }>()
</script>

<template>
  <Head title="Tom & Jerry's" />

  <h1>Title Callback Encoding</h1>

  <p>Title suffix: {{ titleSuffix }}</p>
</template>
