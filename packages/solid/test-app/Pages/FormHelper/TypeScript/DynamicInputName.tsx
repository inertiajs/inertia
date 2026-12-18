// This component is used for checking the TypeScript implementation; there is no Playwright test depending on it.
import { useForm } from '@inertiajs/solid'
import type { JSX } from '@solidjs/web'

interface ClientForm {
  name: string
  [key: string]: any // eslint-disable-line @typescript-eslint/no-explicit-any
}

export default function DynamicInputName() {
  const form = useForm<ClientForm>({
    name: '',
  })

  const handleInput: JSX.EventHandler<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, InputEvent> = (e) => {
    const { name, value } = e.currentTarget as HTMLInputElement
    form.setData(name, value)
  }

  return <input name="name" type="text" value={form.data.name} onInput={handleInput} />
}
