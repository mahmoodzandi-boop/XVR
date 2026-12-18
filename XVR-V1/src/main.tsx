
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


/* Runtime styles are included in global.css to avoid injecting CSS from JavaScript. */

/* =====================================================
   MOUNT APPLICATION
===================================================== */
   MOUNT APPLICATION
===================================================== */

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error(
    '[XVR] Root element was not found in index.html'
  )
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <XvrErrorBoundary>
     <XvrRuntimeRoot />
    </XvrErrorBoundary>
  </React.StrictMode>
)
