
import {
  lazy,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import type { AppData, User } from './types'
import {
  loadData,
  saveData,
  getSession,
  setSession,
  getToken,
  setToken,
  exportData,
  importData
} from './services/storage'
import { can, roleLabel } from './services/auth'
import Login from './pages/Login'
import StatCard from './components/StatCard'
import Icon from './components/Icons'

const ModulePage = lazy(() => import('./pages/ModulePage'))
const CoachPanel = lazy(() => import('./components/CoachPanel'))

const APP_VERSION = '3.2.1'
const API = '/api'
const POLL_INTERVAL = 60000
const API_TIMEOUT_MS = 15000
const MAX_ACTIVITY_ITEMS = 80

const nav = [
  ['dashboard', 'نمای کلی', 'grid'],
  ['coach', 'اتاق فرمان مربی', 'shield'],
  ['players', 'بازیکنان', 'users'],
  ['profile', 'پروفایل من', 'users'],
  ['training', 'تمرین‌ها', 'calendar'],
  ['matches', 'مسابقات', 'trophy'],
  ['payments', 'امور مالی', 'wallet'],
  ['tactics', 'مرکز تاکتیک', 'board'],
  ['messenger', 'پیام‌رسان تیم', 'message-circle'],
  ['videos', 'مرکز ویدئو', 'play'],
  ['announcements', 'اطلاعیه‌ها', 'megaphone'],
  ['equipment', 'تجهیزات', 'package'],
  ['statistics', 'آمار و عملکرد', 'chart'],
  ['settings', 'تنظیمات', 'settings']
] as const

type SyncStatus = 'checking' | 'online' | 'offline' | 'syncing'

type ApiPayload = {
  error?: string
  data?: AppData | null
  revision?: number
  user?: User | null
  created?: boolean
  conflict?: boolean
  [key: string]: unknown
}

class ApiRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly payload: ApiPayload
  ) {
    super(message)
    this.name = 'ApiRequestError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isValidAppData(value: unknown): value is AppData {
  if (!isRecord(value)) return false

  const requiredArrays = [
    'players', 'trainings', 'matches', 'payments', 'announcements',
    'videos', 'equipment', 'tactics', 'activities'
  ] as const

  return requiredArrays.every(key => Array.isArray(value[key])) &&
    isRecord(value.club)
}

function isValidUser(value: unknown): value is User {
  if (!isRecord(value)) return false

  return typeof value.id === 'string' && value.id.length > 0 &&
    typeof value.name === 'string' && value.name.length > 0 &&
    ['admin', 'coach', 'captain', 'player'].includes(String(value.role))
}

function safeRevision(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? value
    : fallback
}

type SearchResult = {
  id: string
  title: string
  description: string
  module: string
}

type NoticeItem = {
  id: string
  title: string
  text: string
  date: string
}

async function apiRequest(
  path: string,
  token: string,
  options: RequestInit = {}
): Promise<ApiPayload> {
  const controller = new AbortController()
  const timeoutId = window.setTimeout(
    () => controller.abort(),
    API_TIMEOUT_MS
  )

  try {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...options.headers
      },
      signal: controller.signal,
      cache: 'no-store'
    })

    const rawPayload: unknown = await response.json().catch(() => null)
    const result: ApiPayload = isRecord(rawPayload)
      ? rawPayload as ApiPayload
      : {}

    if (!response.ok) {
      const message = typeof result.error === 'string'
        ? result.error
        : `خطای ارتباط با سرور (${response.status})`

      throw new ApiRequestError(message, response.status, result)
    }

    return result
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error('پاسخ سرور در زمان مقرر دریافت نشد. اتصال را بررسی و دوباره تلاش کن.')
    }

    throw error
  } finally {
    window.clearTimeout(timeoutId)
  }
}

function createId() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function isPrivileged(user: User | null) {
  return Boolean(
    user &&
    (
      user.role === 'coach' ||
      user.role === 'admin' ||
      user.isOwner === true
    )
  )
}

function getModuleForRecord(key: string) {
  const mapping: Record<string, string> = {
    players: 'players',
    trainings: 'training',
    matches: 'matches',
    payments: 'payments',
    announcements: 'announcements',
    videos: 'videos',
    equipment: 'equipment',
    tactics: 'tactics',
    activities: 'dashboard'
  }

  return mapping[key] || 'dashboard'
}

function buildSearchResults(
  data: AppData,
  query: string,
  allowedModules: string[]
): SearchResult[] {
  const normalized = query.trim().toLocaleLowerCase('fa-IR')
  if (!normalized) return []

  const results: SearchResult[] = []
  const collections = [
    { key: 'players', title: 'بازیکن', module: 'players' },
    { key: 'trainings', title: 'تمرین', module: 'training' },
    { key: 'matches', title: 'مسابقه', module: 'matches' },
    { key: 'announcements', title: 'اطلاعیه', module: 'announcements' },
    { key: 'videos', title: 'ویدئو', module: 'videos' },
    { key: 'tactics', title: 'تاکتیک', module: 'tactics' }
  ] as const

  for (const collection of collections) {
    if (!allowedModules.includes(collection.module)) continue

    const rows = data[collection.key] as unknown[]

    for (const row of rows) {
      if (!isRecord(row)) continue

      let searchable = ''
      try {
        searchable = JSON.stringify(row).toLocaleLowerCase('fa-IR')
      } catch {
        continue
      }

      if (!searchable.includes(normalized)) continue

      const title = row.name || row.title || row.opponent || row.id || collection.title
      const description = row.nickname || row.date || row.venue || collection.title

      results.push({
        id: `${collection.key}-${String(row.id || results.length)}`,
        title: String(title),
        description: String(description),
        module: collection.module
      })

      if (results.length >= 12) return results
    }
  }

  return results
}

function parseEventDate(dateValue: string, timeValue?: string): Date | null {
  const rawDate = String(dateValue || '').trim()
  if (!rawDate) return null

  const normalizedDate = rawDate.replace(/[۰-۹]/g, digit =>
    String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))
  ).replace(/[٠-٩]/g, digit =>
    String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))
  )

  const dateText = normalizedDate.includes('T') || normalizedDate.includes(' ')
    ? normalizedDate
    : `${normalizedDate}T${/^\d{1,2}:\d{2}/.test(timeValue || '') ? timeValue : '00:00'}`

  const parsed = new Date(dateText)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export default function App() {
  const [data, setData] = useState<AppData>(() => loadData())
  const [user, setUser] = useState<User | null>(() => getSession())
  const [active, setActive] = useState('dashboard')
  const [menu, setMenu] = useState(false)
  const [notice, setNotice] = useState('')
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('checking')
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [notifications, setNotifications] = useState<NoticeItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [lastSync, setLastSync] = useState<Date | null>(null)
  const [busy, setBusy] = useState(false)

  const revisionRef = useRef(0)
  const syncQueueRef = useRef<Promise<void>>(Promise.resolve())
  const mountedRef = useRef(true)
  const dataRef = useRef(data)
  const userRef = useRef(user)
  const syncingRef = useRef(false)
  const pendingWritesRef = useRef(0)
  const lastNotifiedRevisionRef = useRef(0)
  const noticeTimeoutRef = useRef<number | null>(null)

  useEffect(() => {
    dataRef.current = data
  }, [data])

  useEffect(() => {
    userRef.current = user
  }, [user])

  const showNotice = useCallback((message: string) => {
    setNotice(message)

    if (noticeTimeoutRef.current !== null) {
      window.clearTimeout(noticeTimeoutRef.current)
    }

    noticeTimeoutRef.current = window.setTimeout(() => {
      setNotice('')
    }, 5000)
  }, [])

  const addNotification = useCallback(
    (title: string, text: string) => {
      const item: NoticeItem = {
        id: createId(),
        title,
        text,
        date: new Date().toISOString()
      }

      setNotifications(old => [item, ...old].slice(0, 30))
      setUnreadCount(old => old + 1)
    },
    []
  )

  const applyRemoteData = useCallback((remoteData: AppData, revision: number) => {
    if (!mountedRef.current || !isValidAppData(remoteData)) return false

    const nextRevision = safeRevision(revision, revisionRef.current)
    // Responses that arrive late must never overwrite a newer confirmed snapshot.
    if (nextRevision < revisionRef.current) return false

    revisionRef.current = nextRevision
    dataRef.current = remoteData
    setData(remoteData)
    saveData(remoteData)
    setLastSync(new Date())
    return true
  }, [])

  const refreshRemoteData = useCallback(async () => {
    const token = getToken()
    if (!token) throw new Error('نشست کاربری معتبر نیست.')

    const result = await apiRequest('/data', token)
    const revision = safeRevision(result.revision, revisionRef.current)

    if (result.data === null || result.data === undefined) {
      revisionRef.current = Math.max(revisionRef.current, revision)
      return false
    }

    if (!isValidAppData(result.data)) {
      throw new Error('ساختار اطلاعات دریافتی از سرور معتبر نیست.')
    }

    // The WebSocket carries the revision. Do not replace the React tree
    // with an identical full snapshot on every fallback poll.
    if (revision <= revisionRef.current) {
      setLastSync(new Date())
      return false
    }

    return applyRemoteData(result.data, revision)
  }, [applyRemoteData])

  const initializeRemoteData = useCallback(async (currentUser: User) => {
    const token = getToken()
    if (!token) throw new Error('توکن ورود پیدا نشد.')

    const existing = await apiRequest('/data', token)

    if (isValidAppData(existing.data)) {
      applyRemoteData(
        existing.data,
        safeRevision(existing.revision, 0)
      )
      return
    }

    if (!isPrivileged(currentUser)) {
      throw new Error(
        'اطلاعات مرکزی هنوز توسط مدیر باشگاه راه‌اندازی نشده است.'
      )
    }

    const created = await apiRequest('/data', token, {
      method: 'POST',
      body: JSON.stringify({ data: dataRef.current })
    })

    if (isValidAppData(created.data)) {
      applyRemoteData(
        created.data,
        safeRevision(created.revision, 1)
      )
    } else {
      revisionRef.current = safeRevision(created.revision, 1)
      setLastSync(new Date())
    }
  }, [applyRemoteData])

  const validateAndLoadSession = useCallback(async () => {
    const token = getToken()
    const savedUser = getSession()

    if (!token || !savedUser) {
      if (mountedRef.current) {
        setSyncStatus('offline')
      }

      return
    }

    try {
      if (mountedRef.current) {
        setSyncStatus('checking')
      }

      const session = await apiRequest('/session', token)

      if (!isValidUser(session.user)) {
        throw new Error('پاسخ نشست کاربری از سرور معتبر نیست.')
      }

      if (!mountedRef.current) return

      setUser(session.user)
      userRef.current = session.user
      await initializeRemoteData(session.user)

      if (mountedRef.current) {
        setSyncStatus('online')
      }
    } catch (error) {
      console.error('Session initialization failed:', error)

      if (!mountedRef.current) return

      if (error instanceof ApiRequestError && error.status === 401) {
        setSession(null)
        setToken(null)
        userRef.current = null
        setUser(null)
        setSyncStatus('offline')
        showNotice('نشست کاربری معتبر نیست؛ دوباره وارد حساب شو.')
        return
      }

      // A temporary outage must not erase a valid local session or its cached view.
      setUser(savedUser)
      userRef.current = savedUser
      setSyncStatus('offline')
      showNotice('سرور فعلاً در دسترس نیست؛ اطلاعات ذخیره‌شده نمایش داده می‌شود.')
    }
  }, [initializeRemoteData, showNotice])

  useEffect(() => {
    mountedRef.current = true
    void validateAndLoadSession()

    return () => {
      mountedRef.current = false

      if (noticeTimeoutRef.current !== null) {
        window.clearTimeout(noticeTimeoutRef.current)
      }
    }
  }, [validateAndLoadSession])

  useEffect(() => {
    saveData(data)
  }, [data])

  const update = useCallback((key: keyof AppData, value: AppData[keyof AppData]) => {
    const next = {
      ...dataRef.current,
      [key]: value
    } as AppData

    dataRef.current = next
    setData(next)
  }, [])

  const onSyncData = useCallback(
    (
      key: keyof AppData,
      value: AppData[keyof AppData]
    ): Promise<void> => {
      pendingWritesRef.current += 1
      if (mountedRef.current) setSyncStatus('syncing')

      const task = syncQueueRef.current.then(async () => {
        syncingRef.current = true

        try {
          const token = getToken()
          if (!token) throw new Error('توکن ورود موجود نیست.')

          const result = await apiRequest('/data', token, {
            method: 'PATCH',
            body: JSON.stringify({
              key,
              value,
              revision: revisionRef.current
            })
          })

          const nextRevision = safeRevision(
            result.revision,
            revisionRef.current + 1
          )

          if (nextRevision >= revisionRef.current) {
            revisionRef.current = nextRevision
          }

          if (isValidAppData(result.data)) {
            applyRemoteData(result.data, nextRevision)
          } else if (mountedRef.current) {
            setLastSync(new Date())
          }

          if (mountedRef.current && pendingWritesRef.current <= 1) {
            setSyncStatus('online')
          }
        } catch (error) {
          if (error instanceof ApiRequestError && error.status === 409) {
            if (isValidAppData(error.payload.data)) {
              applyRemoteData(
                error.payload.data,
                safeRevision(error.payload.revision, revisionRef.current)
              )
            } else {
              await refreshRemoteData()
            }

            if (mountedRef.current) setSyncStatus('online')

            throw new Error(
              'اطلاعات توسط کاربر دیگری تغییر کرده است. نسخه تازه دریافت شد؛ تغییر خود را دوباره ثبت کن.'
            )
          }

          if (error instanceof ApiRequestError && error.status === 401) {
            setSession(null)
            setToken(null)
            userRef.current = null
            if (mountedRef.current) {
              setUser(null)
              setSyncStatus('offline')
              showNotice('نشست کاربری پایان یافته است؛ دوباره وارد حساب شو.')
            }
          } else if (mountedRef.current) {
            // A 4xx response still proves the server is reachable.
            setSyncStatus(
              error instanceof ApiRequestError && error.status < 500 && navigator.onLine
                ? 'online'
                : 'offline'
            )
          }

          throw error
        } finally {
          pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1)
          syncingRef.current = pendingWritesRef.current > 0
        }
      })

      syncQueueRef.current = task.then(
        () => undefined,
        () => undefined
      )

      return task
    },
    [applyRemoteData, refreshRemoteData, showNotice]
  )

  const addActivity = useCallback(
    async (text: string) => {
      const activity = {
        id: createId(),
        text,
        date: new Date().toISOString(),
        actorId: userRef.current?.id,
        category: 'system'
      }

      const next = [
        activity,
        ...(dataRef.current.activities || [])
      ].slice(0, MAX_ACTIVITY_ITEMS)

      try {
        await onSyncData('activities', next)
      } catch (error) {
        console.error('Activity sync failed:', error)
        showNotice('فعالیت ثبت نشد؛ اتصال سرور را بررسی کن.')
      }
    },
    [onSyncData, showNotice]
  )

  const login = async (loggedInUser: User, token: string) => {
    setSession(loggedInUser)
    setToken(token)
    setUser(loggedInUser)
    userRef.current = loggedInUser
    setActive('dashboard')
    setSyncStatus('checking')
    setBusy(true)

    try {
      await initializeRemoteData(loggedInUser)

      if (mountedRef.current) {
        setSyncStatus('online')
        showNotice('ورود موفق بود؛ اطلاعات باشگاه همگام شد.')
        addNotification(
          'خوش آمدی',
          `${loggedInUser.name} عزیز، به فضای ورجا خوش آمدی.`
        )
      }
    } catch (error) {
      console.error('Login data loading failed:', error)

      if (mountedRef.current) {
        setSyncStatus('offline')

        showNotice(
          error instanceof Error
            ? error.message
            : 'ورود انجام شد اما دریافت اطلاعات مرکزی ناموفق بود.'
        )
      }
    } finally {
      setBusy(false)
    }
  }

  const logout = async () => {
    const token = getToken()

    setBusy(true)

    if (token) {
      try {
        await apiRequest('/logout', token, {
          method: 'POST'
        })
      } catch (error) {
        console.warn('Remote logout failed:', error)
      }
    }

    setSession(null)
    setToken(null)
    setUser(null)
    userRef.current = null
    setActive('dashboard')
    setSyncStatus('offline')
    setNotifications([])
    setUnreadCount(0)
    setBusy(false)
  }

  const backup = () => {
    exportData(dataRef.current)
    showNotice('نسخه پشتیبان آماده شد.')
  }

  const restore = async (file: File) => {
    try {
      const next = await importData(file)
      const token = getToken()

      if (!token) {
        throw new Error('ابتدا وارد حساب شوید.')
      }

      if (!isPrivileged(userRef.current)) {
        throw new Error('اجازه بازیابی اطلاعات مرکزی را ندارید.')
      }

      const result = await apiRequest('/data', token, {
        method: 'PUT',
        body: JSON.stringify({
          data: next,
          revision: revisionRef.current
        })
      })

      const restoredRevision = safeRevision(
        result.revision,
        revisionRef.current + 1
      )
      const restoredData = isValidAppData(result.data)
        ? result.data
        : next

      applyRemoteData(restoredData, restoredRevision)
      setSyncStatus('online')

      showNotice(
        'نسخه پشتیبان در سرور ثبت شد. تغییرات برای کاربران متصل منتشر می‌شود.'
      )
    } catch (error) {
      console.error('Backup restore failed:', error)

      showNotice(
        error instanceof Error
          ? error.message
          : 'خطا در بازیابی نسخه پشتیبان.'
      )
    }
  }

  // اتصال زنده، بازیابی خودکار و همگام‌سازی سبک در پس‌زمینه
  useEffect(() => {
    if (!user) return

    const token = getToken()
    if (!token) return

    let socket: WebSocket | null = null
    let reconnectTimer: number | null = null
    let pollTimer: number | null = null
    let reconnectDelay = 1500
    let stopped = false
    let refreshInFlight = false

    const refreshSafely = async () => {
      if (
        stopped ||
        refreshInFlight ||
        pendingWritesRef.current > 0 ||
        !navigator.onLine ||
        document.visibilityState === 'hidden'
      ) return

      refreshInFlight = true
      try {
        await refreshRemoteData()
        if (mountedRef.current && pendingWritesRef.current === 0) {
          setSyncStatus('online')
        }
      } catch (error) {
        if (error instanceof ApiRequestError && error.status === 401) {
          setSession(null)
          setToken(null)
          userRef.current = null
          if (mountedRef.current) {
            setUser(null)
            setSyncStatus('offline')
            showNotice('نشست کاربری پایان یافته است؛ دوباره وارد حساب شو.')
          }
        } else if (mountedRef.current) {
          setSyncStatus('offline')
        }
        console.warn('XVR background refresh failed:', error)
      } finally {
        refreshInFlight = false
      }
    }

    const scheduleReconnect = () => {
      if (stopped || reconnectTimer !== null || !navigator.onLine) return

      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null
        connect()
      }, reconnectDelay)

      reconnectDelay = Math.min(reconnectDelay * 2, 30000)
    }

    const connect = () => {
      if (stopped || !navigator.onLine) return

      if (socket && (
        socket.readyState === WebSocket.CONNECTING ||
        socket.readyState === WebSocket.OPEN
      )) return

      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'

      try {
        socket = new WebSocket(
          `${protocol}//${location.host}/ws?token=${encodeURIComponent(token)}`
        )
      } catch (error) {
        console.error('WebSocket connection failed:', error)
        scheduleReconnect()
        return
      }

      socket.onopen = () => {
        reconnectDelay = 1500
        if (mountedRef.current && pendingWritesRef.current === 0) {
          setSyncStatus('online')
        }
        void refreshSafely()
      }

      socket.onmessage = event => {
        try {
          const message: unknown = JSON.parse(String(event.data))
          if (!isRecord(message) || message.type !== 'data_updated') return

          const remoteRevision = safeRevision(message.revision, -1)
          if (remoteRevision <= revisionRef.current) return

          const updatedBy = typeof message.updatedBy === 'string'
            ? message.updatedBy
            : ''

          if (updatedBy && updatedBy !== userRef.current?.name) {
            if (remoteRevision > lastNotifiedRevisionRef.current) {
              lastNotifiedRevisionRef.current = remoteRevision
              addNotification(
                'اطلاعات باشگاه به‌روزرسانی شد',
                `تغییر جدیدی توسط ${updatedBy} ثبت شده است.`
              )
            }
          }

          void refreshSafely()
        } catch (error) {
          console.warn('WebSocket message could not be parsed:', error)
        }
      }

      socket.onerror = () => {
        if (mountedRef.current && pendingWritesRef.current === 0) {
          setSyncStatus('offline')
        }
      }

      socket.onclose = () => {
        if (mountedRef.current && pendingWritesRef.current === 0) {
          setSyncStatus('offline')
        }
        scheduleReconnect()
      }
    }

    const handleOnline = () => {
      if (mountedRef.current) setSyncStatus('checking')
      if (socket && socket.readyState !== WebSocket.CLOSED) socket.close()
      socket = null
      connect()
      void refreshSafely()
    }

    const handleOffline = () => {
      if (mountedRef.current) setSyncStatus('offline')
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshSafely()
        if (!socket || socket.readyState === WebSocket.CLOSED) connect()
      }
    }

    connect()
    pollTimer = window.setInterval(() => {
      void refreshSafely()
    }, POLL_INTERVAL)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      stopped = true
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      document.removeEventListener('visibilitychange', handleVisibility)

      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer)
      if (pollTimer !== null) window.clearInterval(pollTimer)

      if (socket) {
        socket.onopen = null
        socket.onmessage = null
        socket.onerror = null
        socket.onclose = null
        socket.close()
      }
    }
  }, [user, refreshRemoteData, addNotification, showNotice])

  // میانبرهای صفحه‌کلید
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const editingText = target && (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable
      )

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
        window.setTimeout(() => {
          document.querySelector<HTMLInputElement>('.xvr-search')?.focus()
        }, 0)
      }

      if (event.key === 'Escape') {
        setSearchOpen(false)
        setNotificationsOpen(false)
        setMenu(false)
      }

    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [searchOpen, search])

  const allowed = useMemo(() => {
    return nav.filter(([id]) => {
      if (id === 'coach') return isPrivileged(user)

      if (user && user.isOwner === true) {
        return true
      }

      return can(user, id)
    })
  }, [user])

  const allowedModules = useMemo(
    () => allowed.map(item => item[0]),
    [allowed]
  )

  const deferredSearch = useDeferredValue(search)
  const searchResults = useMemo(
    () => buildSearchResults(data, deferredSearch, allowedModules),
    [data, deferredSearch, allowedModules]
  )

  const connectionLabel =
    syncStatus === 'online'
      ? 'همگام با سرور'
      : syncStatus === 'syncing'
        ? 'در حال همگام‌سازی'
        : syncStatus === 'checking'
          ? 'در حال بررسی اتصال'
          : 'عدم اتصال به سرور'

  if (!user) {
    return (
      <>
        <Login onLogin={login} />
        {notice && (
          <div className="toast" onClick={() => setNotice('')}>
            {notice} ×
          </div>
        )}
      </>
    )
  }

  const privileged = isPrivileged(user)

  const page =
    active === 'dashboard' ? (
      <Dashboard
        data={data}
        user={user}
        setActive={setActive}
        syncStatus={syncStatus}
        lastSync={lastSync}
        addActivity={addActivity}
      />
    ) : active === 'coach' && privileged ? (
      <CoachPanel
        data={data}
        user={user}
        setActive={setActive}
      />
    ) : (
      <ModulePage
        module={active}
        data={data}
        user={user}
        update={update}
        onSyncData={onSyncData}
        addActivity={addActivity}
        onExport={backup}
        onImport={restore}
        onReset={() => {
          if (
            confirm(
              'فقط اطلاعات محلی این دستگاه حذف شوند؟ اطلاعات مرکزی حذف نخواهند شد.'
            )
          ) {
            localStorage.removeItem('xvr.data.v2')
            localStorage.removeItem('xvr.data-revision.v1')
            location.reload()
          }
        }}
      />
    )

  return (
    <div className="app-shell">
      <style>{`
        .xvr-extra {
          display:flex;
          align-items:center;
          gap:9px;
        }
        .xvr-icon-action {
          position:relative;
          border:1px solid rgba(212,175,55,.16);
          background:rgba(255,255,255,.035);
          color:inherit;
          border-radius:12px;
          width:39px;
          height:39px;
          display:grid;
          place-items:center;
          cursor:pointer;
          transition:background .2s, transform .2s, border-color .2s;
        }
        .xvr-icon-action:hover {
          background:rgba(212,175,55,.12);
          border-color:rgba(212,175,55,.45);
          transform:translateY(-2px);
        }
        .xvr-count {
          position:absolute;
          top:-5px;
          right:-5px;
          min-width:17px;
          height:17px;
          padding:0 4px;
          border-radius:20px;
          background:#d6ad42;
          color:#17130a;
          font-size:10px;
          font-weight:900;
          display:grid;
          place-items:center;
        }
        .xvr-search {
          width:min(240px,25vw);
          height:38px;
          border:1px solid rgba(212,175,55,.2);
          border-radius:11px;
          background:rgba(255,255,255,.035);
          color:inherit;
          padding:0 12px;
          outline:none;
          font:inherit;
        }
        .xvr-search:focus {
          border-color:#cba344;
          box-shadow:0 0 0 3px rgba(203,163,68,.1);
        }
        .xvr-popover {
          position:absolute;
          z-index:100;
          top:48px;
          left:0;
          width:min(350px,85vw);
          max-height:380px;
          overflow:auto;
          padding:12px;
          border:1px solid rgba(212,175,55,.22);
          border-radius:15px;
          background:#171717;
          box-shadow:0 18px 55px rgba(0,0,0,.4);
        }
        .xvr-popover-title {
          font-size:12px;
          color:#cba344;
          margin:4px 5px 10px;
        }
        .xvr-notification-heading {
          display:flex;
          align-items:center;
          justify-content:space-between;
          gap:12px;
        }
        .xvr-clear-notifications {
          border:0;
          padding:4px 7px;
          border-radius:7px;
          color:#d8b766;
          background:rgba(212,175,55,.08);
          font:inherit;
          font-size:10px;
          cursor:pointer;
        }
        .xvr-clear-notifications:hover {
          background:rgba(212,175,55,.16);
        }
        .xvr-search-result,.xvr-notification {
          display:block;
          width:100%;
          text-align:right;
          padding:10px;
          border:0;
          border-radius:9px;
          color:inherit;
          background:transparent;
          cursor:pointer;
          font:inherit;
        }
        .xvr-search-result:hover,.xvr-notification:hover {
          background:rgba(212,175,55,.09);
        }
        .xvr-search-result:focus-visible,
        .xvr-icon-action:focus-visible,
        .xvr-clear-notifications:focus-visible,
        .xvr-quick-links button:focus-visible {
          outline:2px solid #e6c36f;
          outline-offset:3px;
        }
        .xvr-search-result b,.xvr-notification b {
          display:block;
          font-size:13px;
        }
        .xvr-search-result small,.xvr-notification small {
          display:block;
          opacity:.58;
          margin-top:4px;
          font-size:11px;
        }
        .xvr-empty {
          padding:18px 10px;
          text-align:center;
          font-size:12px;
          opacity:.6;
        }
        .xvr-status-detail {
          font-size:10px;
          opacity:.55;
          margin-top:3px;
        }
        .xvr-welcome-line {
          display:flex;
          flex-wrap:wrap;
          align-items:center;
          gap:8px;
        }
        .xvr-role-tag {
          display:inline-flex;
          align-items:center;
          padding:4px 9px;
          border-radius:20px;
          border:1px solid rgba(212,175,55,.28);
          color:#d5b35d;
          font-size:10px;
          background:rgba(212,175,55,.07);
        }
        .xvr-quick-links {
          display:flex;
          flex-wrap:wrap;
          gap:8px;
          margin-top:15px;
        }
        .xvr-quick-links button {
          border:1px solid rgba(212,175,55,.2);
          border-radius:10px;
          padding:8px 11px;
          background:rgba(255,255,255,.025);
          color:inherit;
          cursor:pointer;
          font:inherit;
          font-size:11px;
          transition:.2s;
        }
        .xvr-quick-links button:hover {
          background:rgba(212,175,55,.12);
          transform:translateY(-2px);
        }
        .xvr-notification-panel {
          position:relative;
        }
        .xvr-panel-date {
          font-size:10px;
          opacity:.55;
          margin-top:5px;
        }
        @media(max-width:700px) {
          .xvr-search { width:38px; padding:0; color:transparent; }
          .xvr-search:focus {
            position:absolute;
            top:52px;
            left:12px;
            width:calc(100vw - 24px);
            padding:0 12px;
            color:inherit;
            z-index:110;
          }
          .xvr-extra { gap:5px; }
          .xvr-status-text { display:none; }
        }
        @media(prefers-reduced-motion:reduce) {
          .xvr-icon-action,.xvr-quick-links button {
            transition:none;
          }
        }
      `}</style>

      <aside className={`sidebar ${menu ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark small">XVR</div>

          <div>
            <b>VERJA</b>
            <small>FUTSAL CLUB</small>
          </div>

          <button
            className="mobile-close icon-btn"
            onClick={() => setMenu(false)}
            aria-label="بستن منو"
          >
            <Icon name="close" />
          </button>
        </div>

        <div className="club-tag">سامانه مدیریت باشگاه</div>

        <nav>
          {allowed.map(([id, label, icon]) => (
            <button
              key={id}
              className={`nav-item ${active === id ? 'active' : ''}`}
              onClick={() => {
                setActive(id)
                setMenu(false)
              }}
            >
              <Icon name={icon} />
              <span>{label}</span>
              {active === id && <i />}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="user-mini">
            <div className="user-avatar">
              {user.name.slice(0, 1)}
            </div>

            <div>
              <b>{user.name}</b>
              <small>
                {user.nickname || roleLabel(user.role)}
              </small>
            </div>
          </div>

          <button
            className="nav-item logout"
            onClick={logout}
            disabled={busy}
          >
            <Icon name="logout" />
            خروج از حساب
          </button>

          <small className="version">
            XVR V{APP_VERSION} · VERJA COMMAND
          </small>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button
            className="icon-btn mobile-menu"
            onClick={() => setMenu(true)}
            aria-label="باز کردن منو"
          >
            <Icon name="menu" />
          </button>

          <div className="topbar-title">
            <span className="gold-dot" />
            VERJA FUTSAL CLUB
            <span className="top-sep">/</span>
            {user.role === 'coach'
              ? 'اتاق فرمان مربی'
              : 'پنل باشگاه'}
          </div>

          <div className="topbar-right">
            <div className="xvr-extra">
              <input
                className="xvr-search"
                value={search}
                onChange={event => {
                  setSearch(event.target.value)
                  setSearchOpen(true)
                }}
                onFocus={() => setSearchOpen(true)}
                placeholder="جست‌وجو... (Ctrl + K)"
                aria-label="جست‌وجوی سراسری"
                aria-expanded={searchOpen && Boolean(search.trim())}
                aria-controls="xvr-search-results"
                onKeyDown={event => {
                  if (event.key === 'Escape') {
                    setSearchOpen(false)
                    setSearch('')
                  }
                  if (event.key === 'Enter' && searchResults[0]) {
                    setActive(searchResults[0].module)
                    setSearch('')
                    setSearchOpen(false)
                  }
                }}
              />

              {searchOpen && search.trim() && (
                <div className="xvr-popover" id="xvr-search-results" role="listbox" aria-label="نتایج جست‌وجو">
                  <div className="xvr-popover-title">
                    نتایج جست‌وجو · {searchResults.length.toLocaleString('fa-IR')}
                  </div>

                  {searchResults.length ? (
                    searchResults.map(result => (
                      <button
                        key={result.id}
                        className="xvr-search-result"
                        onClick={() => {
                          setActive(result.module)
                          setSearch('')
                          setSearchOpen(false)
                        }}
                      >
                        <b>{result.title}</b>
                        <small>{result.description}</small>
                      </button>
                    ))
                  ) : (
                    <div className="xvr-empty">
                      نتیجه‌ای پیدا نشد.
                    </div>
                  )}
                </div>
              )}

              <div className="xvr-notification-panel">
                <button
                  className="xvr-icon-action"
                  onClick={() => {
                    setNotificationsOpen(old => !old)
                    setUnreadCount(0)
                  }}
                  aria-label="اعلان‌ها"
                >
                  <Icon name="bell" />
                  {unreadCount > 0 && (
                    <span className="xvr-count">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {notificationsOpen && (
                  <div className="xvr-popover">
                    <div className="xvr-popover-title xvr-notification-heading">
                      <span>مرکز اعلان‌ها</span>
                      {notifications.length > 0 && (
                        <button
                          type="button"
                          className="xvr-clear-notifications"
                          onClick={() => {
                            setNotifications([])
                            setUnreadCount(0)
                          }}
                        >
                          پاک‌سازی
                        </button>
                      )}
                    </div>

                    {notifications.length ? (
                      notifications.map(item => (
                        <div
                          key={item.id}
                          className="xvr-notification"
                        >
                          <b>{item.title}</b>
                          <small>{item.text}</small>
                          <div className="xvr-panel-date">
                            {new Date(item.date).toLocaleString('fa-IR')}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="xvr-empty">
                        اعلان جدیدی وجود ندارد.
                      </div>
                    )}
                  </div>
                )}
              </div>

              <span
                className={`online-dot ${
                  syncStatus === 'online' ? '' : 'offline'
                }`}
              />

              <span className="xvr-status-text">
                {connectionLabel}
              </span>

              <div className="top-avatar">
                {user.name.slice(0, 1)}
              </div>
            </div>
          </div>
        </header>

        <div
          className="content-wrap"
          onClick={() => {
            if (searchOpen) setSearchOpen(false)
            if (notificationsOpen) setNotificationsOpen(false)
          }}
        >
          <Suspense
            fallback={
              <div className="xvr-module-loading" role="status" aria-live="polite">
                <span className="xvr-module-loading-mark">XVR</span>
                <span>در حال آماده‌سازی این بخش...</span>
              </div>
            }
          >
            {page}
          </Suspense>
        </div>

        <footer className="app-footer">
          XVR <span>·</span>
          ساخته‌شده برای مسیر قهرمانی ورجا
          <span>·</span>
          <span className="xvr-status-detail">
            {lastSync
              ? `آخرین همگام‌سازی: ${lastSync.toLocaleTimeString('fa-IR')}`
              : 'در انتظار همگام‌سازی'}
          </span>
        </footer>
      </main>

      {notice && (
        <div
          className="toast"
          role="status"
          onClick={() => setNotice('')}
        >
          {notice} ×
        </div>
      )}
    </div>
  )
}

function Dashboard({
  data,
  user,
  setActive,
  syncStatus,
  lastSync,
  addActivity
}: {
  data: AppData
  user: User
  setActive: (s: string) => void
  syncStatus: SyncStatus
  lastSync: Date | null
  addActivity: (text: string) => Promise<void>
}) {
  const isPlayer = user.role === 'player'
  const privileged = isPrivileged(user)

  const visiblePlayers = isPlayer
    ? data.players.filter(player => player.id === user.playerId)
    : data.players

  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)

  const upcoming: Array<{
    id: string
    title: string
    date: string
    time: string
    location: string
    kindLabel: string
    sortDate: string
    sortAt: number
  }> = [
    ...data.trainings
      .filter(training => !training.cancelled)
      .map(training => ({
        id: training.id,
        title: training.title,
        date: training.date,
        time: training.time || '—',
        location: training.location,
        kindLabel: 'تمرین',
        sortDate: training.date,
        sortAt: parseEventDate(training.date, training.time)?.getTime() ?? 0
      })),
    ...data.matches
      .filter(match => match.status !== 'لغوشده')
      .map(match => ({
        id: match.id,
        title: `مسابقه با ${match.opponent}`,
        date: match.date,
        time: match.startTime || '—',
        location: match.venue,
        kindLabel: 'مسابقه',
        sortDate: match.date,
        sortAt: parseEventDate(match.date, match.startTime)?.getTime() ?? 0
      }))
  ]
    .filter(item => item.sortAt >= todayStart.getTime())
    .sort((a, b) => a.sortAt - b.sortAt)
    .slice(0, 4)

  const nextEvent = upcoming[0]
  const nextEventDate = nextEvent
    ? new Date(nextEvent.sortAt)
    : null

  const daysUntilNext = nextEventDate
    ? Math.max(
        0,
        Math.ceil(
          (nextEventDate.getTime() -
            new Date(new Date().toDateString()).getTime()) /
            86400000
        )
      )
    : null

  const activePlayers = visiblePlayers.filter(
    player => player.status === 'فعال'
  ).length

  const greeting = privileged
    ? user.role === 'coach'
      ? 'اتاق فرمان مربی آماده است.'
      : 'مرکز مدیریت باشگاه آماده است.'
    : isPlayer
      ? 'فضای اختصاصی تو در ورجا آماده است.'
      : 'به مرکز فرماندهی ورجا خوش آمدی.'

  const roleTitle =
    user.isOwner === true
      ? 'مدیر و مالک باشگاه'
      : roleLabel(user.role)

  return (
    <section className="dashboard">
      <div className="hero">
        <div className="hero-content">
          <div className="eyebrow">
            WELCOME TO VERJA · SEASON ۱۴۰۵–۱۴۰۶
          </div>

          <div className="xvr-welcome-line">
            <span className="xvr-role-tag">{roleTitle}</span>
          </div>

          <h1>
            برای لحظه‌های بزرگ،
            <br />
            <em>با هم آماده‌ایم.</em>
          </h1>

          <p>
            {user.name} عزیز،
            {user.nickname ? ` (${user.nickname})` : ''}
            {' '}
            {greeting}
          </p>

          <button
            className="btn gold-btn"
            onClick={() =>
              setActive(
                privileged ? 'players' : 'profile'
              )
            }
          >
            مشاهده {isPlayer ? 'پروفایل من' : 'ترکیب تیم'}
            {' '}
            <span>←</span>
          </button>

          <div className="xvr-quick-links">
            {allowedQuickLinks(user).map(item => (
              <button
                key={item.id}
                onClick={() => setActive(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="hero-crest">
          <div className="crest-crown">♛</div>
          <div className="crest-shield">
            V<span>F</span>
          </div>
          <small>VERJA · EST. 2025</small>
        </div>

        <div className="hero-orbit" />
      </div>

      <div className="section-heading">
        <div>
          <div className="eyebrow">CLUB OVERVIEW</div>
          <h2>نمای کلی باشگاه</h2>
        </div>

        <span className="muted-text">
          {syncStatus === 'online'
            ? 'اطلاعات همگام با سرور'
            : syncStatus === 'syncing'
              ? 'در حال دریافت تغییرات'
              : 'وضعیت اتصال در حال بررسی'}
        </span>
      </div>

      <div className="stat-grid">
        {can(user, 'players') && (
          <StatCard
            label={isPlayer ? 'پروفایل من' : 'بازیکنان ثبت‌شده'}
            value={visiblePlayers.length}
            sub={isPlayer ? 'حساب بازیکن' : `${activePlayers} بازیکن فعال`}
            icon="♟"
          />
        )}

        <StatCard
          label="جلسات تمرین"
          value={data.trainings.length}
          sub="جلسه ثبت‌شده"
          icon="◷"
        />

        <StatCard
          label="مسابقات"
          value={data.matches.length}
          sub="برنامه و نتیجه"
          icon="🏆"
        />

        {isPlayer && user.playerId && (() => {
          const now = Date.now()
          const recordedTrainings = data.trainings.filter(training => {
            if (training.cancelled) return false
            const sessionDate = parseEventDate(training.date, training.time)
            return sessionDate !== null && sessionDate.getTime() <= now
          })
          const attended = recordedTrainings.filter(training =>
            training.attendance.includes(user.playerId as string)
          ).length
          const attendanceValue = recordedTrainings.length
            ? `${Math.round((attended / recordedTrainings.length) * 100).toLocaleString('fa-IR')}٪`
            : '—'
          const ownPlayer = data.players.find(player => player.id === user.playerId)

          return (
            <>
              <StatCard
                label="حضور در تمرین‌ها"
                value={attendanceValue}
                sub={recordedTrainings.length
                  ? `${attended.toLocaleString('fa-IR')} از ${recordedTrainings.length.toLocaleString('fa-IR')} جلسه`
                  : 'هنوز سابقه‌ای ثبت نشده'}
                icon="◉"
              />
              <StatCard
                label="گل‌های ثبت‌شده"
                value={typeof ownPlayer?.totalGoals === 'number'
                  ? ownPlayer.totalGoals.toLocaleString('fa-IR')
                  : '—'}
                sub={typeof ownPlayer?.totalGoals === 'number'
                  ? 'آمار ثبت‌شده بازیکن'
                  : 'هنوز آماری ثبت نشده'}
                icon="⚽"
              />
              <StatCard
                label="پاس گل‌ها"
                value={typeof ownPlayer?.totalAssists === 'number'
                  ? ownPlayer.totalAssists.toLocaleString('fa-IR')
                  : '—'}
                sub={typeof ownPlayer?.totalAssists === 'number'
                  ? 'آمار ثبت‌شده بازیکن'
                  : 'هنوز آماری ثبت نشده'}
                icon="↗"
              />
            </>
          )
        })()}

        {privileged && (
          <StatCard
            label="مطالبات معوق"
            value={data.payments
              .filter(payment => payment.status === 'پرداخت‌نشده')
              .reduce((sum, payment) => sum + payment.amount, 0)
              .toLocaleString('fa-IR')}
            sub="تومان"
            icon="◇"
          />
        )}
      </div>

      <div className="dashboard-columns">
        <section className="panel schedule-panel">
          <div className="panel-heading">
            <h3>برنامه پیش‌رو</h3>

            <button
              className="text-link"
              onClick={() => setActive('training')}
            >
              مشاهده همه ←
            </button>
          </div>

          {upcoming.length ? (
            upcoming.map(item => (
              <div className="schedule-row" key={item.id}>
                <div className="date-tile">
                  <b>
                    {new Date(item.sortAt).toLocaleDateString('fa-IR', {
                      day: '2-digit'
                    })}
                  </b>

                  <small>
                    {new Date(item.sortAt).toLocaleDateString('fa-IR', {
                      month: 'short'
                    })}
                  </small>
                </div>

                <div className="schedule-info">
                  <b>{item.title}</b>
                  <small>
                    {item.kindLabel} · {item.location || 'محل اعلام نشده'}
                  </small>
                </div>

                <span className="schedule-time">
                  {item.time || '—'}
                </span>
              </div>
            ))
          ) : (
            <div className="empty">
              برنامه‌ای ثبت نشده است.
            </div>
          )}
        </section>

        <section className="panel announcement-panel">
          <div className="panel-heading">
            <h3>آخرین اطلاعیه‌ها</h3>

            <button
              className="text-link"
              onClick={() => setActive('announcements')}
            >
              آرشیو ←
            </button>
          </div>

          {data.announcements.slice(0, 3).map(announcement => (
            <article
              className="notice-row"
              key={announcement.id}
            >
              <span className="notice-mark">✦</span>

              <div>
                <b>{announcement.title}</b>
                <p>{announcement.body}</p>
                <small>{announcement.date}</small>
              </div>
            </article>
          ))}

          {!data.announcements.length && (
            <div className="empty">
              اطلاعیه‌ای وجود ندارد.
            </div>
          )}
        </section>
      </div>

      <div className="dashboard-columns">
        <section className="panel">
          <div className="panel-heading">
            <h3>رویداد بعدی</h3>
            <span className="muted-text">شمارش معکوس</span>
          </div>

          {nextEvent && daysUntilNext !== null ? (
            <div className="next-event">
              <div className="eyebrow">
                {nextEvent.kindLabel}
              </div>

              <h3>
                {nextEvent.title}
              </h3>

              <div className="event-countdown">
                <strong>
                  {daysUntilNext.toLocaleString('fa-IR')}
                </strong>
                <span>روز تا رویداد بعدی</span>
              </div>

              <small>
                {nextEventDate?.toLocaleDateString('fa-IR')}
              </small>
            </div>
          ) : (
            <div className="empty">
              هنوز رویداد آینده‌ای ثبت نشده است.
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-heading">
            <h3>وضعیت همگام‌سازی</h3>
            <span className="muted-text">
              اتصال دستگاه
            </span>
          </div>

          <div className="sync-summary">
            <div className="sync-summary-icon">
              <Icon name="refresh-cw" />
            </div>

            <div>
              <b>
                {syncStatus === 'online'
                  ? 'اتصال برقرار است'
                  : syncStatus === 'syncing'
                    ? 'در حال همگام‌سازی'
                    : syncStatus === 'checking'
                      ? 'در حال بررسی'
                      : 'اتصال برقرار نیست'}
              </b>

              <small>
                {lastSync
                  ? `آخرین دریافت: ${lastSync.toLocaleTimeString('fa-IR')}`
                  : 'هنوز همگام‌سازی موفقی ثبت نشده است.'}
              </small>
            </div>
          </div>
        </section>
      </div>

      <div className="panel activity-panel">
        <div className="panel-heading">
          <h3>فعالیت‌های اخیر</h3>
          <span className="muted-text">
            گزارش ثبت‌شده
          </span>
        </div>

        {data.activities.slice(0, 4).map(activity => (
          <div
            className="activity-row"
            key={activity.id}
          >
            <span className="activity-dot" />
            <span>{activity.text}</span>

            <small>
              {new Date(activity.date).toLocaleString('fa-IR')}
            </small>
          </div>
        ))}

        {!data.activities.length && (
          <div className="empty">
            فعالیتی ثبت نشده است.
          </div>
        )}
      </div>
    </section>
  )
}

function allowedQuickLinks(user: User) {
  const links = [
    { id: 'training', label: 'تمرین‌ها' },
    { id: 'matches', label: 'مسابقات' },
    { id: 'tactics', label: 'تاکتیک‌ها' },
    { id: 'messenger', label: 'پیام‌رسان' }
  ]

  if (isPrivileged(user)) {
    links.unshift({
      id: 'players',
      label: 'مدیریت بازیکنان'
    })
  } else {
    links.unshift({
      id: 'profile',
      label: 'پروفایل من'
    })
  }

  return links.filter(link => {
    if (user.isOwner === true) return true
    return can(user, link.id)
  })
}
