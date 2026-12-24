<!-- This component is used for checking the TypeScript implementation; there is no Playwright test depending on it. -->
<script setup lang="ts">
import { InfiniteScroll } from '@inertiajs/vue3'
import { useTemplateRef } from 'vue'

const infiniteScroll = useTemplateRef('infiniteScroll')

const loadNext = () => {
  if (infiniteScroll.value?.hasNext()) {
    infiniteScroll.value.fetchNext()
  }

  // @ts-expect-error - 'invalidMethod' should not exist on the ref
  infiniteScroll.value?.invalidMethod()
}
</script>

<template>
  <InfiniteScroll ref="infiniteScroll" data="users">
    <div />
  </InfiniteScroll>

  <button @click="loadNext">Load next</button>
</template>
