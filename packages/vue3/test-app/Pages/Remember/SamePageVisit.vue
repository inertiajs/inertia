<script setup lang="ts">
import { Link, useRemember } from '@inertiajs/vue3'

const form = useRemember({ name: '' }, 'form')
</script>

<template>
  <div>
    <label>
      Full Name
      <input type="text" id="name" v-model="form.name" />
    </label>

    <Link href="/dump/get" class="link">Navigate away</Link>
  </div>
</template>
