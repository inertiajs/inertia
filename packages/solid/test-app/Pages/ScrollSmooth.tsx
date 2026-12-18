import { Link } from '@inertiajs/solid'
import { onSettled, Show } from 'solid-js'

export default (props: { page: 'long' | 'short' }) => {
  onSettled(() => {
    document.documentElement.style.scrollBehavior = 'smooth'
    return () => {
      document.documentElement.style.scrollBehavior = ''
    }
  })

  return (
    <div>
      <h1>{props.page === 'long' ? 'Long Page' : 'Short Page'}</h1>

      <div style={{ height: props.page === 'long' ? '2000px' : '100px' }}></div>

      <Show when={props.page === 'long'} fallback={<Link href="/scroll-smooth/long">Go to Long Page</Link>}>
        <Link href="/scroll-smooth/short">Go to Short Page</Link>
      </Show>
    </div>
  )
}
