import { Form } from '@inertiajs/solid'
import { createSignal, Show } from 'solid-js'

export default (props: { cancelOnUnmount: boolean }) => {
  const [events, setEvents] = createSignal<string[]>([])
  const [showModal, setShowModal] = createSignal(true)
  const [closeOnSuccess, setCloseOnSuccess] = createSignal(false)

  function log(eventName: string) {
    setEvents((previousEvents) => [...previousEvents, eventName])
  }

  return (
    <div>
      <h1>Form Unmount Cancel</h1>

      <div>
        Events: <span id="events">{events().join(',')}</span>
      </div>

      <Show when={showModal()}>
        <Form
          action={`/form-component/unmount-cancel/${props.cancelOnUnmount ? 'yes' : 'no'}`}
          method="post"
          cancelOnUnmount={props.cancelOnUnmount}
          onBefore={() => log('onBefore')}
          onStart={() => log('onStart')}
          onFinish={() => log('onFinish')}
          onCancel={() => log('onCancel')}
          onCancelToken={() => log('onCancelToken')}
          onSuccess={async () => {
            log('onSuccess')

            if (closeOnSuccess()) {
              setShowModal(false)

              await new Promise((resolve) => setTimeout(resolve, 50))
            }
          }}
        >
          <input type="text" name="name" value="John" />

          <button type="submit">Submit</button>
        </Form>
      </Show>

      <button type="button" onClick={() => setShowModal(false)}>
        Close Modal
      </button>
      <button type="button" onClick={() => setCloseOnSuccess(true)}>
        Close On Success
      </button>
    </div>
  )
}
