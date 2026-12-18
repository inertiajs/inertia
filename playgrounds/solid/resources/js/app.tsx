import { createInertiaApp } from '@inertiajs/solid'
import { configureEcho, echo } from '@inertiajs/solid/echo'
import Echo from 'laravel-echo'
import Pusher from 'pusher-js'
import Layout from './Components/Layout'

if (typeof window !== 'undefined') {
  ;(window as unknown as { Pusher: typeof Pusher }).Pusher = Pusher

  let echoInstance: Echo<'reverb'> | null = null
  configureEcho(() => {
    if (!echoInstance) {
      echoInstance = new Echo({
        broadcaster: 'reverb',
        key: import.meta.env.VITE_REVERB_APP_KEY || '',
        wsHost: import.meta.env.VITE_REVERB_HOST || window.location.hostname,
        wsPort: Number(import.meta.env.VITE_REVERB_PORT || 80),
        wssPort: Number(import.meta.env.VITE_REVERB_PORT || 443),
        forceTLS: (import.meta.env.VITE_REVERB_SCHEME || 'https') === 'https',
        enabledTransports: ['ws', 'wss'],
      })
    }
    return echoInstance
  })
}

createInertiaApp({
  title: (title) => `${title} - Solid Playground`,
  layout: () => Layout,
  live: echo(),
})
