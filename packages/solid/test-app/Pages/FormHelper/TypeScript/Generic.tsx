// This component is used for checking the TypeScript implementation; there is no Playwright test depending on it.
import type { FormDataConvertible } from '@inertiajs/core'
import type { InertiaFormProps } from '@inertiajs/solid'

interface GenericProps<TFormData extends Record<string, FormDataConvertible>> {
  form: InertiaFormProps<TFormData>
}

export default function Generic<TFormData extends Record<string, FormDataConvertible>>(props: GenericProps<TFormData>) {
  console.log(props.form)
  return <div>{/* Generic form component */}</div>
}
