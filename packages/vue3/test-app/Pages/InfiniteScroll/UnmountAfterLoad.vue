<script setup lang="ts">
import { InfiniteScroll } from '@inertiajs/vue3'
import { ref } from 'vue'
import { User, default as UserCard } from './UserCard.vue'

defineProps<{
  users: { data: User[] }
}>()

const infRef = ref()
const show = ref(true)

function loadNextAndUnmount() {
  infRef.value.fetchNext({
    onFinish: () => {
      show.value = false
    },
  })
}
</script>

<template>
  <div>
    <button @click="loadNextAndUnmount">Load Next and Unmount</button>
    <p id="status">Mounted: {{ show }}</p>

    <InfiniteScroll v-if="show" ref="infRef" data="users" style="display: grid; gap: 20px" manual>
      <UserCard v-for="user in users.data" :key="user.id" :user="user" />
    </InfiniteScroll>
  </div>
</template>
