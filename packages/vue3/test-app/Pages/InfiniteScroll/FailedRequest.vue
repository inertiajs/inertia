<script setup lang="ts">
import { InfiniteScroll } from '@inertiajs/vue3'
import { User } from './UserCard.vue'

defineProps<{
  users: { data: User[] }
}>()
</script>

<template>
  <InfiniteScroll data="users" items-element="tbody">
    <template #previous="{ loading, failed, fetch }">
      <p v-if="loading">Loading previous users...</p>
      <template v-else-if="failed">
        <p>Failed to load previous users.</p>
        <button @click="fetch">Retry previous</button>
      </template>
    </template>

    <template #default="{ failedNext }">
      <p>Next page failed: {{ failedNext }}</p>

      <table style="width: 100%; border-collapse: collapse">
        <tbody>
          <tr v-for="user in users.data" :key="user.id" :data-user-id="user.id">
            <td style="padding: 10px; border: 1px solid #ccc">{{ user.id }}</td>
            <td style="padding: 10px; border: 1px solid #ccc">{{ user.name }}</td>
          </tr>
        </tbody>
      </table>
    </template>

    <template #next="{ loading, failed, fetch }">
      <p v-if="loading">Loading next users...</p>
      <template v-else-if="failed">
        <p>Failed to load next users.</p>
        <button @click="fetch">Retry next</button>
      </template>
    </template>
  </InfiniteScroll>
</template>
