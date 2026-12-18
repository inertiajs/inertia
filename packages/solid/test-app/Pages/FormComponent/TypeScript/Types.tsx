// This component is used for checking the TypeScript implementation; there is no Playwright test depending on it.
import { Form } from '@inertiajs/solid'

interface UserForm {
  name: string
  email: string
}

export default () => {
  return (
    <div>
      <Form<UserForm>
        method="post"
        action="/form-component/types"
        resetOnSuccess={['name', 'email']}
        resetOnError={['name']}
        onSubmitComplete={({ reset }) => {
          reset('name')
          reset('email')

          // @ts-expect-error - 'invalid_field' should not be a valid key
          reset('invalid_field')
        }}
      >
        {(form) => {
          console.log(form.errors.name, form.errors.email)

          const data = form.getData()
          console.log(data.name, data.email)

          form.clearErrors('name', 'email')

          // @ts-expect-error - 'invalid_field' should not be a valid key
          form.clearErrors('invalid_field')

          return <div>Form content</div>
        }}
      </Form>

      <Form<UserForm> method="post" action="/form-component/types" resetOnSuccess={true} resetOnError={false}>
        {() => <div>Boolean reset</div>}
      </Form>

      <Form<UserForm>
        method="post"
        action="/form-component/types"
        // @ts-expect-error - 'invalid_field' should not be a valid key
        resetOnSuccess={['invalid_field']}
        // @ts-expect-error - 'another_invalid' should not be a valid key
        resetOnError={['another_invalid']}
      >
        {() => <div>Invalid fields</div>}
      </Form>
    </div>
  )
}
