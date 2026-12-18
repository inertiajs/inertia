import { createInertiaApp, type ResolvedComponent } from '@inertiajs/solid'
import createServer from '@inertiajs/solid/server'
import { renderToString } from '@solidjs/web'

createServer((page) =>
  createInertiaApp({
    page,
    render: renderToString,
    serverHead: (page) => page.props.head as string[],
    resolve: (name) => {
      const pages = import.meta.glob<ResolvedComponent>('./Pages/SSR/**/*.tsx', { eager: true })
      return pages[`./Pages/${name}.tsx`]
    },
    setup:
      ({ App, props }) =>
      () => <App {...props} />,
    ...(page.url.includes('withTitleCallback') && {
      title: (title, page) => [title, page.props.titleSuffix].filter(Boolean).join(' | '),
    }),
  }),
)
