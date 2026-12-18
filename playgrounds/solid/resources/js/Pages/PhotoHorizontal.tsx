import { Head, InfiniteScroll } from '@inertiajs/solid'
import { For } from 'solid-js'
import Image from '../Components/Image'
import Spinner from '../Components/Spinner'

const PhotoHorizontal = (props: {
  photos: {
    data: {
      id: number
      url: string
    }[]
  }
}) => {
  return (
    <>
      <Head title="Photo Grid (Horizontal)" />

      <div class="flex h-[200px] w-full overflow-x-scroll">
        <InfiniteScroll
          data="photos"
          buffer={1000}
          class="flex h-[200px] gap-6"
          preserveUrl
          onlyNext
          loading={
            <div class="flex size-[200px] items-center justify-center">
              <Spinner class="size-6 text-gray-400" />
            </div>
          }
        >
          <For each={props.photos.data}>{(photo) => <Image id={photo.id} url={photo.url} />}</For>
        </InfiniteScroll>
      </div>
    </>
  )
}

export default PhotoHorizontal
