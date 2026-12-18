import { useRemember } from '@inertiajs/solid'
import type { JSX } from '@solidjs/web'
import { createSignal } from 'solid-js'

export default (props: JSX.HTMLAttributes<HTMLDivElement>) => {
  const [untracked, setUntracked] = createSignal('')
  const [data, setData] = useRemember({ name: '', remember: false }, 'Example/ComponentA')

  return (
    <div {...props}>
      <span>This component uses a string 'key' for the remember functionality.</span>
      <label>
        Full Name
        <input
          type="text"
          class="a-name"
          name="full_name"
          value={data().name}
          onInput={(e) => setData({ ...data(), name: e.currentTarget.value })}
        />
      </label>
      <label>
        Remember Me
        <input
          type="checkbox"
          class="a-remember"
          name="remember"
          checked={data().remember}
          onChange={(e) => setData({ ...data(), remember: e.currentTarget.checked })}
        />
      </label>
      <label>
        Remember Me
        <input
          type="text"
          class="a-untracked"
          name="untracked"
          value={untracked()}
          onInput={(e) => setUntracked(e.currentTarget.value)}
        />
      </label>
    </div>
  )
}
