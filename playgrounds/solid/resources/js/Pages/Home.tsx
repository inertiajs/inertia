import { Head, Link } from '@inertiajs/solid'

const Home = () => {
  return (
    <>
      <Head title="Home" />
      <h1 class="text-3xl">Home</h1>
      <p class="mt-6">
        <Link href="/article#far-down" class="text-blue-700 underline">
          Link to bottom of article page
        </Link>
      </p>
    </>
  )
}

export default Home
