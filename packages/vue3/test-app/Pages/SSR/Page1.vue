<script setup lang="ts">
import { Link, usePage } from '@inertiajs/vue3'

defineProps<{
  user: {
    name: string
    email: string
  }
  items: string[]
  count: number
}>()

const page = usePage()
</script>

<template>
  <div>
    <h1 data-testid="ssr-title">SSR Page 1</h1>

    <p data-testid="page-url">URL: {{ page.url }}</p>

    <div data-testid="user-info">
      <p data-testid="user-name">Name: {{ user.name }}</p>
      <p data-testid="user-email">Email: {{ user.email }}</p>
    </div>

    <ul data-testid="items-list">
      <li v-for="item in items" :key="item" data-testid="item">{{ item }}</li>
    </ul>

    <p data-testid="count">Count: {{ count }}</p>

    <Link href="/ssr/page2" data-testid="navigate-link">Navigate to another page</Link>
    <Link href="/ssr/when-mounted" data-testid="to-when-mounted-link">Navigate to WhenMounted page</Link>
    <Link href="/ssr/page2" :data="{ page: 2 }" data-testid="data-link">Navigate with data</Link>
    <Link href="./page2" :data="{ page: 2 }" data-testid="relative-data-link">Navigate relatively with data</Link>
  </div>
</template>
