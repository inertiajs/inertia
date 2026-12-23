import { http, useHttp } from '@inertiajs/react'
import { useState } from 'react'

interface NestedResponse {
  success: boolean
  received: Record<string, unknown>
}

export default () => {
  const form = useHttp<{ user: { name: string } }, NestedResponse>({ user: { name: 'John' } })
  const [handlerDataType, setHandlerDataType] = useState('')
  const [received, setReceived] = useState('')

  const submit = async () => {
    const response = await form.post('/api/nested')
    setReceived(JSON.stringify(response.received))
  }

  const submitWithHandler = async () => {
    const removeHandler = http.onRequest((config) => {
      setHandlerDataType(typeof config.data)

      if (typeof config.data === 'object') {
        ;(config.data as { user: { name: string } }).user.name = 'Changed by handler'
      }

      return config
    })

    await submit().finally(removeHandler)
  }

  const submitObject = () => {
    form.transform((data) => data)

    return submitWithHandler()
  }

  const submitBigInteger = () => {
    form.transform((data) => ({ ...data, id: 111222333444555666n }))

    return submitWithHandler()
  }

  const submitAndEdit = () => {
    form.transform((data) => data)

    const submission = submit()
    form.setData('user.name', 'Edited after submit')

    return submission
  }

  return (
    <div>
      <h1>useHttp Request Handler Test</h1>

      <button onClick={submitObject}>Submit with handler</button>
      <button onClick={submitBigInteger}>Submit big integer with handler</button>
      <button onClick={submitAndEdit}>Submit and edit</button>

      <p id="form-name">Form name: {form.data.user.name}</p>
      <p id="handler-data-type">Handler data type: {handlerDataType}</p>
      <p id="received">Received: {received}</p>
    </div>
  )
}
