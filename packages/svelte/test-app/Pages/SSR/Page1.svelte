<script lang="ts">
  import { inertia, Link, usePage } from '@inertiajs/svelte'

  interface Props {
    user: { name: string; email: string }
    items: string[]
    count: number
  }

  let { user, items, count }: Props = $props()

  const page = usePage()
</script>

<div>
  <h1 data-testid="ssr-title">SSR Page 1</h1>

  <p data-testid="page-url">URL: {page.url}</p>

  <div data-testid="user-info">
    <p data-testid="user-name">Name: {user.name}</p>
    <p data-testid="user-email">Email: {user.email}</p>
  </div>

  <ul data-testid="items-list">
    {#each items as item (item)}
      <li data-testid="item">{item}</li>
    {/each}
  </ul>

  <p data-testid="count">Count: {count}</p>

  <a href="/ssr/page2" use:inertia data-testid="navigate-link">Navigate to another page</a>
  <a href="/ssr/when-mounted" use:inertia data-testid="to-when-mounted-link">Navigate to WhenMounted page</a>
  <Link href="/ssr/page2" data={{ page: 2 }} data-testid="data-link">Navigate with data</Link>
  <Link href="./page2" data={{ page: 2 }} data-testid="relative-data-link">Navigate relatively with data</Link>
</div>
