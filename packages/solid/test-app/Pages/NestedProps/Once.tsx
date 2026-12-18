import { router, usePage } from '@inertiajs/solid'

export default () => {
  const page = usePage<{
    config: {
      locale?: string
      timezone: string
    }
  }>()

  return (
    <>
      <p id="locale">Locale: {page.props.config.locale}</p>
      <p id="timezone">Timezone: {page.props.config.timezone}</p>
      <button onClick={() => router.reload()}>Reload</button>
      <button onClick={() => router.reload({ only: ['config'] })}>Reload only config</button>
    </>
  )
}
