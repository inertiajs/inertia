<script lang="ts">
  import { inertia, useRemember } from '@inertiajs/svelte'

  const form = useRemember({ name: '' }, 'form')
</script>

<div>
  <label>
    Full Name
    <input type="text" id="name" bind:value={form.name} />
  </label>

  <a href="/dump/get" use:inertia class="link">Navigate away</a>
</div>
