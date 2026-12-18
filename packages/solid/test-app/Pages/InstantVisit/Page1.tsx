import { Link, router } from '@inertiajs/solid'

export default (props: { foo: string; auth?: { user: string }; errors?: Record<string, string> }) => {
  const visitWithComponent = () => {
    router.visit('/instant-visit/target?delay=500', {
      component: 'InstantVisit/Target',
    })
  }

  const visitWithComponentAndPreserveScroll = () => {
    router.visit('/instant-visit/target?delay=500', {
      component: 'InstantVisit/Target',
      preserveScroll: true,
    })
  }

  const visitWithComponentAndPageProps = () => {
    router.visit('/instant-visit/target?delay=500', {
      component: 'InstantVisit/Target',
      pageProps: { greeting: 'Placeholder greeting' },
    })
  }

  const visitWithPagePropsCallback = () => {
    router.visit('/instant-visit/target?delay=500', {
      component: 'InstantVisit/Target',
      pageProps: (currentProps) => ({ greeting: `Was on page with foo: ${currentProps.foo}` }),
    })
  }

  const visitWithPagePropsCallbackUsingShared = () => {
    router.visit('/instant-visit/target?delay=500', {
      component: 'InstantVisit/Target',
      pageProps: (_currentProps, sharedProps) => ({
        ...sharedProps,
        greeting: 'Placeholder with shared',
      }),
    })
  }

  const visitRedirecting = () => {
    router.visit('/instant-visit/redirecting?delay=500', {
      component: 'InstantVisit/Target',
    })
  }

  const visitDeferred = () => {
    router.visit('/instant-visit/deferred?delay=500', {
      component: 'InstantVisit/Deferred',
      pageProps: { title: 'Placeholder Title' },
    })
  }

  const submitForm = () => {
    router.post('/instant-visit')
  }

  return (
    <div>
      <div id="page1">This is Page1</div>
      <div>Foo: {props.foo}</div>
      <div id="auth">Auth: {props.auth?.user ?? 'none'}</div>
      <div id="errors">
        Errors: {Object.keys(props.errors ?? {}).length > 0 ? JSON.stringify(props.errors) : 'none'}
      </div>

      <button onClick={submitForm}>Submit form</button>
      <button onClick={visitWithComponent}>Visit with component</button>
      <button onClick={visitWithComponentAndPreserveScroll}>Visit with component and preserve scroll</button>
      <button onClick={visitWithComponentAndPageProps}>Visit with component and pageProps</button>
      <button onClick={visitWithPagePropsCallback}>Visit with pageProps callback</button>
      <button onClick={visitWithPagePropsCallbackUsingShared}>Visit with pageProps callback using shared</button>
      <button onClick={visitRedirecting}>Visit redirecting</button>
      <button onClick={visitDeferred}>Visit deferred</button>

      <Link href="/instant-visit/target?delay=500" component="InstantVisit/Target">
        Link with component
      </Link>
      <Link href={{ url: '/instant-visit/target?delay=500', method: 'get', component: 'InstantVisit/Target' }} instant>
        Link with instant
      </Link>
      <Link
        href={{
          url: '/instant-visit/target?delay=500',
          method: 'get',
          component: { 'InstantVisit/Target': 'InstantVisit/Target', 'InstantVisit/Other': 'InstantVisit/Other' },
        }}
        instant
        component="InstantVisit/Target"
      >
        Link with array component and explicit override
      </Link>
      <Link
        href={{
          url: '/instant-visit/target?delay=500',
          method: 'get',
          component: { 'InstantVisit/Target': 'InstantVisit/Target', 'InstantVisit/Other': 'InstantVisit/Other' },
        }}
        instant
      >
        Link with array component
      </Link>

      <hr style={{ padding: '500px 0' }} />
      <div id="after-scroll">After scroll</div>
    </div>
  )
}
