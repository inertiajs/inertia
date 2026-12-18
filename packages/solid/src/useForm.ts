import {
  CancelToken,
  ErrorValue,
  FormDataErrors,
  FormDataKeys,
  FormDataType,
  FormDataValues,
  Method,
  OptimisticCallback,
  Progress,
  RequestPayload,
  router,
  UrlMethodPair,
  UseFormArguments,
  UseFormSubmitArguments,
  UseFormSubmitOptions,
  UseFormTransformCallback,
  UseFormUtils,
  UseFormWithPrecognitionArguments,
  VisitOptions,
} from '@inertiajs/core'
import type { NamedInputEvent, PrecognitionPath, ValidationConfig, Validator } from 'laravel-precognition'
import { createEffect, createSignal, getOwner } from 'solid-js'
import { cloneFormData } from './cloneFormData'
import useFormState, { SetDataAction, SetDataByKeyValuePair, SetDataByMethod, SetDataByObject } from './useFormState'
import useRemember from './useRemember'

export type { SetDataAction, SetDataByKeyValuePair, SetDataByMethod, SetDataByObject }

type PrecognitionValidationConfig<TKeys> = ValidationConfig & {
  only?: TKeys[] | Iterable<TKeys> | ArrayLike<TKeys>
}

export interface InertiaFormProps<TForm extends Record<string, any>> {
  readonly data: TForm
  readonly isDirty: boolean
  readonly errors: FormDataErrors<TForm>
  readonly hasErrors: boolean
  readonly processing: boolean
  readonly progress: Progress | null
  readonly wasSuccessful: boolean
  readonly recentlySuccessful: boolean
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
  submit: (...args: UseFormSubmitArguments) => void
  get: (url: string, options?: UseFormSubmitOptions) => void
  post: (url: string, options?: UseFormSubmitOptions) => void
  put: (url: string, options?: UseFormSubmitOptions) => void
  patch: (url: string, options?: UseFormSubmitOptions) => void
  delete: (url: string, options?: UseFormSubmitOptions) => void
  query: (url: string, options?: UseFormSubmitOptions) => void
  cancel: () => void
  dontRemember: <K extends FormDataKeys<TForm>>(...fields: K[]) => InertiaFormProps<TForm>
  optimistic: <TProps>(callback: OptimisticCallback<TProps>) => InertiaFormProps<TForm>
  withPrecognition: (...args: UseFormWithPrecognitionArguments) => InertiaPrecognitiveFormProps<TForm>
}

export interface InertiaFormValidationProps<TForm extends Record<string, any>> {
  invalid: <K extends FormDataKeys<TForm>>(field: K) => boolean
  setValidationTimeout: (duration: number) => InertiaPrecognitiveFormProps<TForm>
  touch: <K extends FormDataKeys<TForm>>(
    field: K | NamedInputEvent | Array<K>,
    ...fields: K[]
  ) => InertiaPrecognitiveFormProps<TForm>
  touched: <K extends FormDataKeys<TForm>>(field?: K) => boolean
  valid: <K extends FormDataKeys<TForm>>(field: K) => boolean
  validate: <K extends FormDataKeys<TForm> | PrecognitionPath<TForm>>(
    field?: K | NamedInputEvent | PrecognitionValidationConfig<K>,
    config?: PrecognitionValidationConfig<K>,
  ) => InertiaPrecognitiveFormProps<TForm>
  validateFiles: () => InertiaPrecognitiveFormProps<TForm>
  readonly validating: boolean
  validator: () => Validator
  withAllErrors: () => InertiaPrecognitiveFormProps<TForm>
  withoutFileValidation: () => InertiaPrecognitiveFormProps<TForm>
  setErrors: (errors: FormDataErrors<TForm>) => InertiaPrecognitiveFormProps<TForm>
  forgetError: <K extends FormDataKeys<TForm> | NamedInputEvent>(field: K) => InertiaPrecognitiveFormProps<TForm>
}

export type InertiaForm<TForm extends Record<string, any>> = InertiaFormProps<TForm>
export type InertiaPrecognitiveFormProps<TForm extends Record<string, any>> = InertiaFormProps<TForm> &
  InertiaFormValidationProps<TForm>

export default function useForm<TForm extends FormDataType<TForm>>(
  method: Method | (() => Method),
  url: string | (() => string),
  data: TForm | (() => TForm),
): InertiaPrecognitiveFormProps<TForm>
export default function useForm<TForm extends FormDataType<TForm>>(
  urlMethodPair: UrlMethodPair | (() => UrlMethodPair),
  data: TForm | (() => TForm),
): InertiaPrecognitiveFormProps<TForm>
export default function useForm<TForm extends FormDataType<TForm>>(
  rememberKey: string | null | undefined,
  data: TForm | (() => TForm),
): InertiaFormProps<TForm>
export default function useForm<TForm extends FormDataType<TForm>>(data: TForm | (() => TForm)): InertiaFormProps<TForm>
export default function useForm<TForm extends FormDataType<TForm>>(): InertiaFormProps<TForm>
export default function useForm<TForm extends FormDataType<TForm>>(
  ...args: UseFormArguments<TForm>
): InertiaFormProps<TForm> | InertiaPrecognitiveFormProps<TForm> {
  const { rememberKey, data, precognitionEndpoint } = UseFormUtils.parseUseFormArguments<TForm>(...args)

  let cancelToken: CancelToken | null = null
  let inFlightCount = 0
  let excludeKeys: FormDataKeys<TForm>[] = []
  const [excludeKeysVersion, setExcludeKeysVersion] = createSignal(0)
  let pendingOptimistic: OptimisticCallback | null = null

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
    precognitionEndpointRef,
    dataRef,
    isMounted,
    setProcessing,
    setProgress,
    markAsSuccessful,
    clearErrors,
    setError,
    defaultsCalledInOnSuccessRef,
    resetBeforeSubmit,
    finishProcessing,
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

  const submit = (...submitArgs: UseFormSubmitArguments) => {
    const { method, url, options } = UseFormUtils.parseSubmitArguments(submitArgs, precognitionEndpointRef.current)

    defaultsCalledInOnSuccessRef.current = false
    let requestCancelToken: CancelToken | null = null
    // Track per-request start and finish: synchronous cancellation inside `onCancelToken`
    // fires `onFinish` before `onStart` in `@inertiajs/core` (and never fires `onFinish` again),
    // so guard both directions to prevent `inFlightCount` underflow or permanent wedge.
    let requestStarted = false
    let requestFinished = false

    const _options: VisitOptions = {
      ...options,
      onCancelToken: (token) => {
        requestCancelToken = token
        cancelToken = token

        return options.onCancelToken?.(token)
      },
      onBefore: (visit) => {
        resetBeforeSubmit()

        return options.onBefore?.(visit)
      },
      onStart: (visit) => {
        if (!requestStarted && !requestFinished && !visit?.cancelled && !visit?.interrupted) {
          requestStarted = true
          inFlightCount += 1
          setProcessing(true)
        }

        return options.onStart?.(visit)
      },
      onProgress: (event) => {
        if (cancelToken === requestCancelToken) {
          setProgress(event || null)
        }

        return options.onProgress?.(event)
      },
      onSuccess: async (page) => {
        if (isMounted.current) {
          markAsSuccessful()
        }

        const onSuccess = options.onSuccess ? await options.onSuccess(page) : null

        if (isMounted.current && !defaultsCalledInOnSuccessRef.current) {
          setDefaultsState(() => cloneFormData(dataRef.current))
        }

        return onSuccess
      },
      onError: (errors) => {
        if (isMounted.current) {
          clearErrors()
          setError(errors as FormDataErrors<TForm>)
        }

        return options.onError?.(errors)
      },
      onCancel: () => {
        return options.onCancel?.()
      },
      onFinish: (visit) => {
        requestFinished = true
        if (requestStarted) {
          requestStarted = false
          inFlightCount = Math.max(0, inFlightCount - 1)
        }

        // Keep `processing` active until all overlapping visits settle (e.g. `async: true`).
        if (isMounted.current && inFlightCount === 0) {
          finishProcessing()
        }

        if (cancelToken === requestCancelToken) {
          cancelToken = null
        }

        return options.onFinish?.(visit)
      },
    }

    _options.optimistic = _options.optimistic ?? pendingOptimistic ?? undefined
    pendingOptimistic = null

    const transformedData = transformRef.current(cloneFormData(dataRef.current)) as RequestPayload

    if (method === 'delete') {
      router.delete(url, { ..._options, data: transformedData })
    } else {
      router[method](url, transformedData, _options)
    }
  }

  const cancel = () => {
    if (cancelToken) {
      cancelToken.cancel()
    }
  }

  const submitMethods = {
    get: (url: string, options: VisitOptions = {}) => submit('get', url, options),
    post: (url: string, options: VisitOptions = {}) => submit('post', url, options),
    put: (url: string, options: VisitOptions = {}) => submit('put', url, options),
    patch: (url: string, options: VisitOptions = {}) => submit('patch', url, options),
    delete: (url: string, options: VisitOptions = {}) => submit('delete', url, options),
    query: (url: string, options: VisitOptions = {}) => submit('query', url, options),
  }

  Object.assign(baseForm, {
    submit,
    ...submitMethods,
    cancel,
    dontRemember: <K extends FormDataKeys<TForm>>(...keys: K[]) => {
      excludeKeys = keys
      if (setupComplete) {
        setExcludeKeysVersion((v) => v + 1)
      }
      return form
    },
    optimistic: <TProps>(callback: OptimisticCallback<TProps>) => {
      pendingOptimistic = callback as OptimisticCallback
      return form
    },
  })

  const form = baseForm as unknown as InertiaFormProps<TForm>

  const originalWithPrecognition = baseForm.withPrecognition
  form.withPrecognition = (...precogArgs: UseFormWithPrecognitionArguments): InertiaPrecognitiveFormProps<TForm> => {
    originalWithPrecognition(...precogArgs)
    return form as InertiaPrecognitiveFormProps<TForm>
  }

  return precognitionEndpointRef.current ? (form as InertiaPrecognitiveFormProps<TForm>) : form
}
