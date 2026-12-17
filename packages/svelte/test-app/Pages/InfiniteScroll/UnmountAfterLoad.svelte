<script lang="ts">
  import type { InfiniteScrollRef } from '@inertiajs/core'
  import { InfiniteScroll } from '@inertiajs/svelte'
  import UserCard, { type User } from './UserCard.svelte'

  interface Props {
    users: { data: User[] }
  }

  let { users }: Props = $props()
  let infRef: InfiniteScrollRef | null = $state(null)
  let show = $state(true)

  function loadNextAndUnmount() {
    infRef?.fetchNext({
      onFinish: () => {
        show = false
      },
    })
  }
</script>

<div>
  <button onclick={loadNextAndUnmount}>Load Next and Unmount</button>
  <p id="status">Mounted: {show}</p>

  {#if show}
    <InfiniteScroll data="users" style="display: grid; gap: 20px" manual bind:this={infRef}>
      {#each users.data as user (user.id)}
        <UserCard {user} />
      {/each}
    </InfiniteScroll>
  {/if}
</div>
