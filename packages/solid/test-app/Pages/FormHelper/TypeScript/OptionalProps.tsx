// This component is used for checking the TypeScript implementation; there is no Playwright test depending on it.
import { useForm } from '@inertiajs/solid'

interface LoginData {
  username: string
  password: string
  remember: boolean
}

export default function OptionalProps(props: { user?: { username: string } }) {
  useForm<LoginData>(() => ({
    username: props.user?.username ?? '',
    password: '',
    remember: true,
  }))
}
