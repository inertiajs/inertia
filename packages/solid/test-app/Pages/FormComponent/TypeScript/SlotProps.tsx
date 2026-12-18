// This component is used for checking the TypeScript implementation; there is no Playwright test depending on it.
import { Form } from '@inertiajs/solid'
import { Show } from 'solid-js'

interface UserForm {
  name: string
  email: string
}

export default () => {
  return (
    <Form<UserForm> action="/users" method="post">
      {(form) => {
        const nameError = () => form.errors.name
        const emailError = () => form.errors.email

        // @ts-expect-error - 'invalid_field' should not be a valid key
        console.log(form.errors.invalid_field)

        const data: UserForm = form.getData()
        console.log(data.name, data.email)

        form.clearErrors('name')
        form.clearErrors('email')
        form.clearErrors('name', 'email')

        // @ts-expect-error - 'invalid_field' should not be a valid key
        form.clearErrors('invalid_field')

        form.reset('name')
        form.reset('email')

        // @ts-expect-error - 'invalid_field' should not be a valid key
        form.reset('invalid_field')

        form.setError('name', 'Name is required')
        form.setError('email', 'Email is invalid')
        form.setError({ name: 'Name is required', email: 'Email is invalid' })

        // @ts-expect-error - 'invalid_field' should not be a valid key
        form.setError('invalid_field', 'Error')
        // @ts-expect-error - 'invalid_field' should not be a valid key
        form.setError({ invalid_field: 'Error' })

        form.valid('name')
        // @ts-expect-error - 'invalid_field' should not be a valid key
        form.valid('invalid_field')

        form.invalid('email')
        // @ts-expect-error - 'invalid_field' should not be a valid key
        form.invalid('invalid_field')

        return (
          <div>
            <input name="name" />
            <Show when={nameError()}>
              <span>{nameError()}</span>
            </Show>
            <input name="email" />
            <Show when={emailError()}>
              <span>{emailError()}</span>
            </Show>
            <button type="submit">Submit</button>
          </div>
        )
      }}
    </Form>
  )
}
