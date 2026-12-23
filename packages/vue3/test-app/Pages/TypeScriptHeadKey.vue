<!-- @strictTemplates true -->
<script setup lang="ts">
// This component is used for checking the TypeScript implementation; there is no Playwright test depending on it.
import { Head } from '@inertiajs/vue3'

const description = 'Page description'
</script>

<template>
  <Head>
    <meta head-key="description" name="description" :content="description" />
    <link :head-key="`icon-${description.length}`" rel="icon" href="/favicon.svg" />
    <meta :head-key="1" name="author" content="Inertia" />

    <!-- @vue-expect-error - 'head-key' should be string or number, not boolean -->
    <meta :head-key="true" name="robots" content="noindex" />

    <!-- @vue-expect-error - 'head-keys' does not exist on HTML elements -->
    <meta head-keys="keywords" name="keywords" content="Inertia" />
  </Head>
</template>
