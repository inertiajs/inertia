import { createContext, useContext } from 'solid-js'

type WithAppValue = {
  injected: string
  locale: string
  component: string
}

const defaultWithAppValue: WithAppValue = {
  injected: 'not-injected',
  locale: 'not-injected',
  component: 'not-injected',
}

export const WithAppContext = createContext<WithAppValue | null>(null)

export default () => {
  const withAppValue = useContext(WithAppContext) ?? defaultWithAppValue

  return (
    <div>
      <h1 data-testid="with-app-title">SSR WithApp</h1>
      <p data-testid="with-app-value">Value: {withAppValue.injected}</p>
      <p data-testid="with-app-locale">Locale: {withAppValue.locale}</p>
      <p data-testid="with-app-component">Component: {withAppValue.component}</p>
    </div>
  )
}
