import { Link } from '@inertiajs/solid'
import type { JSX } from '@solidjs/web'
import PageLayout from '@/Layouts/PageLayout'

const WithOwnLayout = () => {
  return (
    <div>
      <span id="text">DefaultLayout/WithOwnLayout</span>
      <Link href="/default-layout">Back to Index</Link>
    </div>
  )
}

WithOwnLayout.layout = (page: () => JSX.Element) => <PageLayout>{page()}</PageLayout>

export default WithOwnLayout
