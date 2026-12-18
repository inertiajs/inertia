import { router } from '@inertiajs/solid'

export default (props: { foo: string; bar: string }) => {
  const pushWithoutPreserving = () => {
    router.push({
      url: '/once-props/client-side-visit',
      component: 'OnceProps/ClientSideVisit',
      props: { bar: 'bar-updated' },
    })
  }

  const pushWithOnceProps = () => {
    router.push({
      url: '/once-props/client-side-visit',
      component: 'OnceProps/ClientSideVisit',
      props: (currentProps, onceProps) => ({ ...onceProps, bar: 'bar-updated' }),
    })
  }

  return (
    <>
      <p id="foo">Foo: {props.foo}</p>
      <p id="bar">Bar: {props.bar}</p>
      <button onClick={pushWithoutPreserving}>Push without preserving</button>
      <button onClick={pushWithOnceProps}>Push with once props</button>
    </>
  )
}
