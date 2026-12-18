// This component is used for checking the TypeScript implementation; there is no Playwright test depending on it.
import type { InertiaFormProps } from '@inertiajs/solid'

interface ChildProps {
  form: InertiaFormProps<{
    name: string
    email?: string
  }>
}

export default function Child(props: ChildProps) {
  return (
    <div>
      <p>Name: {props.form.data.name}</p>
      <p>Email: {props.form.data.email}</p>
    </div>
  )
}
