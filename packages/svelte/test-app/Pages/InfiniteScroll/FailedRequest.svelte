<script lang="ts">
  import { InfiniteScroll } from '@inertiajs/svelte'
  import { type User } from './UserCard.svelte'

  interface Props {
    users: { data: User[] }
  }

  let { users }: Props = $props()
</script>

<InfiniteScroll data="users" itemsElement="tbody">
  {#snippet previous({ loading, failed, fetch })}
    {#if loading}
      <p>Loading previous users...</p>
    {:else if failed}
      <p>Failed to load previous users.</p>
      <button onclick={fetch}>Retry previous</button>
    {/if}
  {/snippet}

  {#snippet children({ failedNext })}
    <p>Next page failed: {failedNext}</p>

    <table style="width: 100%; border-collapse: collapse">
      <tbody>
        {#each users.data as user (user.id)}
          <tr data-user-id={user.id}>
            <td style="padding: 10px; border: 1px solid #ccc">{user.id}</td>
            <td style="padding: 10px; border: 1px solid #ccc">{user.name}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/snippet}

  {#snippet next({ loading, failed, fetch })}
    {#if loading}
      <p>Loading next users...</p>
    {:else if failed}
      <p>Failed to load next users.</p>
      <button onclick={fetch}>Retry next</button>
    {/if}
  {/snippet}
</InfiniteScroll>
