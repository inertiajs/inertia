import { Link, useForm } from '@inertiajs/solid'

export default (props: { randomValue: number }) => {
  const form = useForm({})

  const submitToSame = () => {
    form.post('/prefetch/form')
  }

  const submitToOther = () => {
    form.post('/prefetch/redirect-back')
  }

  return (
    <div>
      <p>
        Random Value: <span class="random-value">{props.randomValue}</span>
      </p>
      <button onClick={submitToSame}>Submit to Same URL</button>
      <button onClick={submitToOther}>Submit to Other URL</button>
      <Link href="/prefetch/test-page">Back to Test Page</Link>
    </div>
  )
}
