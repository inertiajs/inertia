import {
  CancelToken,
  Errors,
  ErrorValue,
  FormDataConvertible,
  FormDataErrors,
  FormDataKeys,
  FormDataType,
  FormDataValues,
  hasFiles,
  http,
  HttpCancelledError,
  HttpProgressEvent,
  HttpResponseError,
  mergeDataIntoQueryString,
  Method,
  objectToFormData,
  Progress,
  UrlMethodPair,
  UseFormArguments,
  UseFormTransformCallback,
  UseFormUtils,
  UseFormWithPrecognitionArguments,
  UseHttpSubmitArguments,
  UseHttpSubmitOptions,
} from '@inertiajs/core'
import { NamedInputEvent, toSimpleValidationErrors, ValidationConfig, Validator } from 'laravel-precognition'
import { createEffect, createSignal, getOwner } from 'solid-js'
import { cloneFormData } from './cloneFormData'
import { config } from './config'
import useFormState, { SetDataAction } from './useFormState'
import useRemember from './useRemember'

type PrecognitionValidationConfig<TKeys> = ValidationConfig & {
  only?: TKeys[] | Iterable<TKeys> | ArrayLike<TKeys>
}

export interface UseHttpProps<TForm extends object, TResponse = unknown> {
  readonly data: TForm
  readonly isDirty: boolean
  readonly errors: FormDataErrors<TForm>
  readonly hasErrors: boolean
  readonly processing: boolean
  readonly progress: Progress | null
  readonly wasSuccessful: boolean
  readonly recentlySuccessful: boolean
  readonly response: TResponse | null
  setData: SetDataAction<TForm>
  transform: (callback: UseFormTransformCallback<TForm>) => void
  setDefaults: {
    (): void
    <T extends FormDataKeys<TForm>>(field: T, value: FormDataValues<TForm, T>): void
    (fields: Partial<TForm>): void
  }
  reset: <K extends FormDataKeys<TForm>>(...fields: K[]) => void
  clearErrors: <K extends FormDataKeys<TForm>>(...fields: K[]) => void
  resetAndClearErrors: <K extends FormDataKeys<TForm>>(...fields: K[]) => void
  setError: {
    <K extends FormDataKeys<TForm>>(field: K, value: ErrorValue): void
    (errors: FormDataErrors<TForm>): void
  }
  submit: (...args: UseHttpSubmitArguments<TResponse, TForm>) => Promise<TResponse>
  get: (url: string, options?: UseHttpSubmitOptions<TResponse, TForm>) => Promise<TResponse>
  post: (url: string, options?: UseHttpSubmitOptions<TResponse, TForm>) => Promise<TResponse>
  put: (url: string, options?: UseHttpSubmitOptions<TResponse, TForm>) => Promise<TResponse>
  patch: (url: string, options?: UseHttpSubmitOptions<TResponse, TForm>) => Promise<TResponse>
  delete: (url: string, options?: UseHttpSubmitOptions<TResponse, TForm>) => Promise<TResponse>
  query: (url: string, options?: UseHttpSubmitOptions<TResponse, TForm>) => Promise<TResponse>
  cancel: () => void
  dontRemember: <K extends FormDataKeys<TForm>>(...fields: K[]) => UseHttpProps<TForm, TResponse>
  optimistic: (callback: (currentData: TForm) => Partial<TForm>) => UseHttpProps<TForm, TResponse>
  withAllErrors: () => UseHttpProps<TForm, TResponse>
  withPrecognition: (...args: UseFormWithPrecognitionArguments) => UseHttpPrecognitiveProps<TForm, TResponse>
}

export interface UseHttpValidationProps<TForm extends object, TResponse = unknown> {
  invalid: <K extends FormDataKeys<TForm>>(field: K) => boolean
  setValidationTimeout: (duration: number) => UseHttpPrecognitiveProps<TForm, TResponse>
  touch: <K extends FormDataKeys<TForm>>(
    field: K | NamedInputEvent | Array<K>,
    ...fields: K[]
  ) => UseHttpPrecognitiveProps<TForm, TResponse>
  touched: <K extends FormDataKeys<TForm>>(field?: K) => boolean
  valid: <K extends FormDataKeys<TForm>>(field: K) => boolean
  validate: <K extends FormDataKeys<TForm>>(
    field?: K | NamedInputEvent | PrecognitionValidationConfig<K>,
    config?: PrecognitionValidationConfig<K>,
  ) => UseHttpPrecognitiveProps<TForm, TResponse>
  validateFiles: () => UseHttpPrecognitiveProps<TForm, TResponse>
  readonly validating: boolean
  validator: () => Validator
  withAllErrors: () => UseHttpPrecognitiveProps<TForm, TResponse>
  withoutFileValidation: () => UseHttpPrecognitiveProps<TForm, TResponse>
  setErrors: (errors: FormDataErrors<TForm>) => UseHttpPrecognitiveProps<TForm, TResponse>
  forgetError: <K extends FormDataKeys<TForm> | NamedInputEvent>(field: K) => UseHttpPrecognitiveProps<TForm, TResponse>
}

export type UseHttp<TForm extends object, TResponse = unknown> = UseHttpProps<TForm, TResponse>
export type UseHttpPrecognitiveProps<TForm extends object, TResponse = unknown> = UseHttpProps<TForm, TResponse> &
  UseHttpValidationProps<TForm, TResponse>

export default function useHttp<TForm extends FormDataType<TForm>, TResponse = unknown>(
  method: Method | (() => Method),
  url: string | (() => string),
  data: TForm | (() => TForm),
): UseHttpPrecognitiveProps<TForm, TResponse>
export default function useHttp<TForm extends FormDataType<TForm>, TResponse = unknown>(
  urlMethodPair: UrlMethodPair | (() => UrlMethodPair),
  data: TForm | (() => TForm),
): UseHttpPrecognitiveProps<TForm, TResponse>
export default function useHttp<TForm extends FormDataType<TForm>, TResponse = unknown>(
  rememberKey: string | null | undefined,
  data: TForm | (() => TForm),
): UseHttp<TForm, TResponse>
export default function useHttp<TForm extends FormDataType<TForm>, TResponse = unknown>(
  data: TForm | (() => TForm),
): UseHttp<TForm, TResponse>
export default function useHttp<TForm extends FormDataType<TForm>, TResponse = unknown>(): UseHttp<TForm, TResponse>
export default function useHttp<TForm extends FormDataType<TForm>, TResponse = unknown>(
  ...args: UseFormArguments<TForm>
): UseHttp<TForm, TResponse> | UseHttpPrecognitiveProps<TForm, TResponse> {
  const { rememberKey, data, precognitionEndpoint } = UseFormUtils.parseUseFormArguments<TForm>(...args)

  let abortController: AbortController | null = null
  let inFlightCount = 0
  let excludeKeys: FormDataKeys<TForm>[] = []
  const [excludeKeysVersion, setExcludeKeysVersion] = createSignal(0)
  let pendingOptimistic: ((currentData: TForm) => Partial<TForm>) | null = null
  const [response, setResponse] = createSignal<TResponse | null>(null)

  const useDataState = rememberKey
    ? (initialData: TForm) =>
        useRemember<TForm>(
          initialData,
          `${rememberKey}:data`,
          () => {
            excludeKeysVersion()
            return excludeKeys as string[]
          },
          true,
        )
    : undefined

  const useErrorsState = rememberKey
    ? () => useRemember<FormDataErrors<TForm>>({} as FormDataErrors<TForm>, `${rememberKey}:errors`)
    : undefined

  const {
    form: baseForm,
    setDefaultsState,
    transformRef,
    dataRef,
    precognitionEndpointRef,
    isMounted,
    setProcessing,
    setProgress,
    markAsSuccessful,
    clearErrors,
    setError,
    defaultsCalledInOnSuccessRef,
    resetBeforeSubmit,
    finishProcessing,
    withAllErrors,
  } = useFormState<TForm>({
    data,
    precognitionEndpoint,
    useDataState,
    useErrorsState,
  })

  // Track when synchronous component setup finishes so .dontRemember() chained during
  // setup avoids REACTIVE_WRITE_IN_OWNED_SCOPE while later calls (including inside
  // createEffect apply / onSettled where getOwner() is still truthy) trigger re-persistence.
  let setupComplete = !getOwner()
  if (getOwner()) {
    createEffect(
      () => undefined,
      () => {
        setupComplete = true
      },
    )
  }

  const submit = async (
    method: Method,
    url: string,
    options: UseHttpSubmitOptions<TResponse, TForm>,
  ): Promise<TResponse> => {
    // Consume `pendingOptimistic` before `onBefore` so a cancelled request does
    // not leak its chained `.optimistic(...)` callback onto the next request.
    const optimisticCallback = options.optimistic ?? pendingOptimistic ?? undefined
    pendingOptimistic = null

    const onBefore = options.onBefore?.()

    if (onBefore === false) {
      return Promise.reject(new Error('Request cancelled by onBefore'))
    }

    defaultsCalledInOnSuccessRef.current = false

    if (isMounted.current) {
      resetBeforeSubmit()
    }

    const controller = new AbortController()
    abortController = controller

    const cancelToken: CancelToken = {
      cancel: () => controller.abort(),
    }

    options.onCancelToken?.(cancelToken)

    let snapshot: TForm | undefined

    if (optimisticCallback) {
      snapshot = cloneFormData(dataRef.current)
      const optimisticData = optimisticCallback(cloneFormData(snapshot))

      baseForm.setData((current: TForm) => ({ ...current, ...optimisticData }))
    }

    inFlightCount += 1
    if (isMounted.current) {
      setProcessing(true)
    }

    // Track whether request preparation succeeded so synchronous throws in `transform`
    // or `JSON.stringify` still roll back optimistic state and run `finally` cleanup
    // without being misreported as network errors.
    let requestSent = false

    try {
      options.onStart?.()

      const transformedData = transformRef.current(cloneFormData(dataRef.current))
      const useFormData = hasFiles(transformedData as Record<string, FormDataConvertible>)

      let requestUrl = url
      let requestData: FormData | string | undefined
      let contentType: string | undefined

      if (method === 'get') {
        const [urlWithParams] = mergeDataIntoQueryString(
          method,
          url,
          transformedData as Record<string, FormDataConvertible>,
        )
        requestUrl = urlWithParams
      } else {
        if (useFormData) {
          requestData = objectToFormData(
            transformedData as Record<string, FormDataConvertible>,
            new FormData(),
            null,
            config.get('form.forceIndicesArrayFormatInFormData') ? 'indices' : 'brackets',
          )
        } else {
          requestData = JSON.stringify(transformedData)
          contentType = 'application/json'
        }
      }

      requestSent = true

      const httpResponse = await http.getClient().request({
        method,
        url: requestUrl,
        data: requestData,
        headers: {
          Accept: 'application/json',
          ...(contentType ? { 'Content-Type': contentType } : {}),
          ...options.headers,
        },
        signal: controller.signal,
        onUploadProgress: (event: HttpProgressEvent) => {
          // Only let the latest active request drive `progress` when requests overlap.
          if (isMounted.current && abortController === controller) {
            setProgress(event)
          }

          options.onProgress?.(event)
        },
      })

      // Disarm network-error classification once an HTTP response has been received.
      requestSent = false

      if (httpResponse.status >= 200 && httpResponse.status < 300) {
        const responseData = (httpResponse.data ? JSON.parse(httpResponse.data) : null) as TResponse
        // Clear optimistic rollback snapshot once the 2xx payload is accepted so a throw
        // in `onSuccess` cannot revert already-succeeded state.
        snapshot = undefined

        if (isMounted.current) {
          markAsSuccessful()
          setResponse(() => responseData)
        }

        options.onSuccess?.(responseData, httpResponse)

        if (isMounted.current && !defaultsCalledInOnSuccessRef.current) {
          setDefaultsState(() => cloneFormData(dataRef.current))
        }

        return responseData
      }

      throw new HttpResponseError(`Request failed with status ${httpResponse.status}`, httpResponse, url)
    } catch (error: unknown) {
      // Only roll back if no newer request has superseded this one, preventing a
      // failed or aborted earlier request from clobbering newer optimistic/edited state.
      if (snapshot && isMounted.current && abortController === controller) {
        baseForm.setData(snapshot)
      }

      if (error instanceof HttpResponseError) {
        if (error.response.status === 422) {
          let responseData: any = null

          if (error.response.data) {
            try {
              responseData = JSON.parse(error.response.data)
            } catch {
              options.onHttpException?.(error.response)
              throw error
            }
          }

          const validationErrors = responseData?.errors || {}
          const processedErrors = (
            withAllErrors.enabled() ? validationErrors : toSimpleValidationErrors(validationErrors)
          ) as FormDataErrors<TForm>

          if (isMounted.current) {
            clearErrors()
            setError(processedErrors)
          }

          options.onError?.(processedErrors as Errors)

          return undefined as TResponse
        }

        options.onHttpException?.(error.response)

        throw error
      }

      if (error instanceof HttpCancelledError || (error instanceof Error && error.name === 'AbortError')) {
        options.onCancel?.()
        throw new HttpCancelledError('Request was cancelled', url)
      }

      if (requestSent) {
        options.onNetworkError?.(error instanceof Error ? error : new Error('Unknown error'))
      }

      throw error
    } finally {
      inFlightCount = Math.max(0, inFlightCount - 1)
      // Keep `processing` active until all overlapping requests settle so an
      // earlier request finishing cannot prematurely clear a newer request's state.
      if (isMounted.current && inFlightCount === 0) {
        finishProcessing()
      }

      if (abortController === controller) {
        abortController = null
      }

      options.onFinish?.()
    }
  }

  const cancel = () => {
    if (abortController) {
      abortController.abort()
    }
  }

  const submitWithArgs = (...submitArgs: UseHttpSubmitArguments<TResponse, TForm>): Promise<TResponse> => {
    const parsed = UseFormUtils.parseSubmitArguments(submitArgs as any, precognitionEndpointRef.current)

    return submit(parsed.method, parsed.url, parsed.options as UseHttpSubmitOptions<TResponse, TForm>)
  }

  const submitMethods = {
    get: async (url: string, options: UseHttpSubmitOptions<TResponse, TForm> = {}): Promise<TResponse> =>
      submit('get', url, options),
    post: async (url: string, options: UseHttpSubmitOptions<TResponse, TForm> = {}): Promise<TResponse> =>
      submit('post', url, options),
    put: async (url: string, options: UseHttpSubmitOptions<TResponse, TForm> = {}): Promise<TResponse> =>
      submit('put', url, options),
    patch: async (url: string, options: UseHttpSubmitOptions<TResponse, TForm> = {}): Promise<TResponse> =>
      submit('patch', url, options),
    delete: async (url: string, options: UseHttpSubmitOptions<TResponse, TForm> = {}): Promise<TResponse> =>
      submit('delete', url, options),
    query: async (url: string, options: UseHttpSubmitOptions<TResponse, TForm> = {}): Promise<TResponse> =>
      submit('query', url, options),
  }

  Object.defineProperty(baseForm, 'response', {
    get: () => response(),
    enumerable: true,
    configurable: true,
  })

  Object.assign(baseForm, {
    submit: submitWithArgs,
    ...submitMethods,
    cancel,
    dontRemember: <K extends FormDataKeys<TForm>>(...keys: K[]) => {
      excludeKeys = keys
      if (setupComplete) {
        setExcludeKeysVersion((v) => v + 1)
      }
      return form
    },
    optimistic: (callback: (currentData: TForm) => Partial<TForm>) => {
      pendingOptimistic = callback
      return form
    },
    withAllErrors: () => {
      withAllErrors.enable()
      return form
    },
  })

  const form = baseForm as unknown as UseHttpProps<TForm, TResponse>

  const originalWithPrecognition = baseForm.withPrecognition
  form.withPrecognition = (
    ...precogArgs: UseFormWithPrecognitionArguments
  ): UseHttpPrecognitiveProps<TForm, TResponse> => {
    originalWithPrecognition(...precogArgs)
    return form as UseHttpPrecognitiveProps<TForm, TResponse>
  }

  return precognitionEndpointRef.current ? (form as UseHttpPrecognitiveProps<TForm, TResponse>) : form
}
