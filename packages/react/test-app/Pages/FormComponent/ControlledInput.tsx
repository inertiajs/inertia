import { Form } from '@inertiajs/react'
import { useState } from 'react'

export default () => {
  const [country, setCountry] = useState('')

  return (
    <Form action="/dump/post" method="post">
      {({ isDirty }) => (
        <>
          <h1>Controlled Input</h1>

          <div>
            Form is <span>{isDirty ? 'dirty' : 'clean'}</span>
          </div>

          {/* Mimics how MUI and Base UI selects submit their value */}
          <input
            name="country"
            id="country"
            value={country}
            onChange={() => {}}
            aria-hidden="true"
            tabIndex={-1}
            style={{ position: 'absolute', opacity: 0, pointerEvents: 'none' }}
          />

          <button type="button" onClick={() => setCountry('nl')}>
            Select Netherlands
          </button>
          <button type="button" onClick={() => setCountry('')}>
            Clear country
          </button>
        </>
      )}
    </Form>
  )
}
