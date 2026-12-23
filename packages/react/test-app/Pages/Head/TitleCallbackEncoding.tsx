import { Head } from '@inertiajs/react'

export default ({ titleSuffix }: { titleSuffix: string }) => {
  return (
    <>
      <Head title="Tom & Jerry's" />

      <h1>Title Callback Encoding</h1>

      <p>Title suffix: {titleSuffix}</p>
    </>
  )
}
