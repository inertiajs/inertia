---
name: inertia-solid-development
description: "Develops Inertia.js v3 SolidJS 2.0 client-side applications. Activates when creating SolidJS pages, forms, or navigation; using <Link>, <Form>, useForm, useHttp, setLayoutProps, or router; working with deferred props, prefetching, optimistic updates, instant visits, or polling; or when user mentions SolidJS with Inertia, Solid pages, Solid forms, or Solid navigation."
license: MIT
metadata:
  author: laravel
---
@php
/** @var \Laravel\Boost\Install\GuidelineAssist $assist */
@endphp
# Inertia SolidJS 2.0 Development

## When to Apply

Activate this skill when:

- Creating or modifying SolidJS 2.0 page components for Inertia
- Working with forms in SolidJS (using `<Form>`, `useForm`, or `useHttp`)
- Implementing client-side navigation with `<Link>` or `router`
- Using v3 features: deferred props, prefetching, optimistic updates, instant visits, layout props, HTTP requests, WhenVisible, InfiniteScroll, once props, flash data, or polling
- Building SolidJS-specific features with the Inertia protocol

## Documentation

Use `search-docs` for detailed Inertia v3 SolidJS patterns and documentation.

## Basic Usage

### Page Components Location

SolidJS page components should be placed in the `{{ $assist->inertia()->pagesDirectory() }}` directory.

### Page Component Structure

In SolidJS 2.0, never destructure component `props`—read `props.*` inside JSX or reactive computations to preserve fine-grained reactivity:

@boostsnippet("Basic SolidJS 2.0 Page Component", "tsx")
import { For } from 'solid-js'

export default function UsersIndex(props: { users: Array<{ id: number; name: string }> }) {
    return (
        <div>
            <h1>Users</h1>
            <ul>
                <For each={props.users}>
                    {(user) => <li>{user.name}</li>}
                </For>
            </ul>
        </div>
    )
}
@endboostsnippet

## Client-Side Navigation

### Basic Link Component

Use `<Link>` for client-side navigation instead of traditional `<a>` tags:

@boostsnippet("Inertia Solid Navigation", "tsx")
import { Link } from '@inertiajs/solid'

<Link href="/">Home</Link>
<Link href="/users">Users</Link>
<Link href={`/users/${props.user.id}`}>View User</Link>
@endboostsnippet

### Link with Method

@boostsnippet("Link with POST Method", "tsx")
import { Link } from '@inertiajs/solid'

<Link href="/logout" method="post" as="button">
    Logout
</Link>
@endboostsnippet

### Prefetching

Prefetch pages to improve perceived performance:

@boostsnippet("Prefetch on Hover", "tsx")
import { Link } from '@inertiajs/solid'

<Link href="/users" prefetch>
    Users
</Link>
@endboostsnippet

### Programmatic Navigation

@boostsnippet("Router Visit", "tsx")
import { router } from '@inertiajs/solid'

function handleClick() {
    router.visit('/users')
}

router.visit('/users', {
    method: 'post',
    data: { name: 'John' },
    onSuccess: () => console.log('Success!'),
})
@endboostsnippet

## Form Handling

### Form Component (Recommended)

The recommended way to build forms is with the `<Form>` component. Avoid destructuring the render-prop `form` argument so its reactive getters remain reactive in SolidJS 2.0:

@boostsnippet("Form Component Example", "tsx")
import { Form } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default function CreateUser() {
    return (
        <Form action="/users" method="post">
            {(form) => (
                <>
                    <input type="text" name="name" />
                    <Show when={form.errors.name}>{(err) => <div>{err()}</div>}</Show>

                    <input type="email" name="email" />
                    <Show when={form.errors.email}>{(err) => <div>{err()}</div>}</Show>

                    <button type="submit" disabled={form.processing}>
                        {form.processing ? 'Creating...' : 'Create User'}
                    </button>

                    <Show when={form.wasSuccessful}>
                        <div>User created!</div>
                    </Show>
                </>
            )}
        </Form>
    )
}
@endboostsnippet

### `useForm` Primitive

For programmatic form control, use `useForm`. Access reactive properties (`form.data`, `form.errors`, `form.processing`, `form.isDirty`) through the `form` object rather than destructuring them:

@boostsnippet("useForm Example", "tsx")
import { useForm } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default function CreateUser() {
    const form = useForm({
        name: '',
        email: '',
        password: '',
    })

    function submit(e: SubmitEvent) {
        e.preventDefault()
        form.post('/users', {
            onSuccess: () => form.reset('password'),
        })
    }

    return (
        <form onSubmit={submit}>
            <input
                type="text"
                value={form.data.name}
                onInput={(e) => form.setData('name', e.currentTarget.value)}
            />
            <Show when={form.errors.name}>{(err) => <div>{err()}</div>}</Show>

            <input
                type="email"
                value={form.data.email}
                onInput={(e) => form.setData('email', e.currentTarget.value)}
            />
            <Show when={form.errors.email}>{(err) => <div>{err()}</div>}</Show>

            <input
                type="password"
                value={form.data.password}
                onInput={(e) => form.setData('password', e.currentTarget.value)}
            />
            <Show when={form.errors.password}>{(err) => <div>{err()}</div>}</Show>

            <button type="submit" disabled={form.processing}>
                Create User
            </button>
        </form>
    )
}
@endboostsnippet

## Inertia v3 Features

### HTTP Requests

Use `useHttp` for standalone JSON HTTP requests without triggering Inertia page visits:

@boostsnippet("useHttp Example", "tsx")
import { useHttp } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default function Search() {
    const req = useHttp({ query: '' })

    function search(e: InputEvent & { currentTarget: HTMLInputElement }) {
        req.setData('query', e.currentTarget.value)
        req.get('/api/search', {
            onSuccess: (response) => {
                console.log(response)
            },
        })
    }

    return (
        <>
            <input value={req.data.query} onInput={search} />
            <Show when={req.processing}>
                <div>Searching...</div>
            </Show>
        </>
    )
}
@endboostsnippet

### Optimistic Updates

Apply data changes instantly before the server responds, with automatic rollback on failure:

@boostsnippet("Optimistic Update with Router", "tsx")
import { router } from '@inertiajs/solid'

function like(post: { id: number; likes: number }) {
    router.optimistic<{ post: { id: number; likes: number } }>((props) => ({
        post: {
            ...props.post,
            likes: props.post.likes + 1,
        },
    })).post(`/posts/${post.id}/like`)
}
@endboostsnippet

### Instant Visits

@verbatim
@boostsnippet("Instant Visit with Link", "tsx")
import { Link } from '@inertiajs/solid'

<Link href="/dashboard" component="Dashboard">Dashboard</Link>

<Link
    href="/posts/1"
    component="Posts/Show"
    pageProps={{ post: { id: 1, title: 'My Post' } }}
>
    View Post
</Link>
@endboostsnippet
@endverbatim

### Layout Props

Share dynamic data between pages and persistent layouts:

@boostsnippet("Layout Props in Layout", "tsx")
import { type JSX } from '@solidjs/web'
import { Show } from 'solid-js'

export default function Layout(props: { title?: string; showSidebar?: boolean; children?: JSX.Element }) {
    return (
        <>
            <header>{props.title ?? 'My App'}</header>
            <Show when={props.showSidebar ?? true}>
                <aside>Sidebar</aside>
            </Show>
            <main>{props.children}</main>
        </>
    )
}
@endboostsnippet

@boostsnippet("Setting Layout Props from Page", "tsx")
import { setLayoutProps } from '@inertiajs/solid'

export default function Dashboard() {
    setLayoutProps({
        title: 'Dashboard',
        showSidebar: false,
    })

    return <h1>Dashboard</h1>
}
@endboostsnippet

### Deferred Props

@boostsnippet("Deferred Props with Fallback", "tsx")
import { Deferred } from '@inertiajs/solid'
import { For } from 'solid-js'

export default function UsersIndex(props: { users?: Array<{ id: number; name: string }> }) {
    return (
        <div>
            <h1>Users</h1>
            <Deferred data="users" fallback={<div>Loading...</div>}>
                <ul>
                    <For each={props.users ?? []}>
                        {(user) => <li>{user.name}</li>}
                    </For>
                </ul>
            </Deferred>
        </div>
    )
}
@endboostsnippet

### Polling

@boostsnippet("Basic Polling", "tsx")
import { usePoll } from '@inertiajs/solid'

export default function Dashboard(props: { stats: { activeUsers: number } }) {
    usePoll(5000)

    return (
        <div>
            <h1>Dashboard</h1>
            <div>Active Users: {props.stats.activeUsers}</div>
        </div>
    )
}
@endboostsnippet

### WhenVisible

@boostsnippet("WhenVisible Example", "tsx")
import { WhenVisible } from '@inertiajs/solid'
import { Show } from 'solid-js'

export default function Dashboard(props: { stats?: { total_users: number; revenue: number } }) {
    return (
        <div>
            <h1>Dashboard</h1>
            <WhenVisible data="stats" buffer={200} fallback={<div>Loading stats...</div>}>
                {(state) => (
                    <div>
                        <p>Total Users: {props.stats?.total_users}</p>
                        <p>Revenue: {props.stats?.revenue}</p>
                        <Show when={state.fetching}>
                            <span>Refreshing...</span>
                        </Show>
                    </div>
                )}
            </WhenVisible>
        </div>
    )
}
@endboostsnippet

### InfiniteScroll

@boostsnippet("InfiniteScroll Example", "tsx")
import { InfiniteScroll } from '@inertiajs/solid'
import { For } from 'solid-js'

export default function Users(props: { users: { data: Array<{ id: number; name: string }> } }) {
    return (
        <InfiniteScroll data="users">
            <For each={props.users.data}>
                {(user) => <div>{user.name}</div>}
            </For>
        </InfiniteScroll>
    )
}
@endboostsnippet

## Common Pitfalls

- Destructuring `props`, `usePage()`, `useForm()`, or `<Form>` slot props (breaks SolidJS 2.0 fine-grained reactivity)
- Using `className` instead of `class` in SolidJS JSX, or using removed Solid 1.x APIs (`solid-js/web`, `solid-js/store`, single-arg `createEffect`, `onMount`, `classList`, `<Index>`, `<Suspense>`) instead of Solid 2.0 equivalents (`@solidjs/web`, split `createEffect(compute, apply)`, `onSettled`, `class={[...]}`, `<For keyed={false}>`, `<Loading>`)
- Using `@solidjs/web`'s `useHead()` or `@solidjs/meta` instead of `@inertiajs/solid`'s `<Head>` (Inertia SSR and client head reconciliation only track `<Head>`)
- Using `lazy()` or unguarded async `createMemo` reads in SSR pages (Inertia SSR uses synchronous `renderToString`; rely on Inertia's `resolve` code splitting, wrap async memos in `<Loading>`, and wrap browser-only components in `<WhenMounted>`)
- Expecting Solid's `isPending()` or `action()` / `createOptimistic()` to track Inertia visits (use `form.processing` or router events for pending state, and `router.optimistic()` / `form.optimistic()` / `<Form optimistic={...}>` for optimistic updates with automatic rollback)
- Using default `<For each={...}>` on page-prop arrays whose items lack an `id` field (page props reconcile by `'id'` by default; pass `keyed={(item) => item.slug}`—reading the `item()` accessor—or `keyed={false}` to preserve DOM identity)
- Calling `useRemember()` inside a persistent layout expecting back/forward history restoration (persistent layouts stay mounted, so `router.restore()` only runs on initial mount; use plain signals/stores in persistent layouts)
- Using traditional `<a>` links instead of Inertia's `<Link>` component
- Using `router.cancel()` instead of `router.cancelAll()` (v3 breaking change)
- Using `router.on('invalid', ...)` or `router.on('exception', ...)` instead of `httpException` and `networkError`
