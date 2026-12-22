import {
  CancelToken,
  config,
  containsBigInt,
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
  stringifyJson,
  UrlMethodPair,
  UseFormArguments,
  UseFormTransformCallback,
  UseFormUtils,
  UseFormWithPrecognitionArguments,
  UseHttpSubmitArguments,
  UseHttpSubmitOptions,
} from '@inertiajs/core'
import { cloneDeep } from 'es-toolkit'
import { NamedInputEvent, toSimpleValidationErrors, ValidationConfig, Validator } from 'laravel-precognition'
import { useCallback, useMemo, useRef, useState } from 'react'
import useFormState, { SetDataAction } from './useFormState'
import useRemember from './useRemember'

type PrecognitionValidationConfig<TKeys> = ValidationConfig & {
  only?: TKeys[] | Iterable<TKeys> | ArrayLike<TKeys>
}

export interface UseHttpProps<TForm extends object, TResponse = unknown> {
  data: TForm
  isDirty: boolean
  errors: FormDataErrors<TForm>
  hasErrors: boolean
  processing: boolean
  progress: Progress | null
  wasSuccessful: boolean
  recentlySuccessful: boolean
  response: TResponse | null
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
  validating: boolean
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

  // Resolve initial data for remember functionality hooks
  const initialDefaults = typeof data === 'function' ? cloneDeep(data()) : cloneDeep(data)

  const abortController = useRef<AbortController | null>(null)
  const excludeKeysRef = useRef<FormDataKeys<TForm>[]>([])
  const pendingOptimisticRef = useRef<((currentData: TForm) => Partial<TForm>) | null>(null)
  const [response, setResponse] = useState<TResponse | null>(null)

  // For remember functionality, we need custom state hooks
  const useDataState = rememberKey
    ? () => useRemember<TForm>(initialDefaults, `${rememberKey}:data`, excludeKeysRef)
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

  const submit = useCallback(
    async (method: Method, url: string, options: UseHttpSubmitOptions<TResponse, TForm>): Promise<TResponse> => {
      const onBefore = options.onBefore?.()

      if (onBefore === false) {
        return Promise.reject(new Error('Request cancelled by onBefore'))
      }

      defaultsCalledInOnSuccessRef.current = false

      if (isMounted.current) {
        resetBeforeSubmit()
      }

      const controller = new AbortController()
      abortController.current = controller

      const cancelToken: CancelToken = {
        cancel: () => controller.abort(),
      }

      options.onCancelToken?.(cancelToken)

      options.optimistic = options.optimistic ?? pendingOptimisticRef.current ?? undefined
      pendingOptimisticRef.current = null

      let snapshot: TForm | undefined

      if (options.optimistic) {
        snapshot = cloneDeep(dataRef.current)
        const optimisticData = options.optimistic(cloneDeep(snapshot))

        baseForm.setData((current: TForm) => ({ ...current, ...optimisticData }))
      }

      if (isMounted.current) {
        setProcessing(true)
      }

      options.onStart?.()

      const transformedData = transformRef.current(dataRef.current)
      const useFormData = hasFiles(transformedData as Record<string, FormDataConvertible>)

      let requestUrl = url
      let requestData: unknown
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
          // Request handlers run before the body is encoded, so they receive a copy of the form data
          requestData = containsBigInt(transformedData) ? stringifyJson(transformedData) : cloneDeep(transformedData)
          contentType = 'application/json'
        }
      }

      try {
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
            if (isMounted.current) {
              setProgress(event)
            }

            options.onProgress?.(event)
          },
        })

        const responseData = (httpResponse.data ? JSON.parse(httpResponse.data) : null) as TResponse

        if (httpResponse.status >= 200 && httpResponse.status < 300) {
          if (isMounted.current) {
            markAsSuccessful()
            setResponse(responseData)
          }

          options.onSuccess?.(responseData, httpResponse)

          if (isMounted.current && !defaultsCalledInOnSuccessRef.current) {
            baseForm.setData((data: TForm) => {
              setDefaultsState(cloneDeep(data))
              return data
            })
          }

          return responseData
        }

        throw new HttpResponseError(`Request failed with status ${httpResponse.status}`, httpResponse)
      } catch (error: unknown) {
        if (snapshot && isMounted.current) {
          baseForm.setData(snapshot)
        }

        if (error instanceof HttpResponseError) {
          if (error.response.status === 422) {
            const responseData = JSON.parse(error.response.data)
            const validationErrors = responseData.errors || {}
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

        options.onNetworkError?.(error instanceof Error ? error : new Error('Unknown error'))

        throw error
      } finally {
        if (isMounted.current) {
          finishProcessing()
        }

        if (abortController.current === controller) {
          abortController.current = null
        }

        options.onFinish?.()
      }
    },
    [clearErrors, setError],
  )

  const cancel = useCallback(() => {
    if (abortController.current) {
      abortController.current.abort()
    }
  }, [])

  const submitWithArgs = useCallback(
    (...args: UseHttpSubmitArguments<TResponse, TForm>): Promise<TResponse> => {
      const parsed = UseFormUtils.parseSubmitArguments(args as any, precognitionEndpointRef.current)

      return submit(parsed.method, parsed.url, parsed.options as UseHttpSubmitOptions<TResponse, TForm>)
    },
    [submit],
  )

  const submitMethods = useMemo(
    () => ({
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
    }),
    [submit],
  )

  // Add useHttp-specific methods to the form object
  Object.assign(baseForm, {
    response,
    submit: submitWithArgs,
    ...submitMethods,
    cancel,
    dontRemember: <K extends FormDataKeys<TForm>>(...keys: K[]) => {
      excludeKeysRef.current = keys
      return form
    },

    optimistic: (callback: (currentData: TForm) => Partial<TForm>) => {
      pendingOptimisticRef.current = callback
      return form
    },

    withAllErrors: () => {
      withAllErrors.enable()
      return form
    },
  })

  // Cast to the full form type (baseForm now has HTTP methods)
  const form = baseForm as unknown as UseHttpProps<TForm, TResponse>

  // Wrap withPrecognition to return the correct type with HTTP methods
  const originalWithPrecognition = baseForm.withPrecognition
  form.withPrecognition = (...args: UseFormWithPrecognitionArguments): UseHttpPrecognitiveProps<TForm, TResponse> => {
    originalWithPrecognition(...args)
    return form as UseHttpPrecognitiveProps<TForm, TResponse>
  }

  return precognitionEndpointRef.current ? (form as UseHttpPrecognitiveProps<TForm, TResponse>) : form
}
