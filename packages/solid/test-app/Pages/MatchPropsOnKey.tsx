import { router } from '@inertiajs/solid'
import { createSignal, untrack } from 'solid-js'

interface FooItem {
  name: string
}

interface FooProps {
  page: number
  data: FooItem[]
  companies: FooItem[]
  teams: FooItem[]
  per_page: number
  meta: {
    label: string
  }
}

interface PageProps {
  bar: number[]
  foo: FooProps
  baz: number[]
}

export default (props: PageProps) => {
  const [page, setPage] = createSignal(untrack(() => props.foo.page))

  const reloadIt = () => {
    router.visit('/match-props-on-key', {
      data: {
        page: page(),
      },
      only: ['foo', 'baz'],
      onSuccess(visit) {
        setPage((visit.props as unknown as PageProps).foo.page)
      },
    })
  }

  const getFresh = () => {
    setPage(0)
    router.visit('/match-props-on-key', {
      reset: ['foo', 'baz'],
    })
  }

  return (
    <>
      <div>bar count is {props.bar.length}</div>
      <div>baz count is {props.baz.length}</div>
      <div>foo.data count is {props.foo.data.length}</div>
      <div>first foo.data name is {props.foo.data[0].name}</div>
      <div>last foo.data name is {props.foo.data[props.foo.data.length - 1].name}</div>
      <div>foo.companies count is {props.foo.companies.length}</div>
      <div>first foo.companies name is {props.foo.companies[0].name}</div>
      <div>last foo.companies name is {props.foo.companies[props.foo.companies.length - 1].name}</div>
      <div>foo.teams count is {props.foo.teams.length}</div>
      <div>first foo.teams name is {props.foo.teams[0].name}</div>
      <div>last foo.teams name is {props.foo.teams[props.foo.teams.length - 1].name}</div>
      <div>foo.page is {props.foo.page}</div>
      <div>foo.per_page is {props.foo.per_page}</div>
      <div>foo.meta.label is {props.foo.meta.label}</div>
      <button onClick={reloadIt}>Reload</button>
      <button onClick={getFresh}>Get Fresh</button>
    </>
  )
}
