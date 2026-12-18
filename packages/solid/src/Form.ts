import {
  FormComponentProps,
  FormComponentRef,
  FormComponentResetSymbol,
  FormComponentSlotProps,
  FormDataConvertible,
  formDataToObject,
  isUrlMethodPair,
  mergeDataIntoQueryString,
  Method,
  observeFormChanges,
  resetFormFields,
  resolveUrlMethodPairComponent,
  UseFormUtils,
  VisitOptions,
} from '@inertiajs/core'
import { createComponent, dynamic, isServer, JSX } from '@solidjs/web'
import { isEqual } from 'es-toolkit'
import { ValidationConfig } from 'laravel-precognition'
import { createContext, createEffect, createMemo, createSignal, merge, omit, onSettled, useContext } from 'solid-js'
import { config } from './config'
import { isSolidAccessor } from './isSolidAccessor'
import useForm from './useForm'

export type InertiaFormComponentProps<TForm extends object = Record<string, any>> = FormComponentProps<TForm> &
  Omit<JSX.FormHTMLAttributes<HTMLFormElement>, keyof FormComponentProps | 'children' | 'ref'> & {
    ref?: JSX.Ref<FormComponentRef<TForm>>
    children?: JSX.Element | ((props: FormComponentSlotProps<TForm>) => JSX.Element)
  }

type FormSubmitOptions = Omit<VisitOptions, 'data' | 'onPrefetched' | 'onPrefetching'>
type FormSubmitter = HTMLElement | null

const noop = () => undefined

const FormContext = createContext<unknown>(null)

export function useFormContext<TForm extends object = Record<string, any>>(): FormComponentRef<TForm> | undefined {
  const ctx = useContext(FormContext)
  return (ctx ?? undefined) as FormComponentRef<TForm> | undefined
}

const FORM_PROP_KEYS = [
  'action',
  'method',
  'headers',
  'queryStringArrayFormat',
  'errorBag',
  'showProgress',
  'transform',
  'optimistic',
  'options',
  'onStart',
  'onProgress',
  'onFinish',
  'onBefore',
  'onBeforeUpdate',
  'onCancel',
  'onSuccess',
  'onError',
  'onHttpException',
  'onNetworkError',
  'onFlash',
  'onCancelToken',
  'onSubmitComplete',
  'disableWhileProcessing',
  'cancelOnUnmount',
  'resetOnError',
  'resetOnSuccess',
  'setDefaultsOnSuccess',
  'invalidateCacheTags',
  'validateFiles',
  'validationTimeout',
  'withAllErrors',
  'component',
  'instant',
  'ref',
  'children',
] as const

export default function Form<TForm extends object = Record<string, any>>(
  props: InertiaFormComponentProps<TForm>,
): JSX.Element {
  let formElement: HTMLFormElement | undefined
  let defaultData: FormData = new FormData()
  let dirtyTimeoutId: ReturnType<typeof setTimeout> | undefined
  const [isDirty, setIsDirty] = createSignal(false)

  const resolvedMethod = createMemo<Method>(() => {
    const action = props.action ?? ''
    const method = props.method ?? 'get'
    return isUrlMethodPair(action) ? action.method : (method.toLowerCase() as Method)
  })

  const resolvedAction = createMemo<string>(() => {
    const action = props.action ?? ''
    return isUrlMethodPair(action) ? action.url : action
  })

  const resolvedComponent = createMemo<string | null>(() => {
    if (props.component) {
      return props.component
    }

    const action = props.action ?? ''
    if (props.instant && isUrlMethodPair(action)) {
      return resolveUrlMethodPairComponent(action)
    }

    return null
  })

  const getFormData = (submitter?: FormSubmitter): FormData =>
    formElement ? new FormData(formElement, submitter) : new FormData()

  const getData = (submitter?: FormSubmitter): Record<string, FormDataConvertible> =>
    formDataToObject(getFormData(submitter))

  const getUrlAndData = (submitter?: FormSubmitter): [string, Record<string, FormDataConvertible>] => {
    return mergeDataIntoQueryString(
      resolvedMethod(),
      resolvedAction(),
      getData(submitter),
      props.queryStringArrayFormat ?? 'brackets',
    )
  }

  const getTransformedData = (): Record<string, FormDataConvertible> => {
    const [_url, data] = getUrlAndData()
    return (props.transform ? props.transform(data as TForm) : data) as Record<string, FormDataConvertible>
  }

  const form = useForm<Record<string, any>>({}).withPrecognition(
    () => resolvedMethod(),
    () => getUrlAndData()[0],
  )

  form.transform(getTransformedData)

  const updateDirtyState = (event?: Event) => {
    const isReset = event?.type === 'reset'

    if (isReset && (event as CustomEvent).detail?.[FormComponentResetSymbol]) {
      event.preventDefault()
    }

    if (dirtyTimeoutId !== undefined) {
      clearTimeout(dirtyTimeoutId)
    }

    dirtyTimeoutId = setTimeout(() => {
      dirtyTimeoutId = undefined
      setIsDirty(isReset ? false : !isEqual(getData(), formDataToObject(defaultData)))
    }, 0)
  }

  const clearErrors = (...names: string[]) => {
    form.clearErrors(...names)
    return form
  }

  const defaults = () => {
    defaultData = getFormData()
    setIsDirty(false)
  }

  const reset = (...fields: string[]) => {
    if (formElement) {
      resetFormFields(formElement, defaultData, fields)
    }

    form.reset(...fields)
  }

  const resetAndClearErrors = (...fields: string[]) => {
    clearErrors(...fields)
    reset(...fields)
  }

  const maybeReset = (resetOption: boolean | string[] | undefined) => {
    if (!resetOption) {
      return
    }

    if (resetOption === true) {
      reset()
    } else if (resetOption.length > 0) {
      reset(...resetOption)
    }
  }

  const submit = (submitter?: FormSubmitter) => {
    const [url, data] = getUrlAndData(submitter)
    const formTarget = (submitter as HTMLButtonElement | HTMLInputElement | null)?.getAttribute('formtarget')

    if (formTarget === '_blank' && resolvedMethod() === 'get') {
      window.open(url, '_blank')
      return
    }

    const onSuccessProp = props.onSuccess ?? noop
    const onErrorProp = props.onError ?? noop
    const onSubmitCompleteProp = props.onSubmitComplete ?? noop

    const submitOptions: FormSubmitOptions = {
      headers: props.headers ?? {},
      queryStringArrayFormat: props.queryStringArrayFormat ?? 'brackets',
      errorBag: props.errorBag ?? null,
      showProgress: props.showProgress ?? true,
      invalidateCacheTags: props.invalidateCacheTags ?? [],
      component: resolvedComponent(),
      optimistic: props.optimistic ? (pageProps) => props.optimistic!(pageProps, data as TForm) : undefined,
      onCancelToken: props.onCancelToken ?? noop,
      onBefore: props.onBefore ?? noop,
      onBeforeUpdate: props.onBeforeUpdate ?? noop,
      onStart: props.onStart ?? noop,
      onProgress: props.onProgress ?? noop,
      onFinish: props.onFinish ?? noop,
      onCancel: props.onCancel ?? noop,
      onHttpException: props.onHttpException ?? noop,
      onNetworkError: props.onNetworkError ?? noop,
      onFlash: props.onFlash ?? noop,
      onSuccess: async (...args) => {
        const result = await onSuccessProp(...args)
        onSubmitCompleteProp({
          reset,
          defaults,
        })
        maybeReset(props.resetOnSuccess)

        if (props.setDefaultsOnSuccess === true) {
          defaults()
        }

        return result
      },
      onError(...args) {
        onErrorProp(...args)
        maybeReset(props.resetOnError)
      },
      ...props.options,
    }

    form.transform(
      () => (props.transform ? props.transform(data as TForm) : data) as Record<string, FormDataConvertible>,
    )
    // Restore the live DOM transformer even if `props.transform` or `form.submit` throws
    // synchronously, so subsequent Precognition `validate()` calls do not read a stale snapshot.
    try {
      form.submit(resolvedMethod(), url, submitOptions)
    } finally {
      form.transform(getTransformedData)
    }
  }

  const exposed: FormComponentSlotProps<TForm> = {
    get errors() {
      return form.errors as any
    },
    get hasErrors() {
      return form.hasErrors
    },
    get processing() {
      return form.processing
    },
    get progress() {
      return form.progress
    },
    get wasSuccessful() {
      return form.wasSuccessful
    },
    get recentlySuccessful() {
      return form.recentlySuccessful
    },
    get isDirty() {
      return isDirty()
    },
    clearErrors: clearErrors as any,
    resetAndClearErrors: resetAndClearErrors as any,
    setError: form.setError as any,
    reset: reset as any,
    submit: () => submit(),
    cancel: form.cancel,
    defaults,
    getData: getData as unknown as () => TForm,
    getFormData,
    validator: () => form.validator(),
    get validating() {
      return form.validating
    },
    valid: form.valid as any,
    invalid: form.invalid as any,
    validate: (field?: any, validationConfig?: ValidationConfig) =>
      form.validate(...UseFormUtils.mergeHeadersForValidation(field, validationConfig, props.headers ?? {})),
    touch: form.touch as any,
    touched: form.touched as any,
  }

  onSettled(() => {
    if (isServer || !formElement) {
      return
    }

    defaultData = getFormData()
    form.setDefaults(getData())

    const formEvents: Array<keyof HTMLElementEventMap> = ['input', 'change', 'reset']
    formEvents.forEach((e) => formElement!.addEventListener(e, updateDirtyState))

    const stopObservingChanges = observeFormChanges(formElement, updateDirtyState)

    return () => {
      stopObservingChanges()
      formEvents.forEach((e) => formElement?.removeEventListener(e, updateDirtyState))

      if (dirtyTimeoutId !== undefined) {
        clearTimeout(dirtyTimeoutId)
        dirtyTimeoutId = undefined
      }

      if (props.cancelOnUnmount) {
        form.cancel()
      }
    }
  })

  createEffect(
    () => props.validationTimeout ?? 1500,
    (timeout) => {
      if (!isServer) {
        form.setValidationTimeout(timeout)
      }
    },
  )

  createEffect(
    () => props.validateFiles ?? false,
    (shouldValidateFiles) => {
      if (isServer) {
        return
      }
      if (shouldValidateFiles) {
        form.validateFiles()
      } else {
        form.withoutFileValidation()
      }
    },
  )

  createEffect(
    () => props.withAllErrors ?? config.get('form.withAllErrors'),
    (shouldUseAllErrors) => {
      if (!isServer && shouldUseAllErrors) {
        form.withAllErrors()
      }
    },
  )

  const htmlProps = omit(props, ...FORM_PROP_KEYS)

  const FormTag = dynamic(() => 'form', { static: true })

  return createComponent(FormContext, {
    value: exposed as FormComponentRef<TForm>,
    get children() {
      return createComponent(
        FormTag,
        merge(htmlProps, {
          ref: (el: HTMLFormElement) => {
            formElement = el
            const assign = (r: JSX.Ref<FormComponentRef<TForm>>) => {
              if (typeof r === 'function') {
                r(exposed as FormComponentRef<TForm>)
              } else if (Array.isArray(r)) {
                r.forEach(assign)
              }
            }
            assign(props.ref)
          },
          get action() {
            return resolvedAction()
          },
          get method() {
            return resolvedMethod()
          },
          onSubmit: (event: SubmitEvent) => {
            event.preventDefault()
            submit(event.submitter)
          },
          // Solid 2.0 `merge()` lets right-hand `undefined` override left-hand keys,
          // so forward `htmlProps.inert` explicitly instead of returning `undefined`.
          get inert() {
            return (props.disableWhileProcessing && form.processing) || htmlProps.inert ? true : undefined
          },
          get children() {
            const ch = props.children
            return typeof ch === 'function' && !isSolidAccessor(ch) ? ch(exposed) : ch
          },
        }) as any,
      )
    },
  })
}
