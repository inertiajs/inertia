import { Head } from '@inertiajs/solid'

export default () => {
  return (
    <>
      <Head title="Test Head Component">
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <h1 style={{ 'font-size': '40px' }}>Head Component</h1>
    </>
  )
}
