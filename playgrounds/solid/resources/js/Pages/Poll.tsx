import { Head, router } from '@inertiajs/solid'
import { createSignal, onSettled, For } from 'solid-js'
import TestGrid from '../Components/TestGrid'
import TestGridItem from '../Components/TestGridItem'

const Poll = (props: { users: string[]; companies: string[] }) => {
  const [userPollCount, setUserPollCount] = createSignal(0)
  const [hookPollCount, setHookPollCount] = createSignal(0)
  const [companyPollCount] = createSignal(0)

  const triggerAsyncRedirect = () => {
    router.get(
      '/elsewhere',
      {},
      {
        only: ['something'],
        async: true,
      },
    )
  }

  onSettled(() => {
    let hookInterval: ReturnType<typeof setInterval> | undefined

    const hookStartTimer = setTimeout(() => {
      hookInterval = setInterval(() => {
        setHookPollCount((prev) => prev + 1)
      }, 2000)
    }, 2000)

    const userInterval = setInterval(() => {
      setUserPollCount((prev) => prev + 1)
    }, 1000)

    const userStopTimer = setTimeout(() => {
      clearInterval(userInterval)
      console.log('stopping user polling')
    }, 3000)

    return () => {
      clearTimeout(hookStartTimer)
      clearTimeout(userStopTimer)
      clearInterval(userInterval)
      if (hookInterval) {
        clearInterval(hookInterval)
      }
    }
  })

  return (
    <>
      <Head title="Async Request" />
      <h1 class="text-3xl">Poll</h1>
      <TestGrid>
        <TestGridItem>
          <div>User Poll Request Count: {userPollCount()}</div>
          <For each={props.users}>{(user) => <div>{user}</div>}</For>
        </TestGridItem>
        <TestGridItem>
          <div>Companies Poll Request Count: {companyPollCount()}</div>
          <For each={props.companies}>{(company) => <div>{company}</div>}</For>
        </TestGridItem>
        <TestGridItem>
          <div>Hook Poll Request Count: {hookPollCount()}</div>
        </TestGridItem>
        <TestGridItem>
          <button onClick={triggerAsyncRedirect}>Trigger Async Redirect</button>
        </TestGridItem>
      </TestGrid>
    </>
  )
}

export default Poll
