import {
  Errors,
  ErrorValue,
  FormDataErrors,
  FormDataKeys,
  FormDataValues,
  Progress,
  UrlMethodPair,
  UseFormTransformCallback,
  UseFormUtils,
  UseFormWithPrecognitionArguments,
} from '@inertiajs/core'
import { isEqual } from 'es-toolkit'
import { get, has, set, toPath } from 'es-toolkit/compat'
import {
  createValidator,
  NamedInputEvent,
  resolveName,
  toSimpleValidationErrors,
  ValidationConfig,
  Validator,
} from 'laravel-precognition'
import {
  Accessor,
  createMemo,
  createSignal,
  createStore,
  getOwner,
  onCleanup,
  reconcile,
  Setter,
  untrack,
} from 'solid-js'
import { cloneFormData } from './cloneFormData'
import { config } from './config'

export type SetDataByObject<TForm> = (data: Partial<TForm>) => void
/**
 * Callback updater supporting both immutable returns (`(prev) => ({ ...prev, ... })`)
 * and SolidJS 2.0 block draft mutators (`(draft) => { draft.field = value }`).
 *
 * **Note:** Any returned plain object/array matching the root form's kind replaces
 * the root form, so draft mutations whose expression evaluates to a plain object
 * (e.g. `d.items.pop()` on objects or `d.user = { ... }`) must use a block body.
 */
export type SetDataByMethod<TForm> = (data: (previousData: TForm) => TForm | void) => void
export type SetDataByKeyValuePair<TForm> = <K extends FormDataKeys<TForm>>(
  key: K,
  value: FormDataValues<TForm, K>,
) => void
export type SetDataAction<TForm extends Record<any, any>> = SetDataByObject<TForm> &
  SetDataByMethod<TForm> &
  SetDataByKeyValuePair<TForm>

type PrecognitionValidationConfig<TKeys> = ValidationConfig & {
  only?: TKeys[] | Iterable<TKeys> | ArrayLike<TKeys>
}

export interface FormStateProps<TForm extends object> {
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
  withPrecognition: (...args: UseFormWithPrecognitionArguments) => FormStateWithPrecognition<TForm>
}

export interface FormStateValidationProps<TForm extends object> {
  invalid: <K extends FormDataKeys<TForm>>(field: K) => boolean
  setValidationTimeout: (duration: number) => FormStateWithPrecognition<TForm>
  touch: <K extends FormDataKeys<TForm>>(
    field: K | NamedInputEvent | Array<K>,
    ...fields: K[]
  ) => FormStateWithPrecognition<TForm>
  touched: <K extends FormDataKeys<TForm>>(field?: K) => boolean
  valid: <K extends FormDataKeys<TForm>>(field: K) => boolean
  validate: <K extends FormDataKeys<TForm>>(
    field?: K | NamedInputEvent | PrecognitionValidationConfig<K>,
    config?: PrecognitionValidationConfig<K>,
  ) => FormStateWithPrecognition<TForm>
  validateFiles: () => FormStateWithPrecognition<TForm>
  readonly validating: boolean
  validator: () => Validator
  withAllErrors: () => FormStateWithPrecognition<TForm>
  withoutFileValidation: () => FormStateWithPrecognition<TForm>
  setErrors: (errors: FormDataErrors<TForm>) => FormStateWithPrecognition<TForm>
  forgetError: <K extends FormDataKeys<TForm> | NamedInputEvent>(field: K) => FormStateWithPrecognition<TForm>
}

export type FormState<TForm extends object> = FormStateProps<TForm>
export type FormStateWithPrecognition<TForm extends object> = FormStateProps<TForm> & FormStateValidationProps<TForm>

export interface UseFormStateOptions<TForm extends object> {
  data: TForm | (() => TForm)
  precognitionEndpoint?: (() => UrlMethodPair) | null
  useDataState?: (initialData: TForm) => [Accessor<TForm>, Setter<TForm>]
  useErrorsState?: () => [Accessor<FormDataErrors<TForm>>, Setter<FormDataErrors<TForm>>]
}

export interface UseFormStateReturn<TForm extends object> {
  form: FormState<TForm>
  setDefaultsState: Setter<TForm>
  transformRef: { current: UseFormTransformCallback<TForm> }
  precognitionEndpointRef: { current: (() => UrlMethodPair) | null }
  dataRef: { current: TForm }
  isMounted: { current: boolean }
  setProcessing: Setter<boolean>
  setProgress: Setter<Progress | null>
  markAsSuccessful: () => void
  clearErrors: (...fields: string[]) => void
  setError: (fieldOrFields: FormDataKeys<TForm> | FormDataErrors<TForm>, maybeValue?: ErrorValue) => void
  defaultsCalledInOnSuccessRef: { current: boolean }
  resetBeforeSubmit: () => void
  finishProcessing: () => void
  withAllErrors: { enabled: () => boolean; enable: () => void }
}

const FORBIDDEN_PATH_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

function isPlainContainer(value: unknown): value is Record<string, unknown> | unknown[] {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  if (Array.isArray(value)) {
    return true
  }
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

const MAX_ARRAY_INDEX = 0xfffffffe

function isArrayIndexKey(segment: string): boolean {
  if (!/^(?:0|[1-9]\d*)$/.test(segment)) {
    return false
  }
  return Number(segment) <= MAX_ARRAY_INDEX
}

function shallowCloneContainer<T extends object>(source: T): T {
  if (Array.isArray(source)) {
    return Object.assign(source.slice(), source) as unknown as T
  }
  const target = Object.getPrototypeOf(source) === null ? Object.create(null) : {}
  return Object.assign(target, source)
}

function setPathImmutable<T extends object>(
  source: T,
  path: string,
  value: unknown,
): { next: T; previousValue: unknown; segments: string[] | null; blocked: boolean } {
  if (FORBIDDEN_PATH_KEYS.has(path)) {
    return { next: source, previousValue: undefined, segments: null, blocked: true }
  }

  if (Object.hasOwn(source, path) || !/[.[\]]/.test(path)) {
    const previousValue = Object.hasOwn(source, path) ? (source as Record<string, unknown>)[path] : undefined
    const next = shallowCloneContainer(source)
    ;(next as Record<string, unknown>)[path] = value
    return { next, previousValue, segments: [path], blocked: false }
  }

  const segments = toPath(path)
  if (segments.length === 0 || segments.some((segment) => FORBIDDEN_PATH_KEYS.has(segment))) {
    return { next: source, previousValue: undefined, segments: null, blocked: true }
  }

  const root = shallowCloneContainer(source)
  let cursor: Record<string, unknown> | unknown[] = root as Record<string, unknown>

  for (let i = 0; i < segments.length - 1; i++) {
    const segment = segments[i]
    const nextSegment = segments[i + 1]
    const existing: unknown = Object.hasOwn(cursor, segment) ? (cursor as Record<string, unknown>)[segment] : undefined
    const nextContainer: Record<string, unknown> | unknown[] = isPlainContainer(existing)
      ? shallowCloneContainer(existing)
      : isArrayIndexKey(nextSegment)
        ? []
        : {}
    ;(cursor as Record<string, unknown>)[segment] = nextContainer
    cursor = nextContainer
  }

  const leaf = segments[segments.length - 1]
  const previousValue = Object.hasOwn(cursor, leaf) ? (cursor as Record<string, unknown>)[leaf] : undefined
  ;(cursor as Record<string, unknown>)[leaf] = value

  return { next: root, previousValue, segments, blocked: false }
}

function applyPathToDraft(
  draft: Record<string, unknown>,
  segments: string[],
  value: unknown,
  reconcileExistingContainer = false,
): void {
  let cursor: Record<string, unknown> | unknown[] = draft
  for (let i = 0; i < segments.length - 1; i++) {
    const segment = segments[i]
    const nextSegment = segments[i + 1]
    const existing: unknown = Object.hasOwn(cursor, segment) ? (cursor as Record<string, unknown>)[segment] : undefined
    if (!isPlainContainer(existing)) {
      ;(cursor as Record<string, unknown>)[segment] = isArrayIndexKey(nextSegment) ? [] : {}
    }
    cursor = (cursor as Record<string, unknown>)[segment] as Record<string, unknown> | unknown[]
  }
  const leaf = segments[segments.length - 1]
  if (reconcileExistingContainer) {
    const existingLeaf: unknown = Object.hasOwn(cursor, leaf) ? (cursor as Record<string, unknown>)[leaf] : undefined
    if (isPlainContainer(existingLeaf) && Array.isArray(existingLeaf) === Array.isArray(value)) {
      // Reconcile only the replaced nested container (O(subtree)) rather than the whole
      // root form so unchanged sibling keys inside it do not re-run.
      reconcile(value as Record<string, unknown>, null)(existingLeaf as Record<string, unknown>)
      return
    }
  }
  ;(cursor as Record<string, unknown>)[leaf] = value
}

export default function useFormState<TForm extends object>(
  options: UseFormStateOptions<TForm>,
): UseFormStateReturn<TForm> {
  const { data: dataOption, useDataState, useErrorsState } = options

  const isDataFunction = typeof dataOption === 'function'
  const resolveData = () => (isDataFunction ? (dataOption as () => TForm)() : dataOption)

  const initialData = untrack(() => cloneFormData(resolveData()))

  const isMounted = { current: true }
  const precognitionEndpointRef = { current: options.precognitionEndpoint ?? null }

  const initialDefaultsValue = cloneFormData(initialData)
  const defaultsRef = { current: initialDefaultsValue }
  const [defaults, setDefaultsSignal] = createSignal<TForm>(initialDefaultsValue as Exclude<TForm, Function>)
  const setDefaultsState: Setter<TForm> = ((value: unknown) => {
    const next = typeof value === 'function' ? (value as (prev: TForm) => TForm)(defaultsRef.current) : (value as TForm)
    defaultsRef.current = next
    return setDefaultsSignal(() => next as Exclude<TForm, Function>)
  }) as Setter<TForm>

  const [rememberedData, setRememberedData] = useDataState
    ? useDataState(cloneFormData(initialData))
    : [undefined, undefined]
  const [rememberedErrors, setRememberedErrors] = useErrorsState ? useErrorsState() : [undefined, undefined]

  const initialPlainData = rememberedData ? untrack(() => cloneFormData(rememberedData())) : cloneFormData(initialData)
  const initialPlainErrors = rememberedErrors
    ? untrack(() => cloneFormData(rememberedErrors()))
    : ({} as FormDataErrors<TForm>)

  const dataRef = { current: initialPlainData }
  const errorsRef = { current: initialPlainErrors }

  // Fine-grained Solid 2.0 stores backed by plain-object refs so synchronous
  // read-after-write, isEqual, cloneDeep, and router.remember always see
  // unproxied snapshots while field readers only track the properties they read.
  const [dataStore, setDataStore] = createStore<TForm>(cloneFormData(initialPlainData) as any)
  const [errorsStore, setErrorsStore] = createStore<FormDataErrors<TForm>>(cloneFormData(initialPlainErrors) as any)
  const [dataVersion, setDataVersion] = createSignal(0)
  const [errorsVersion, setErrorsVersion] = createSignal(0)

  const [processing, setProcessing] = createSignal(false)
  const [progress, setProgress] = createSignal<Progress | null>(null)
  const [wasSuccessful, setWasSuccessful] = createSignal(false)
  const [recentlySuccessful, setRecentlySuccessful] = createSignal(false)

  let recentlySuccessfulTimeoutId: ReturnType<typeof setTimeout> | undefined
  const transformRef = { current: ((d: TForm) => d) as UseFormTransformCallback<TForm> }
  const defaultsCalledInOnSuccessRef = { current: false }

  let validatorInstance: Validator | null = null
  const [validating, setValidating] = createSignal(false)
  const [touchedFields, setTouchedFields] = createSignal<string[]>([])
  const [validFields, setValidFields] = createSignal<string[]>([])
  let withAllErrorsOverride: boolean | null = null
  const withAllErrorsEnabled = () => withAllErrorsOverride ?? config.get('form.withAllErrors')

  if (getOwner()) {
    onCleanup(() => {
      isMounted.current = false
      if (recentlySuccessfulTimeoutId !== undefined) {
        clearTimeout(recentlySuccessfulTimeoutId)
      }
    })
  }

  const commitData = (next: TForm, alreadyCloned = false) => {
    const plain = alreadyCloned ? next : cloneFormData(next)
    // Pass `null` key because user form/error objects can have a changing top-level `id` at the store root.
    setDataStore(reconcile(cloneFormData(plain), null))
    dataRef.current = plain
    setDataVersion((v) => v + 1)
    setRememberedData?.(() => plain as Exclude<TForm, Function>)
  }

  const commitErrors = (next: FormDataErrors<TForm>) => {
    const plain = cloneFormData(next)
    setErrorsStore(reconcile(cloneFormData(plain), null))
    errorsRef.current = plain
    setErrorsVersion((v) => v + 1)
    setRememberedErrors?.(() => plain as Exclude<FormDataErrors<TForm>, Function>)
  }

  const setDataFunction = (keyOrData: FormDataKeys<TForm> | Function | Partial<TForm>, maybeValue?: any) => {
    if (typeof keyOrData === 'string') {
      const nextValue = cloneFormData(maybeValue)
      const {
        next: nextPlain,
        previousValue,
        segments,
        blocked,
      } = setPathImmutable(dataRef.current, keyOrData, nextValue)

      if (blocked || !segments) {
        return
      }

      const shouldReconcileSubtree =
        isPlainContainer(nextValue) &&
        isPlainContainer(previousValue) &&
        Array.isArray(nextValue) === Array.isArray(previousValue)

      // Fine-grained Solid 2.0 draft update along the exact same parsed segments without
      // deep-cloning the whole form or running a full-tree reconcile. Same-kind nested
      // container replacements reconcile only that target subtree.
      const storeValue = cloneFormData(nextValue)
      setDataStore((draft) => {
        applyPathToDraft(draft as Record<string, unknown>, segments, storeValue, shouldReconcileSubtree)
      })

      dataRef.current = nextPlain
      setDataVersion((v) => v + 1)
      setRememberedData?.(() => nextPlain as Exclude<TForm, Function>)
    } else if (typeof keyOrData === 'function') {
      // Run on a cloned plain draft so both Solid 2.0 block draft mutators (returning void)
      // and immutable callbacks (returning a new plain object/array TForm) stay exception-safe,
      // synchronous for `dataRef.current`, and free of leaked store proxies.
      // INVARIANT: Any returned plain container matching the root kind (object/array) replaces
      // the root form; draft mutations that evaluate to a plain object/array of the same kind
      // (e.g. `d.items.pop()` on objects or `d.user = { ... }`) must use a block body `{ ... }`.
      const draft = cloneFormData(dataRef.current)
      const result = (keyOrData as (previousData: TForm) => TForm | void)(draft)
      commitData(isPlainContainer(result) && Array.isArray(result) === Array.isArray(draft) ? (result as TForm) : draft)
    } else {
      commitData(keyOrData as TForm)
    }
  }

  const setDefaultsFunction = (fieldOrFields?: FormDataKeys<TForm> | Partial<TForm>, maybeValue?: unknown) => {
    if (isDataFunction) {
      throw new Error('You cannot call `defaults()` when using a function to define your form data.')
    }

    defaultsCalledInOnSuccessRef.current = true

    let newDefaults = {} as TForm

    if (typeof fieldOrFields === 'undefined') {
      newDefaults = cloneFormData(dataRef.current)
      setDefaultsState(() => newDefaults)
    } else {
      setDefaultsState((currentDefaults) => {
        newDefaults =
          typeof fieldOrFields === 'string'
            ? set(cloneFormData(currentDefaults), fieldOrFields, cloneFormData(maybeValue))
            : Object.assign(cloneFormData(currentDefaults), cloneFormData(fieldOrFields))

        return newDefaults as TForm
      })
    }

    validatorInstance?.defaults(cloneFormData(newDefaults) as Record<string, unknown>)
  }

  const reset = (...fields: string[]) => {
    const resolvedData = isDataFunction ? resolveData() : defaultsRef.current
    const clonedData = cloneFormData(resolvedData)

    if (fields.length === 0) {
      if (isDataFunction) {
        // Clone separately so `defaultsRef.current` and `dataRef.current` never alias.
        setDefaultsState(() => cloneFormData(clonedData))
      }
      commitData(clonedData, true)
    } else {
      if (isDataFunction) {
        setDefaultsState((currentDefaults) => {
          const newDefaults = cloneFormData(currentDefaults)
          ;(fields as Array<FormDataKeys<TForm>>)
            .filter((key) => has(clonedData, key))
            .forEach((key) => {
              set(newDefaults, key, cloneFormData(get(clonedData, key)))
            })
          return newDefaults
        })
      }

      const next = (fields as Array<FormDataKeys<TForm>>)
        .filter((key) => has(clonedData, key))
        .reduce((carry, key) => {
          return set(carry, key, get(clonedData, key))
        }, cloneFormData(dataRef.current))
      commitData(next, true)
    }

    validatorInstance?.reset(...fields)
  }

  const syncErrorsFromValidator = (validator: Validator) => {
    const validationErrors = untrack(withAllErrorsEnabled)
      ? validator.errors()
      : toSimpleValidationErrors(validator.errors())

    commitErrors(validationErrors as FormDataErrors<TForm>)
  }

  const setError = (fieldOrFields: FormDataKeys<TForm> | FormDataErrors<TForm>, maybeValue?: ErrorValue) => {
    if (validatorInstance) {
      const incoming = typeof fieldOrFields === 'string' ? { [fieldOrFields]: maybeValue } : fieldOrFields
      const newErrors = {
        ...validatorInstance.errors(),
        ...incoming,
      }
      validatorInstance.setErrors(cloneFormData(newErrors) as FormDataErrors<TForm>)
      syncErrorsFromValidator(validatorInstance)
      return
    }

    const newErrors = {
      ...errorsRef.current,
      ...(typeof fieldOrFields === 'string' ? { [fieldOrFields]: maybeValue } : fieldOrFields),
    }

    commitErrors(newErrors as FormDataErrors<TForm>)
  }

  const clearErrors = (...fields: string[]) => {
    if (validatorInstance) {
      if (fields.length === 0) {
        validatorInstance.setErrors({})
      } else {
        fields.forEach(validatorInstance.forgetError)
      }
      syncErrorsFromValidator(validatorInstance)
      return
    }

    const currentErrors = errorsRef.current
    const newErrors = Object.keys(currentErrors).reduce(
      (carry, field) => ({
        ...carry,
        ...(fields.length > 0 && !fields.includes(field) ? { [field]: (currentErrors as Errors)[field] } : {}),
      }),
      {},
    )

    commitErrors(newErrors as FormDataErrors<TForm>)
  }

  const resetAndClearErrors = (...fields: string[]) => {
    reset(...fields)
    clearErrors(...fields)
  }

  const markAsSuccessful = () => {
    clearErrors()
    setWasSuccessful(true)
    setRecentlySuccessful(true)

    if (recentlySuccessfulTimeoutId !== undefined) {
      clearTimeout(recentlySuccessfulTimeoutId)
    }

    recentlySuccessfulTimeoutId = setTimeout(() => {
      if (isMounted.current) {
        setRecentlySuccessful(false)
      }
    }, config.get('form.recentlySuccessfulDuration'))
  }

  const resetBeforeSubmit = () => {
    setWasSuccessful(false)
    setRecentlySuccessful(false)
    if (recentlySuccessfulTimeoutId !== undefined) {
      clearTimeout(recentlySuccessfulTimeoutId)
      recentlySuccessfulTimeoutId = undefined
    }
  }

  const finishProcessing = () => {
    setProcessing(false)
    setProgress(null)
  }

  const transformFunction = (callback: UseFormTransformCallback<TForm>) => {
    transformRef.current = callback
  }

  const tap = <T>(value: T, callback: (value: T) => unknown): T => {
    callback(value)
    return value
  }

  const isDirty = createMemo(() => {
    dataVersion()
    return !isEqual(dataRef.current, defaults())
  })
  const hasErrors = createMemo(() => {
    errorsVersion()
    return Object.keys(errorsRef.current).length > 0
  })

  const valid = <K extends FormDataKeys<TForm>>(field: K) => validFields().includes(field as string)
  const invalid = <K extends FormDataKeys<TForm>>(field: K) => (field as string) in errorsStore
  const touched = <K extends FormDataKeys<TForm>>(field?: K) =>
    typeof field === 'string' ? touchedFields().includes(field as string) : touchedFields().length > 0

  const form = {
    get data() {
      return dataStore
    },
    get isDirty() {
      return isDirty()
    },
    get errors() {
      return errorsStore
    },
    get hasErrors() {
      return hasErrors()
    },
    get processing() {
      return processing()
    },
    get progress() {
      return progress()
    },
    get wasSuccessful() {
      return wasSuccessful()
    },
    get recentlySuccessful() {
      return recentlySuccessful()
    },
    setData: setDataFunction,
    transform: transformFunction,
    setDefaults: setDefaultsFunction,
    reset,
    setError,
    clearErrors,
    resetAndClearErrors,
  } as unknown as FormState<TForm>

  const validate = (field?: string | NamedInputEvent | ValidationConfig, validationConfig?: ValidationConfig) => {
    if (typeof field === 'object' && !('target' in field)) {
      validationConfig = field
      field = undefined
    }

    if (field === undefined) {
      validatorInstance!.validate(validationConfig)
    } else {
      const fieldName = resolveName(field)
      const transformedData = transformRef.current(cloneFormData(dataRef.current)) as Record<string, unknown>
      validatorInstance!.validate(fieldName, get(transformedData, fieldName), validationConfig)
    }

    return form
  }

  const withPrecognition = (...args: UseFormWithPrecognitionArguments): FormStateWithPrecognition<TForm> => {
    precognitionEndpointRef.current = UseFormUtils.createWayfinderCallback(...args)

    if (!validatorInstance) {
      const validator = createValidator(
        (client) => {
          const { method, url } = precognitionEndpointRef.current!()
          const currentData = cloneFormData(dataRef.current)
          const transformedData = transformRef.current(currentData) as Record<string, unknown>
          return client[method](url, cloneFormData(transformedData))
        },
        cloneFormData(defaultsRef.current as Record<string, unknown>),
      )

      validatorInstance = validator

      // Seed restored or pre-existing errors before registering listeners so
      // `setError()`/`clearErrors()` do not wipe them and component-setup
      // chaining does not trigger `REACTIVE_WRITE_IN_OWNED_SCOPE`.
      if (Object.keys(errorsRef.current).length > 0) {
        validator.setErrors(cloneFormData(errorsRef.current) as FormDataErrors<TForm>)
      }

      validator
        .on('validatingChanged', () => {
          setValidating(validator.validating())
        })
        .on('validatedChanged', () => {
          setValidFields(validator.valid())
        })
        .on('touchedChanged', () => {
          setTouchedFields(validator.touched())
        })
        .on('errorsChanged', () => {
          syncErrorsFromValidator(validator)
          setValidFields(validator.valid())
        })
    }

    Object.defineProperty(form, 'validating', {
      get: () => validating(),
      enumerable: true,
      configurable: true,
    })

    const precognitiveForm = Object.assign(form, {
      validator: () => validatorInstance!,
      valid,
      invalid,
      touched,
      withoutFileValidation: () => tap(precognitiveForm, () => validatorInstance?.withoutFileValidation()),
      touch: (
        field: FormDataKeys<TForm> | NamedInputEvent | Array<FormDataKeys<TForm>>,
        ...fields: FormDataKeys<TForm>[]
      ) => {
        if (Array.isArray(field)) {
          validatorInstance?.touch(field)
        } else if (typeof field === 'string') {
          validatorInstance?.touch([field, ...fields])
        } else {
          validatorInstance?.touch(field)
        }

        return precognitiveForm
      },
      withAllErrors: () => tap(precognitiveForm, () => (withAllErrorsOverride = true)),
      setValidationTimeout: (duration: number) => tap(precognitiveForm, () => validatorInstance?.setTimeout(duration)),
      validateFiles: () => tap(precognitiveForm, () => validatorInstance?.validateFiles()),
      validate,
      setErrors: (newErrors: FormDataErrors<TForm>) => tap(precognitiveForm, () => form.setError(newErrors)),
      forgetError: (field: FormDataKeys<TForm> | NamedInputEvent) =>
        tap(precognitiveForm, () =>
          form.clearErrors(resolveName(field as string | NamedInputEvent) as FormDataKeys<TForm>),
        ),
    }) as FormStateWithPrecognition<TForm>

    return precognitiveForm
  }

  form.withPrecognition = withPrecognition

  if (precognitionEndpointRef.current) {
    form.withPrecognition(precognitionEndpointRef.current)
  }

  return {
    form,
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
    withAllErrors: {
      enabled: withAllErrorsEnabled,
      enable: () => {
        withAllErrorsOverride = true
      },
    },
  }
}
