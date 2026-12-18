
import React, {
  Component,
  useEffect,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
} from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import '../styles/global.css'

/* =====================================================
   XVR — PREMIUM APPLICATION ENTRY
   Black / Gold Visual Identity
===================================================== */

const APP_NAME = 'XVR'
const APP_SUBTITLE = 'VERJA FUTSAL CLUB'
const APP_VERSION = '3.2.0'

/* =====================================================
   ERROR BOUNDARY
===================================================== */

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  error?: Error
  reportCopied?: boolean
}

class XvrErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
  }

  static getDerivedStateFromError(
    error: Error
  ): ErrorBoundaryState {
    return {
      hasError: true,
      error,
    }
  }

  componentDidCatch(
    error: Error,
    info: ErrorInfo
  ) {
    console.error('[XVR] Application error:', error)
    console.error('[XVR] Component stack:', info.componentStack)
    window.dispatchEvent(new Event('xvr:app-ready'))
    // Reveal the React error screen instead of leaving the HTML loader on top.
    window.dispatchEvent(new Event('xvr:app-ready'))
  }

  retry = () => {
    this.setState({
      hasError: false,
      error: undefined,
      reportCopied: false,
    })
  }

  copyReport = async () => {
    const error = this.state.error
    const report = [
      `XVR ${APP_VERSION}`,
      `زمان: ${new Date().toISOString()}`,
      `نوع خطا: ${error?.name || 'Error'}`,
      `پیام: ${error?.message || 'نامشخص'}`,
      `مسیر: ${window.location.pathname}`,
      `مرورگر: ${navigator.userAgent}`
    ].join('\n')

    try {
      await navigator.clipboard.writeText(report)
      this.setState({ reportCopied: true })
    } catch (copyError) {
      console.warn('[XVR] Diagnostic copy failed:', copyError)
      this.setState({ reportCopied: false })
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="xvr-error-screen" role="alert" aria-live="assertive">
          <div className="xvr-error-card">
            <div className="xvr-error-symbol">!</div>

            <div className="xvr-error-brand">
              <span>XVR</span>
              <small>VERJA FUTSAL CLUB</small>
            </div>

            <h1>مشکلی در اجرای برنامه رخ داد</h1>

            <p>
              برنامه نتوانست به‌درستی اجرا شود.
              می‌توانی دوباره تلاش کنی.
            </p>

            <div className="xvr-error-code">
              {this.state.error?.name || 'ApplicationError'}
            </div>

            <button
              className="xvr-primary-button"
              onClick={this.retry}
              type="button"
            >
              تلاش مجدد
            </button>

            <button
              className="xvr-secondary-button"
              onClick={this.copyReport}
              type="button"
            >
              {this.state.reportCopied ? 'گزارش کپی شد' : 'کپی گزارش فنی'}
            </button>

            <button
              className="xvr-secondary-button"
              onClick={() => window.location.reload()}
              type="button"
            >
              بارگذاری کامل برنامه
            </button>

            <small className="xvr-error-version">
              XVR {APP_VERSION}
            </small>
          </div>
        </main>
      )
    }

    return this.props.children
  }
}

/* =====================================================
   NETWORK STATUS
===================================================== */

function NetworkStatus() {
  const [online, setOnline] = useState(
    typeof navigator === 'undefined' ? true : navigator.onLine
  )

  useEffect(() => {
    const syncStatus = () => setOnline(navigator.onLine)

    window.addEventListener('online', syncStatus)
    window.addEventListener('offline', syncStatus)
    window.addEventListener('pageshow', syncStatus)
    window.addEventListener('focus', syncStatus)

    return () => {
      window.removeEventListener('online', syncStatus)
      window.removeEventListener('offline', syncStatus)
      window.removeEventListener('pageshow', syncStatus)
      window.removeEventListener('focus', syncStatus)
    }
  }, [])

  if (online) return null

  return (
    <div
      className="xvr-network-banner"
      role="status"
      aria-live="polite"
    >
      <span className="xvr-network-dot" />
      <strong>اتصال اینترنت برقرار نیست</strong>
      <span>تغییرات جدید تا بازگشت اتصال با سرور همگام نمی‌شوند.</span>
    </div>
  )
}

/* =====================================================
   SERVICE WORKER UPDATE MANAGEMENT
===================================================== */

function ServiceWorkerManager() {
  const [updateReady, setUpdateReady] = useState(false)
  const [applying, setApplying] = useState(false)
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null)
  const reloadTimerRef = useRef<number | null>(null)
  const hasReloadedRef = useRef(false)

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return

    let disposed = false
    let registration: ServiceWorkerRegistration | null = null
    let updateInterval: number | null = null
    let startupTimer: number | null = null

    const inspectWaitingWorker = () => {
      if (
        !disposed &&
        registration?.waiting &&
        navigator.serviceWorker.controller
      ) {
        setUpdateReady(true)
      }
    }

    const handleControllerChange = () => {
      if (disposed || hasReloadedRef.current) return
      hasReloadedRef.current = true

      if (reloadTimerRef.current !== null) {
        window.clearTimeout(reloadTimerRef.current)
        reloadTimerRef.current = null
      }

      window.location.reload()
    }

    const handleUpdateFound = () => {
      const installing = registration?.installing
      if (!installing) return

      const handleStateChange = () => {
        if (installing.state === 'installed') {
          inspectWaitingWorker()
          installing.removeEventListener('statechange', handleStateChange)
        }

        if (installing.state === 'redundant') {
          installing.removeEventListener('statechange', handleStateChange)
        }
      }

      installing.addEventListener('statechange', handleStateChange)
    }

    const checkForUpdates = async () => {
      if (
        disposed ||
        !registration ||
        !navigator.onLine ||
        document.visibilityState === 'hidden'
      ) return

      try {
        await registration.update()
        inspectWaitingWorker()
      } catch (error) {
        console.warn('[XVR] Update check failed:', error)
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        inspectWaitingWorker()
        void checkForUpdates()
      }
    }

    const registerWorker = async () => {
      try {
        const nextRegistration = await navigator.serviceWorker.register(
          '/sw.js',
          { updateViaCache: 'none' }
        )

        if (disposed) return

        registration = nextRegistration
        registrationRef.current = nextRegistration

        nextRegistration.addEventListener('updatefound', handleUpdateFound)
        navigator.serviceWorker.addEventListener(
          'controllerchange',
          handleControllerChange
        )
        window.addEventListener('online', checkForUpdates)
        document.addEventListener('visibilitychange', handleVisibilityChange)

        // register() already performs an update check. Avoid a duplicate
        // network request during the first screen render.
        inspectWaitingWorker()

        updateInterval = window.setInterval(
          () => void checkForUpdates(),
          30 * 60 * 1000
        )
      } catch (error) {
        if (!disposed) {
          console.warn('[XVR] Service Worker registration failed:', error)
        }
      }
    }

    const start = () => {
      if (disposed || startupTimer !== null) return

      // Keep service-worker work off the critical first-render path.
      startupTimer = window.setTimeout(() => {
        startupTimer = null
        if (!disposed) void registerWorker()
      }, 1000)
    }

    if (document.readyState === 'complete') {
      start()
    } else {
      window.addEventListener('load', start, { once: true })
    }

    return () => {
      disposed = true
      registrationRef.current = null
      window.removeEventListener('load', start)
      window.removeEventListener('online', checkForUpdates)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      navigator.serviceWorker.removeEventListener(
        'controllerchange',
        handleControllerChange
      )
      registration?.removeEventListener('updatefound', handleUpdateFound)

      if (updateInterval !== null) window.clearInterval(updateInterval)
      if (startupTimer !== null) {
        window.clearTimeout(startupTimer)
        startupTimer = null
      }
      if (reloadTimerRef.current !== null) {
        window.clearTimeout(reloadTimerRef.current)
        reloadTimerRef.current = null
      }
    }
  }, [])

  const refresh = () => {
    const waitingWorker = registrationRef.current?.waiting

    if (!waitingWorker) {
      window.location.reload()
      return
    }

    setApplying(true)

    if (reloadTimerRef.current !== null) {
      window.clearTimeout(reloadTimerRef.current)
    }

    // The current sw.js listens for this exact message name.
    waitingWorker.postMessage({ type: 'XVR_SKIP_WAITING' })

    reloadTimerRef.current = window.setTimeout(() => {
      if (!hasReloadedRef.current) window.location.reload()
    }, 8000)
  }

  if (!updateReady) return null

  return (
    <div
      className="xvr-update-banner"
      role="status"
      aria-live="polite"
    >
      <div>
        <strong>نسخه جدید XVR آماده است!</strong>
        <span>برای دریافت آخرین تغییرات، برنامه را تازه‌سازی کن.</span>
      </div>

      <button onClick={refresh} disabled={applying} type="button">
        {applying ? 'در حال به‌روزرسانی...' : 'به‌روزرسانی'}
      </button>
    </div>
  )
}

/* =====================================================
   STARTUP SCREEN
===================================================== */

function StartupScreen() {
  return (
    <div className="xvr-startup" role="status" aria-live="polite" aria-label="در حال راه‌اندازی XVR">
      <div className="xvr-startup-glow" />

      <div className="xvr-startup-content">
        <div className="xvr-logo-frame">
          <div className="xvr-logo-crown">♛</div>

          <div className="xvr-logo">
            XVR
          </div>

          <div className="xvr-logo-line" />
        </div>

        <h1>{APP_NAME}</h1>

        <p>{APP_SUBTITLE}</p>

        <div className="xvr-loading-track" aria-hidden="true">
          <div className="xvr-loading-progress" />
        </div>

        <span className="xvr-loading-text">
          در حال آماده‌سازی زمین بازی...
        </span>

        <span className="xvr-startup-version">
          VERSION {APP_VERSION}
        </span>
      </div>

      <div className="xvr-startup-footer">
        BUILT FOR CHAMPIONS
      </div>
    </div>
  )
}

/* =====================================================
   APPLICATION ROOT
===================================================== */

/* =====================================================
   XVR FAST BOOT RUNTIME — ROOT V2
   Immediate React mount + non-blocking background work
===================================================== */

function XvrRuntimeRoot() {
  const loaderReleasedRef = useRef(false)
  const [backgroundServicesReady, setBackgroundServicesReady] = useState(false)

  // Release the static HTML loader only after React has committed the UI.
  useEffect(() => {
    let disposed = false
    let frameId = 0
    let fallbackTimerId = 0

    const releaseLoader = () => {
      if (disposed || loaderReleasedRef.current) return

      loaderReleasedRef.current = true
      document.documentElement.dataset.xvrReady = 'true'

      if (typeof performance !== 'undefined' && performance.mark) {
        performance.mark('xvr:react-ready')
      }

      window.dispatchEvent(new Event('xvr:app-ready'))
    }

    frameId = window.requestAnimationFrame(releaseLoader)
    fallbackTimerId = window.setTimeout(releaseLoader, 1500)

    return () => {
      disposed = true
      window.cancelAnimationFrame(frameId)
      window.clearTimeout(fallbackTimerId)
    }
  }, [])

  // Service-worker registration and update checks are secondary tasks.
  // Schedule them when the browser is idle so they do not compete with first paint.
  useEffect(() => {
    let disposed = false
    let idleId: number | null = null
    let fallbackTimerId: number | null = null

    const startBackgroundServices = () => {
      if (!disposed) setBackgroundServicesReady(true)
    }

    const idleWindow = window as Window & {
      requestIdleCallback?: (
        callback: () => void,
        options?: { timeout: number }
      ) => number
      cancelIdleCallback?: (handle: number) => void
    }

    if (typeof idleWindow.requestIdleCallback === 'function') {
      idleId = idleWindow.requestIdleCallback(
        startBackgroundServices,
        { timeout: 2200 }
      )
    } else {
      fallbackTimerId = window.setTimeout(startBackgroundServices, 900)
    }

    return () => {
      disposed = true

      if (idleId !== null && idleWindow.cancelIdleCallback) {
        idleWindow.cancelIdleCallback(idleId)
      }

      if (fallbackTimerId !== null) {
        window.clearTimeout(fallbackTimerId)
      }
    }
  }, [])

  return (
    <>
      <NetworkStatus />
      <App />
      {backgroundServicesReady && <ServiceWorkerManager />}
    </>
  )
}

/* =====================================================
   GLOBAL XVR VISUAL LAYER
===================================================== */

const styles = `
:root {
  --xvr-gold: #d9ad52;
  --xvr-gold-light: #ffe3a0;
  --xvr-black: #08090c;
  --xvr-panel: #111318;
  --xvr-muted: #92949c;
  color-scheme: dark;
}

:where(button, a, input, select, textarea):focus-visible {
  outline: 2px solid var(--xvr-gold-light);
  outline-offset: 3px;
}

.xvr-startup,
.xvr-error-screen {
  position: fixed;
  inset: 0;
  z-index: 99999;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  direction: rtl;
  color: #fff;
  background:
    radial-gradient(
      ellipse at 50% 40%,
      rgba(217, 173, 82, .12),
      transparent 42%
    ),
    linear-gradient(145deg, #090a0d, #111318 55%, #07080a);
  font-family: inherit;
}

.xvr-startup::before {
  content: "";
  position: absolute;
  inset: 0;
  opacity: .12;
  background-image:
    linear-gradient(
      rgba(255,255,255,.04) 1px,
      transparent 1px
    ),
    linear-gradient(
      90deg,
      rgba(255,255,255,.04) 1px,
      transparent 1px
    );
  background-size: 45px 45px;
  mask-image: radial-gradient(ellipse, black, transparent 75%);
}

.xvr-startup-glow {
  position: absolute;
  width: min(80vw, 600px);
  aspect-ratio: 1;
  border-radius: 50%;
  background: rgba(217,173,82,.08);
  filter: blur(100px);
  animation: xvr-glow 4s ease-in-out infinite alternate;
}

.xvr-startup-content {
  position: relative;
  z-index: 2;
  width: min(90%, 420px);
  display: flex;
  align-items: center;
  flex-direction: column;
  text-align: center;
  animation: xvr-appear .8s ease both;
}

.xvr-logo-frame {
  position: relative;
  width: 150px;
  height: 150px;
  display: grid;
  place-items: center;
  border: 1px solid rgba(217,173,82,.45);
  border-radius: 38px;
  background: linear-gradient(
    145deg,
    rgba(255,255,255,.08),
    rgba(255,255,255,.015)
  );
  box-shadow:
    0 0 50px rgba(217,173,82,.12),
    inset 0 0 30px rgba(217,173,82,.06);
  transform: rotate(-4deg);
  animation: xvr-float 4s ease-in-out infinite;
}

.xvr-logo {
  color: var(--xvr-gold-light);
  font-size: 54px;
  font-weight: 1000;
  letter-spacing: -5px;
  text-shadow: 0 0 25px rgba(217,173,82,.3);
}

.xvr-logo-crown {
  position: absolute;
  top: 8px;
  font-size: 25px;
  color: var(--xvr-gold);
}

.xvr-logo-line {
  position: absolute;
  bottom: 17px;
  width: 55px;
  height: 2px;
  background: var(--xvr-gold);
  box-shadow: 0 0 12px var(--xvr-gold);
}

.xvr-startup-content h1 {
  margin: 35px 0 4px;
  color: var(--xvr-gold-light);
  font-size: 34px;
  font-weight: 950;
  letter-spacing: 5px;
}

.xvr-startup-content p {
  margin: 0;
  color: #aaa;
  font-size: 11px;
  letter-spacing: 4px;
}

.xvr-loading-track {
  width: min(230px, 70%);
  height: 3px;
  margin-top: 40px;
  overflow: hidden;
  border-radius: 20px;
  background: rgba(255,255,255,.1);
}

.xvr-loading-progress {
  width: 45%;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(
    90deg,
    #9c722a,
    #ffe3a0,
    #9c722a
  );
  box-shadow: 0 0 15px var(--xvr-gold);
  animation: xvr-progress 1.4s ease-in-out infinite;
}

.xvr-loading-text {
  margin-top: 15px;
  color: #aaa;
  font-size: 12px;
}

.xvr-startup-version {
  margin-top: 55px;
  color: #686a72;
  font-size: 9px;
  letter-spacing: 3px;
}

.xvr-startup-footer {
  position: absolute;
  bottom: 28px;
  color: rgba(217,173,82,.5);
  font-size: 9px;
  letter-spacing: 4px;
}

.xvr-error-card {
  width: min(90%, 430px);
  padding: 38px 28px;
  border: 1px solid rgba(217,173,82,.2);
  border-radius: 25px;
  background: rgba(18,19,24,.94);
  box-shadow: 0 25px 100px rgba(0,0,0,.5);
  text-align: center;
}

.xvr-error-symbol {
  width: 65px;
  height: 65px;
  display: grid;
  place-items: center;
  margin: 0 auto 20px;
  border: 1px solid rgba(255,100,100,.4);
  border-radius: 50%;
  color: #ff7777;
  font-size: 30px;
}

.xvr-error-brand {
  display: flex;
  align-items: center;
  flex-direction: column;
  gap: 5px;
}

.xvr-error-brand span {
  color: var(--xvr-gold-light);
  font-size: 32px;
  font-weight: 1000;
}

.xvr-error-brand small {
  color: #888;
  font-size: 9px;
  letter-spacing: 3px;
}

.xvr-error-code {
  display: inline-block;
  margin: 4px 0 12px;
  padding: 5px 10px;
  border: 1px solid rgba(217,173,82,.2);
  border-radius: 8px;
  color: var(--xvr-gold-light);
  background: rgba(217,173,82,.06);
  font: 11px ui-monospace, SFMono-Regular, Consolas, monospace;
}

.xvr-error-card h1 {
  margin: 28px 0 12px;
  font-size: 19px;
}

.xvr-error-card p {
  color: #aaa;
  line-height: 2;
  font-size: 13px;
}

.xvr-primary-button,
.xvr-secondary-button {
  width: 100%;
  min-height: 46px;
  margin-top: 12px;
  border-radius: 12px;
  font: inherit;
  font-weight: 800;
  cursor: pointer;
  transition: .2s ease;
}

.xvr-primary-button:disabled,
.xvr-secondary-button:disabled,
.xvr-update-banner button:disabled {
  opacity: .55;
  cursor: wait;
}

.xvr-primary-button {
  border: 0;
  color: #17120a;
  background: linear-gradient(120deg, #b88a3d, #ffe2a0);
}

.xvr-primary-button:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 25px rgba(217,173,82,.2);
}

.xvr-secondary-button {
  border: 1px solid #393a40;
  color: #ddd;
  background: transparent;
}

.xvr-error-version {
  display: block;
  margin-top: 25px;
  color: #777;
  font-size: 10px;
}

.xvr-network-banner,
.xvr-update-banner {
  position: fixed;
  z-index: 99990;
  left: 16px;
  right: 16px;
  bottom: 16px;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 17px;
  border: 1px solid rgba(217,173,82,.25);
  border-radius: 15px;
  color: #fff;
  background: rgba(17,19,24,.96);
  box-shadow: 0 10px 40px rgba(0,0,0,.35);
  backdrop-filter: blur(18px);
  animation: xvr-appear .3s ease both;
}

.xvr-network-banner {
  flex-wrap: wrap;
  font-size: 12px;
}

.xvr-network-banner span:last-child {
  color: #aaa;
}

.xvr-network-dot {
  width: 9px;
  height: 9px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: #ff6868;
  box-shadow: 0 0 12px #ff6868;
}

.xvr-update-banner {
  justify-content: space-between;
}

.xvr-update-banner div {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.xvr-update-banner strong {
  color: var(--xvr-gold-light);
  font-size: 13px;
}

.xvr-update-banner span {
  color: #aaa;
  font-size: 11px;
}

.xvr-update-banner button {
  flex: 0 0 auto;
  padding: 10px 16px;
  border: 0;
  border-radius: 9px;
  color: #17120a;
  background: var(--xvr-gold-light);
  font: inherit;
  font-size: 12px;
  font-weight: 900;
  cursor: pointer;
}

@keyframes xvr-appear {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes xvr-float {
  0%, 100% {
    transform: translateY(0) rotate(-4deg);
  }
  50% {
    transform: translateY(-10px) rotate(0);
  }
}

@keyframes xvr-glow {
  from {
    opacity: .5;
    transform: scale(.9);
  }
  to {
    opacity: 1;
    transform: scale(1.1);
  }
}

@keyframes xvr-progress {
  from {
    transform: translateX(120%);
  }
  to {
    transform: translateX(-230%);
  }
}

@media (max-width: 600px) {
  .xvr-logo-frame {
    width: 125px;
    height: 125px;
    border-radius: 32px;
  }

  .xvr-logo {
    font-size: 45px;
  }

  .xvr-startup-content h1 {
    font-size: 29px;
  }

  .xvr-network-banner,
  .xvr-update-banner {
    left: 10px;
    right: 10px;
    bottom: 10px;
    border-radius: 12px;
  }

  .xvr-update-banner {
    gap: 8px;
    padding: 11px;
  }

  .xvr-update-banner button {
    padding: 9px 11px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .xvr-startup *,
  .xvr-error-screen *,
  .xvr-network-banner,
  .xvr-update-banner {
    animation: none !important;
    transition: none !important;
  }
}
`

/* =====================================================
   MOUNT APPLICATION
===================================================== */

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error(
    '[XVR] Root element was not found in index.html'
  )
}

const styleElement = document.createElement('style')
styleElement.id = 'xvr-entry-styles'
styleElement.textContent = styles

if (!document.getElementById(styleElement.id)) {
  document.head.appendChild(styleElement)
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <XvrErrorBoundary>
     <XvrRuntimeRoot />
    </XvrErrorBoundary>
  </React.StrictMode>
)
