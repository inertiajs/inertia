import { Form } from '@inertiajs/react'
import { useState } from 'react'

export default () => {
  const [token, setToken] = useState('abc123')
  const [showOption, setShowOption] = useState(false)

  return (
    <Form action="/dump/post" method="post">
      {({ isDirty }) => (
        <>
          <h1>Hidden Inputs</h1>

          <div>
            Form is <span>{isDirty ? 'dirty' : 'clean'}</span>
          </div>

          <input type="hidden" name="token" id="token" value={token} />

          {showOption && (
            <span>
              <input type="hidden" name="options[]" value="extra" />
            </span>
          )}

          <button type="button" onClick={() => setToken(token === 'abc123' ? 'def456' : 'abc123')}>
            Toggle token
          </button>
          <button type="button" onClick={() => setShowOption(!showOption)}>
            Toggle option
          </button>
        </>
      )}
    </Form>
  )
}
