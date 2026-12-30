'use client'

import { useActionState } from 'react'
import { login } from './actions'

export default function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined)
  return (
    <main className="bd-login">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo/BLACK LOGO.png" alt="After the Flash" className="bd-logo" />
      <h1>Boards</h1>
      <form action={action}>
        <label htmlFor="pw" className="bd-sr">Password</label>
        <input id="pw" name="password" type="password" autoComplete="current-password" placeholder="Password" required autoFocus />
        <button type="submit" disabled={pending}>{pending ? 'Checking…' : 'Enter'}</button>
        {state?.error && <p role="alert" className="bd-err">{state.error}</p>}
      </form>
    </main>
  )
}
