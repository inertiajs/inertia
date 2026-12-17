<script lang="ts">
  import { Link } from '@inertiajs/svelte'

  interface Props {
    project: { id: number; name: string }
    items: { id: number; name: string; completed: boolean }[]
  }

  let { project, items }: Props = $props()
</script>

<div>
  <h1>{project.name}</h1>

  {#each items as item (item.id)}
    <div class="item">
      <span class="item-name">{item.name}</span>
      <span class="item-status">{item.completed ? 'Completed' : 'Open'}</span>
    </div>
  {/each}

  <Link href="/optimistic/projects/1">Project 1</Link>
  <Link href="/optimistic/projects/2">Project 2</Link>
</div>
