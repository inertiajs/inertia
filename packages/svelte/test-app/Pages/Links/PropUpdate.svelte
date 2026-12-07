<script lang="ts">
  import { inertia, Link } from '@inertiajs/svelte'

  let href = $state('/sleep')

  const changeUrl = () => {
    href = '/something-else'
  }
</script>

<div>
  <button onclick={changeUrl}>Change URL</button>
  <Link {href} class="get">The Link</Link>
  <a {href} use:inertia>Action with href attribute</a>
  <a use:inertia={{ href }}>Action with href param</a>
</div>
