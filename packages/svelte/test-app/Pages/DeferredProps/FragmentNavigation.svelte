<script lang="ts">
  import { Deferred, page } from '@inertiajs/svelte'

  let { comments }: { comments?: string } = $props()
</script>

<div id="page-url">{page.url}</div>

<Deferred data="comments">
  {#snippet fallback()}
    <div>Loading comments...</div>
  {/snippet}
  <div>{comments}</div>
</Deferred>
