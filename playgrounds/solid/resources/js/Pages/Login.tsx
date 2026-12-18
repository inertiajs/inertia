import { Head } from '@inertiajs/solid'

const Login = () => {
  return (
    <>
      <Head title="Login" />
      <h1 class="text-3xl">Login</h1>
      <p class="mt-6">
        You made a <code>POST</code> request to the logout endpoint and were redirected to the login page.
      </p>
    </>
  )
}

export default Login
