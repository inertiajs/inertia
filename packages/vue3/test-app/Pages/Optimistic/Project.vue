<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3'

interface Item {
  id: number
  name: string
  completed: boolean
}

defineProps<{
  project: { id: number; name: string }
  items: Item[]
}>()

const toggle = (item: Item, error = false) => {
  router
    .optimistic<{ items: Item[] }>((props) => ({
      items: props.items.map((i) => (i.id === item.id ? { ...i, completed: !i.completed } : i)),
    }))
    .patch(`/optimistic/projects/items/${item.id}?error=${error ? '1' : '0'}`)
}
</script>

<template>
  <div>
    <h1>{{ project.name }}</h1>

    <div v-for="item in items" :key="item.id" class="item">
      <span class="item-name">{{ item.name }}</span>
      <span class="item-status">{{ item.completed ? 'Completed' : 'Open' }}</span>
      <button class="toggle-btn" @click="toggle(item)">Toggle</button>
      <button class="toggle-error-btn" @click="toggle(item, true)">Toggle (Error)</button>
    </div>

    <Link href="/optimistic/projects/1">Project 1</Link>
    <Link href="/optimistic/projects/2">Project 2</Link>
  </div>
</template>
