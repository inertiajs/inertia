import { Form } from '@inertiajs/solid'
import { createSignal, Show } from 'solid-js'

export default function UnmountRace() {
  const [show, setShow] = createSignal(true)

  return (
    <div>
      <h1>Form Unmount Race</h1>

      <Show when={show()}>
        <Form action="/dump/post" method="post">
          <input type="text" name="name" id="name" value="John" />
        </Form>
      </Show>

      <button id="hide" onClick={() => setShow(false)}>
        Hide Form
      </button>
    </div>
  )
}
