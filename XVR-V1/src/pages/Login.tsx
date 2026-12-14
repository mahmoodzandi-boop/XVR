
import { useState } from 'react'
import type { FormEvent } from 'react'
import type { User } from '../types'
import Icon from '../components/Icons'

type LoginResponse = {
  error?: string
  user?: User
  token?: string
}

export default function Login({
  onLogin
}: {
  onLogin: (u: User, token: string) => void
}) {
  const [name, setName] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)

    try {
      const r = await fetch('/api/login', {
        method: 'POST',
        headers: {
          'content-type': 'application/json'
        },
        body: JSON.stringify({ name, pin })
      })

      const d = await r.json() as LoginResponse

      if (!r.ok) {
        throw new Error(d.error || 'ورود ناموفق بود.')
      }

      if (!d.user || typeof d.token !== 'string') {
        throw new Error('پاسخ سرور معتبر نیست.')
      }

      onLogin(d.user, d.token)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'ارتباط با سرور برقرار نشد.'
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login-screen">
      <div className="login-glow" />

      <form className="login-card" onSubmit={submit}>
        <div className="brand-mark">XVR</div>
        <div className="eyebrow">VERJA FUTSAL CLUB</div>

        <h1>به خانه ورجا خوش آمدید</h1>
        <p>ورود اختصاصی بازیکنان و کادر فنی</p>

        <label className="field">
          <span>نام و نام خانوادگی</span>
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            autoComplete="username"
            required
            placeholder="نام کامل خود را وارد کنید"
          />
        </label>

        <label className="field">
          <span>رمز ورود چهاررقمی</span>
          <input
            value={pin}
            onChange={e =>
              setPin(e.target.value.replace(/\D/g, '').slice(0, 4))
            }
            inputMode="numeric"
            autoComplete="current-password"
            required
            minLength={4}
            maxLength={4}
            placeholder="••••"
          />
        </label>

        {error && <p className="login-error">{error}</p>}

        <button className="btn primary full" disabled={busy}>
          <Icon name="shield" />
          {busy ? 'در حال بررسی...' : 'ورود امن به XVR'}
        </button>

        <small className="login-note">
          ورود از طریق سرور XVR · نسخه ۱.۲
        </small>
      </form>
    </main>
  )
}
