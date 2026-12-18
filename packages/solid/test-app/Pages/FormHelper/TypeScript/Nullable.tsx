// This component is used for checking the TypeScript implementation; there is no Playwright test depending on it.
import { useForm } from '@inertiajs/solid'

export default function Nullable() {
  useForm<{ object: { x: number } | null }>({
    object: null,
  })

  useForm<{ object: { x: number } | null }>({
    object: { x: 1 },
  })

  return <div></div>
}
