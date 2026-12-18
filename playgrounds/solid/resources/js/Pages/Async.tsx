import { Head } from '@inertiajs/solid'

const Async = (props: { sleep?: boolean; jonathan?: boolean; taylor?: boolean; joe?: boolean }) => {
  return (
    <>
      <Head title="Async" />
      <h1 class="text-3xl">Async</h1>
      <div class="mt-6 rounded-sm border border-yellow-500 bg-yellow-200 p-4">
        <p>Page is loaded!</p>
      </div>

      <div class="mt-6 flex space-x-6">
        <div class="w-1/2 rounded-sm border border-gray-200 p-4">
          <p>Sleep: {props.sleep ? 'Yes' : 'No'}</p>
        </div>

        <div class="w-1/2 rounded-sm border border-gray-200 p-4">
          <p>Jonathan: {props.jonathan ? 'Yes' : 'No'}</p>
        </div>

        <div class="w-1/2 rounded-sm border border-gray-200 p-4">
          <p>Taylor: {props.taylor ? 'Yes' : 'No'}</p>
        </div>

        <div class="w-1/2 rounded-sm border border-gray-200 p-4">
          <p>Joe: {props.joe ? 'Yes' : 'No'}</p>
        </div>
      </div>
    </>
  )
}

export default Async
