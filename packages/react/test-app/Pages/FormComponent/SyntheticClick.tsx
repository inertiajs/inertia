import { Form } from '@inertiajs/react'
import { useRef } from 'react'

export default () => {
  const switchInput = useRef<HTMLInputElement>(null)

  // Mimics how Radix and Zag update a hidden checkbox and dispatch a plain click event
  const toggleSwitch = () => {
    const input = switchInput.current!
    const setChecked = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'checked')!.set!

    setChecked.call(input, !input.checked)
    input.dispatchEvent(new Event('click', { bubbles: true }))
  }

  return (
    <Form action="/dump/post" method="post">
      {({ isDirty }) => (
        <>
          <h1>Synthetic Click</h1>

          <div>
            Form is <span>{isDirty ? 'dirty' : 'clean'}</span>
          </div>

          <button type="button" onClick={toggleSwitch}>
            Toggle switch
          </button>
          <input ref={switchInput} type="checkbox" name="switch" id="switch" aria-hidden="true" hidden />

          <label>
            <input type="checkbox" name="newsletter" id="newsletter" />
            Newsletter
          </label>
        </>
      )}
    </Form>
  )
}
