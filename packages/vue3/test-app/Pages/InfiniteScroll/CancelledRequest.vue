<script setup lang="ts">
import { InfiniteScroll, router } from '@inertiajs/vue3'
import { onUnmounted, ref } from 'vue'
import { User, default as UserCard } from './UserCard.vue'

defineProps<{
  users: { data: User[] }
}>()

const blockWithListener = ref(false)
const blockWithOnBefore = ref(false)

const stopListening = router.on('before', () => (blockWithListener.value ? false : undefined))

onUnmounted(stopListening)
</script>

<template>
  <label>
    <input v-model="blockWithListener" type="checkbox" />
    Block with before listener
  </label>
  <label>
    <input v-model="blockWithOnBefore" type="checkbox" />
    Block with onBefore
  </label>

  <InfiniteScroll
    data="users"
    style="display: grid; gap: 20px"
    manual
    :params="{ onBefore: () => (blockWithOnBefore ? false : undefined) }"
  >
    <UserCard v-for="user in users.data" :key="user.id" :user="user" />

    <template #next="{ loading, fetch, hasMore }">
      <p>Has more next items: {{ hasMore }}</p>

      <button @click="fetch">
        {{ loading ? 'Loading next items...' : 'Load next items' }}
      </button>
    </template>
  </InfiniteScroll>
</template>
