<script lang="ts">
  import { Form } from '@inertiajs/svelte'

  let token = $state('abc123')
  let showOption = $state(false)
</script>

<Form action="/dump/post" method="post">
  {#snippet children({ isDirty })}
    <h1>Hidden Inputs</h1>

    <div>
      Form is <span>{isDirty ? 'dirty' : 'clean'}</span>
    </div>

    <input type="hidden" name="token" id="token" value={token} />

    {#if showOption}
      <span>
        <input type="hidden" name="options[]" value="extra" />
      </span>
    {/if}

    <button type="button" onclick={() => (token = token === 'abc123' ? 'def456' : 'abc123')}>Toggle token</button>
    <button type="button" onclick={() => (showOption = !showOption)}>Toggle option</button>
  {/snippet}
</Form>
