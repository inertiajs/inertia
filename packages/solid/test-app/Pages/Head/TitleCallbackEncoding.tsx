import { Head } from '@inertiajs/solid'

export default (props: { titleSuffix: string }) => {
  return (
    <>
      <Head title="Tom & Jerry's" />

      <h1>Title Callback Encoding</h1>

      <p>Title suffix: {props.titleSuffix}</p>
    </>
  )
}
