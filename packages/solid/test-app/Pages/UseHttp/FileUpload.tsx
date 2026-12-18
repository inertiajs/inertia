import { useHttp } from '@inertiajs/solid'
import type { JSX } from '@solidjs/web'
import { createSignal, Show } from 'solid-js'

interface UploadResponse {
  success: boolean
  files: Array<{
    fieldname: string
    originalname: string
    mimetype: string
    size: number
  }>
  fileCount: number
  formData: Record<string, string>
}

export default () => {
  const fileUpload = useHttp<{ description: string; file?: File; files?: File[] }, UploadResponse>({
    description: '',
    file: undefined,
    files: undefined,
  })

  const [lastUploadResponse, setLastUploadResponse] = createSignal<UploadResponse | null>(null)
  const [uploadProgress, setUploadProgress] = createSignal<number | null>(null)

  const handleFileChange: JSX.EventHandler<HTMLInputElement, Event> = (e) => {
    if (e.currentTarget.files && e.currentTarget.files[0]) {
      fileUpload.setData('file', e.currentTarget.files[0])
    }
  }

  const handleMultipleFilesChange: JSX.EventHandler<HTMLInputElement, Event> = (e) => {
    if (e.currentTarget.files) {
      fileUpload.setData('files', Array.from(e.currentTarget.files))
    }
  }

  const performUpload = async () => {
    setUploadProgress(null)
    try {
      const result = await fileUpload.post('/api/upload', {
        onProgress: (progress) => {
          setUploadProgress(progress.percentage ?? null)
        },
      })
      setLastUploadResponse(result)
    } catch (e) {
      console.error('Upload failed:', e)
    }
  }

  return (
    <div>
      <h1>useHttp File Upload Test</h1>

      {/* File Upload Test */}
      <section id="upload-test">
        <h2>File Upload</h2>
        <label>
          Description
          <input
            type="text"
            id="upload-description"
            value={fileUpload.data.description}
            onInput={(e) => fileUpload.setData('description', e.currentTarget.value)}
          />
        </label>
        <label>
          Single File
          <input type="file" id="upload-file" onChange={handleFileChange} />
        </label>
        <label>
          Multiple Files
          <input type="file" id="upload-files" multiple onChange={handleMultipleFilesChange} />
        </label>
        <button onClick={performUpload} id="upload-button">
          Upload
        </button>
        <Show when={fileUpload.processing}>
          <div id="upload-processing">Uploading...</div>
        </Show>
        <Show when={uploadProgress() !== null}>
          <div id="upload-progress">Progress: {uploadProgress()}%</div>
        </Show>
        <Show when={lastUploadResponse()}>
          {(response) => (
            <div id="upload-result">
              Upload Success - Files: {response().fileCount}
              <Show when={response().files.length > 0}>
                <span>
                  {' '}
                  -{' '}
                  {response()
                    .files.map((f) => f.originalname)
                    .join(', ')}
                </span>
              </Show>
            </div>
          )}
        </Show>
      </section>
    </div>
  )
}
