
import { useRef, useState } from 'react'
import type { FormEvent, CSSProperties } from 'react'
import type { User } from '../types'
import Icon from '../components/Icons'

type LoginResponse = {
  error?: string
  user?: User
  token?: string
}

const REQUEST_TIMEOUT = 12000

function normalizeDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, digit =>
      String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))
    )
    .replace(/[٠-٩]/g, digit =>
      String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))
    )
}

export default function Login({
  onLogin
}: {
  onLogin: (user: User, token: string) => void
}) {
  const [name, setName] = useState('')
  const [pin, setPin] = useState('')
  const [showPin, setShowPin] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // جلوگیری از ارسال دوباره قبل از رندر بعدی React
  const submitting = useRef(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (submitting.current) return

    const cleanName = name.trim()
    const cleanPin = normalizeDigits(pin).trim()

    if (cleanName.length < 2) {
      setError('لطفاً نام و نام خانوادگی خود را کامل وارد کنید.')
      return
    }

    if (cleanName.length > 80) {
      setError('نام واردشده بیش از حد طولانی است.')
      return
    }

    if (!/^\d{4}$/.test(cleanPin)) {
      setError('رمز ورود باید دقیقاً چهار رقم باشد.')
      return
    }

    submitting.current = true
    setBusy(true)
    setError('')

    const controller = new AbortController()
    const timeoutId = window.setTimeout(
      () => controller.abort(),
      REQUEST_TIMEOUT
    )

    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal,
        body: JSON.stringify({
          name: cleanName,
          pin: cleanPin
        })
      })

      const responseText = await response.text()

      let data: LoginResponse

      try {
        data = JSON.parse(responseText) as LoginResponse
      } catch {
        throw new Error(
          'پاسخ سرور قابل تشخیص نیست. لطفاً دوباره تلاش کنید.'
        )
      }

      if (!response.ok) {
        throw new Error(
          data.error || 'نام یا رمز ورود صحیح نیست.'
        )
      }

      if (
        !data.user ||
        typeof data.token !== 'string' ||
        data.token.length === 0
      ) {
        throw new Error('اطلاعات دریافتی از سرور معتبر نیست.')
      }

      onLogin(data.user, data.token)
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setError('پاسخ سرور بیش از حد طول کشید. دوباره تلاش کنید.')
      } else if (err instanceof TypeError) {
        setError('ارتباط با سرور برقرار نشد. اتصال اینترنت را بررسی کنید.')
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'خطای غیرمنتظره‌ای رخ داد.'
        )
      }
    } finally {
      window.clearTimeout(timeoutId)
      submitting.current = false
      setBusy(false)
    }
  }

  return (
    <main className="login-screen xvr-login-v3">
      {/* پس‌زمینه زنده */}
      <div className="xvr-scene" aria-hidden="true">
        <div className="xvr-scene-glow glow-a" />
        <div className="xvr-scene-glow glow-b" />
        <div className="xvr-scene-glow glow-c" />

        <div className="xvr-scene-grid" />
        <div className="xvr-scene-beam" />

        <div className="xvr-scene-ring ring-a" />
        <div className="xvr-scene-ring ring-b" />
        <div className="xvr-scene-ring ring-c" />

        <div className="xvr-scene-particles">
          {Array.from({ length: 28 }, (_, index) => {
            const style = {
              left: `${(index * 37 + 11) % 100}%`,
              top: `${(index * 53 + 7) % 100}%`,
              animationDelay: `${(index % 9) * -1.4}s`,
              animationDuration: `${9 + (index % 6) * 2}s`
            } as CSSProperties

            return (
              <span
                key={index}
                className="xvr-scene-particle"
                style={style}
              />
            )
          })}
        </div>
      </div>

      {/* محتوای ورود */}
      <div className="xvr-login-stage">
        <form
          className="login-card xvr-login-v3-card"
          onSubmit={submit}
          noValidate
        >
          <div className="xvr-login-topline">
            <span />
            <span>VERJA FUTSAL CLUB</span>
            <span />
          </div>

          <div className="xvr-login-logo">
            <div className="xvr-login-logo-inner">XVR</div>
            <span className="xvr-logo-orbit" />
          </div>

          <div className="xvr-login-edition">
            <span className="xvr-live-dot" />
            OFFICIAL CLUB PORTAL
          </div>

          <h1>به خانه ورجا خوش آمدید</h1>
          <p className="xvr-login-subtitle">
            اینجا نقطه شروع مسیر قهرمانی توست.
          </p>

          <div className="xvr-login-divider">
            <span />
            <b>ورود اعضای باشگاه</b>
            <span />
          </div>

          <label className="field xvr-login-field">
            <span>نام و نام خانوادگی</span>
            <div className="xvr-login-input">
              <span className="xvr-input-symbol">♙</span>
              <input
                type="text"
                name="name"
                value={name}
                onChange={event => {
                  setName(event.target.value)
                  if (error) setError('')
                }}
                autoComplete="username"
                autoCapitalize="words"
                spellCheck={false}
                maxLength={80}
                placeholder="نام کامل خود را وارد کنید"
                disabled={busy}
                required
              />
            </div>
          </label>

          <label className="field xvr-login-field">
            <span>رمز ورود چهاررقمی</span>
            <div className="xvr-login-input">
              <span className="xvr-input-symbol">✧</span>
              <input
                type={showPin ? 'text' : 'password'}
                name="pin"
                value={pin}
                onChange={event => {
                  const digits = normalizeDigits(event.target.value)
                    .replace(/\D/g, '')
                    .slice(0, 4)

                  setPin(digits)
                  if (error) setError('')
                }}
                inputMode="numeric"
                autoComplete="current-password"
                maxLength={4}
                placeholder="••••"
                dir="ltr"
                disabled={busy}
                required
              />

              <button
                type="button"
                className="xvr-pin-toggle"
                onClick={() => setShowPin(value => !value)}
                disabled={busy}
                aria-label={showPin ? 'مخفی کردن رمز' : 'نمایش رمز'}
              >
                {showPin ? 'مخفی' : 'نمایش'}
              </button>
            </div>
          </label>

          {error && (
            <div className="xvr-login-error" role="alert" aria-live="polite">
              <span className="xvr-error-symbol">!</span>
              <span>{error}</span>
            </div>
          )}

          <button
            className="btn primary full xvr-login-submit"
            type="submit"
            disabled={busy}
          >
            {busy ? (
              <>
                <span className="xvr-login-loader" />
                در حال بررسی اطلاعات
              </>
            ) : (
              <>
                <Icon name="shield" size={19} />
                ورود امن به XVR
                <span className="xvr-login-arrow">←</span>
              </>
            )}
          </button>

          <div className="xvr-login-security">
            <span>◆</span>
            ورود اختصاصی اعضای VERJA FUTSAL CLUB
          </div>

          <footer className="xvr-login-footer">
            <span>XVR COMMAND CENTER</span>
            <span>VERJA · ۱۴۰۵</span>
          </footer>
        </form>
      </div>
    </main>
  )
}
