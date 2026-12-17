<script setup lang="ts">
import { Link } from '@inertiajs/vue3'

defineProps<{
  project: { id: number; name: string }
  items: { id: number; name: string; completed: boolean }[]
}>()
</script>

<template>
  <div>
    <h1>{{ project.name }}</h1>

    <div v-for="item in items" :key="item.id" class="item">
      <span class="item-name">{{ item.name }}</span>
      <span class="item-status">{{ item.completed ? 'Completed' : 'Open' }}</span>
    </div>

    <Link href="/optimistic/projects/1">Project 1</Link>
    <Link href="/optimistic/projects/2">Project 2</Link>
  </div>
</template>
