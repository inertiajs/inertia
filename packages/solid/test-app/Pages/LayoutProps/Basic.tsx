import { Link, setLayoutProps } from '@inertiajs/solid'
import { createEffect, createSignal } from 'solid-js'
import AppLayout from '../../Layouts/AppLayout'

const Basic = () => {
  const [sidebarVisible, setSidebarVisible] = createSignal(true)

  createEffect(
    () => sidebarVisible(),
    (visible) => {
      setLayoutProps({
        showSidebar: visible,
      })
    },
  )

  return (
    <div>
      <h2>Basic Layout Props Page</h2>
      <p>This page demonstrates setting layout props dynamically.</p>

      <div>
        <button type="button" onClick={() => setSidebarVisible((v) => !v)}>
          Toggle Sidebar
        </button>
        <span>Sidebar: {sidebarVisible() ? 'visible' : 'hidden'}</span>
      </div>

      <div>
        <button type="button" onClick={() => setLayoutProps({ title: 'Updated Title' })}>
          Update Title
        </button>
      </div>

      <nav>
        <Link href="/layout-props/navigate">Go to Navigate Page</Link>
      </nav>
    </div>
  )
}

Basic.layout = [AppLayout, { title: 'Basic Layout Props', showSidebar: true }]

export default Basic
