<script lang="ts">
  import { InfiniteScroll, router } from '@inertiajs/svelte'
  import { onMount } from 'svelte'
  import UserCard, { type User } from './UserCard.svelte'

  interface Props {
    users: { data: User[] }
  }

  let { users }: Props = $props()

  let blockWithListener = $state(false)
  let blockWithOnBefore = $state(false)

  onMount(() => router.on('before', () => (blockWithListener ? false : undefined)))
</script>

<label>
  <input type="checkbox" bind:checked={blockWithListener} />
  Block with before listener
</label>
<label>
  <input type="checkbox" bind:checked={blockWithOnBefore} />
  Block with onBefore
</label>

<InfiniteScroll
  data="users"
  style="display: grid; gap: 20px"
  manual
  params={{ onBefore: () => (blockWithOnBefore ? false : undefined) }}
>
  {#each users.data as user (user.id)}
    <UserCard {user} />
  {/each}

  {#snippet next({ hasMore, loading, fetch })}
    <div>
      <p>Has more next items: {hasMore}</p>
      <button onclick={fetch}>
        {loading ? 'Loading next items...' : 'Load next items'}
      </button>
    </div>
  {/snippet}
</InfiniteScroll>
