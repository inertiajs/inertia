import { Link } from '@inertiajs/solid'
import { createSignal } from 'solid-js'

export default () => {
  const [name, setName] = createSignal('')
  const [remember, setRemember] = createSignal(false)
  const [untracked, setUntracked] = createSignal('')

  return (
    <div>
      <label>
        Full Name
        <input type="text" id="name" name="full_name" value={name()} onInput={(e) => setName(e.currentTarget.value)} />
      </label>
      <label>
        Remember Me
        <input
          type="checkbox"
          id="remember"
          name="remember"
          checked={remember()}
          onChange={(e) => setRemember(e.currentTarget.checked)}
        />
      </label>
      <label>
        Untracked
        <input
          type="text"
          id="untracked"
          name="untracked"
          value={untracked()}
          onInput={(e) => setUntracked(e.currentTarget.value)}
        />
      </label>

      <Link href="/dump/get" class="link">
        Navigate away
      </Link>
    </div>
  )
}
