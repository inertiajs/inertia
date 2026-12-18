import { Head, InfiniteScroll } from '@inertiajs/solid'
import { For } from 'solid-js'
import Image from '../Components/Image'
import Spinner from '../Components/Spinner'

const PhotoGrid = (props: {
  photos: {
    data: {
      id: number
      url: string
    }[]
  }
}) => {
  return (
    <>
      <Head title="Photo Grid" />

      <InfiniteScroll
        data="photos"
        class="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        buffer={1000}
        loading={
          <div class="flex justify-center py-16">
            <Spinner class="size-6 text-gray-400" />
          </div>
        }
      >
        <For each={props.photos.data}>{(photo) => <Image id={photo.id} url={photo.url} />}</For>
      </InfiniteScroll>
    </>
  )
}

export default PhotoGrid
