<script lang="ts">
  import { Link, router } from '@inertiajs/svelte'

  interface Item {
    id: number
    name: string
    completed: boolean
  }

  interface Props {
    project: { id: number; name: string }
    items: Item[]
  }

  let { project, items }: Props = $props()

  const toggle = (item: Item, error = false) => {
    router
      .optimistic<{ items: Item[] }>((props) => ({
        items: props.items.map((i) => (i.id === item.id ? { ...i, completed: !i.completed } : i)),
      }))
      .patch(`/optimistic/projects/items/${item.id}?error=${error ? '1' : '0'}`)
  }
</script>

<div>
  <h1>{project.name}</h1>

  {#each items as item (item.id)}
    <div class="item">
      <span class="item-name">{item.name}</span>
      <span class="item-status">{item.completed ? 'Completed' : 'Open'}</span>
      <button class="toggle-btn" onclick={() => toggle(item)}>Toggle</button>
      <button class="toggle-error-btn" onclick={() => toggle(item, true)}>Toggle (Error)</button>
    </div>
  {/each}

  <Link href="/optimistic/projects/1">Project 1</Link>
  <Link href="/optimistic/projects/2">Project 2</Link>
</div>
