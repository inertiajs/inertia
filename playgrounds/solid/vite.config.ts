import inertia from '@inertiajs/vite'
import solid from '@solidjs/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import laravel from 'laravel-vite-plugin'
import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    minify: false,
  },
  plugins: [
    laravel({
      input: ['resources/css/app.css', 'resources/js/app.tsx'],
      refresh: true,
    }),
    inertia(),
    solid({ ssr: true }),
    tailwindcss(),
  ],
})
