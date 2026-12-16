
import {
  useCallback,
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
import ModulePage from './pages/ModulePage'
import CoachPanel from './components/CoachPanel'
import StatCard from './components/StatCard'
import Icon from './components/Icons'

const APP_VERSION = '1.2.1'
const API = '/api'
const POLL_INTERVAL = 30000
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
) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...options.headers
    },
    cache: 'no-store'
  })

  const result = await response.json().catch(() => ({}))

  if (!response.ok) {
    const error = new Error(
      result?.error || `خطای ارتباط با سرور (${response.status})`
    )

    Object.assign(error, {
      status: response.status,
      result
    })

    throw error
  }

  return result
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
      (user as any).isOwner === true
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
  ]

  for (const collection of collections) {
    if (!allowedModules.includes(collection.module)) continue

    const rows = (data as any)[collection.key]

    if (!Array.isArray(rows)) continue

    for (const row of rows) {
      const searchable = JSON.stringify(row).toLocaleLowerCase('fa-IR')

      if (!searchable.includes(normalized)) continue

      const title =
        row.name ||
        row.title ||
        row.opponent ||
        row.id ||
        collection.title

      const description =
        row.nickname ||
        row.date ||
        row.venue ||
        collection.title

      results.push({
        id: `${collection.key}-${row.id || results.length}`,
        title: String(title),
        description: String(description),
        module: collection.module
      })

      if (results.length >= 12) return results
    }
  }

  return results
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
    if (!mountedRef.current) return

    revisionRef.current = revision
    dataRef.current = remoteData
    setData(remoteData)
    saveData(remoteData)
    setLastSync(new Date())
  }, [])

  const refreshRemoteData = useCallback(async () => {
    const token = getToken()

    if (!token) {
      throw new Error('نشست کاربری معتبر نیست.')
    }

    const result = await apiRequest('/data', token)

    if (result.data) {
      applyRemoteData(
        result.data as AppData,
        Number(result.revision || 0)
      )

      return true
    }

    revisionRef.current = Number(result.revision || 0)
    return false
  }, [applyRemoteData])

  const initializeRemoteData = useCallback(async (currentUser: User) => {
    const token = getToken()

    if (!token) {
      throw new Error('توکن ورود پیدا نشد.')
    }

    const existing = await apiRequest('/data', token)

    if (existing.data) {
      applyRemoteData(
        existing.data as AppData,
        Number(existing.revision || 0)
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
      body: JSON.stringify({
        data: dataRef.current
      })
    })

    revisionRef.current = Number(created.revision || 1)
    setLastSync(new Date())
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

      if (!session.user) {
        throw new Error('نشست کاربری معتبر نیست.')
      }

      if (!mountedRef.current) return

      setUser(session.user as User)
      await initializeRemoteData(session.user as User)

      if (mountedRef.current) {
        setSyncStatus('online')
      }
    } catch (error) {
      console.error('Session initialization failed:', error)

      if (!mountedRef.current) return

      setSession(null)
      setToken(null)
      setUser(null)
      setSyncStatus('offline')
      showNotice('ارتباط با سرور برقرار نشد. دوباره وارد حساب شوید.')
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

  const update = useCallback((key: keyof AppData, rows: any) => {
    setData(old => ({
      ...old,
      [key]: rows
    }))
  }, [])

  const onSyncData = useCallback(
    (
      key: keyof AppData,
      value: AppData[keyof AppData]
    ): Promise<void> => {
      const task = syncQueueRef.current.then(async () => {
        const token = getToken()

        if (!token) {
          throw new Error('توکن ورود موجود نیست.')
        }

        syncingRef.current = true

        if (mountedRef.current) {
          setSyncStatus('syncing')
        }

        try {
          const result = await apiRequest('/data', token, {
            method: 'PATCH',
            body: JSON.stringify({
              key,
              value,
              revision: revisionRef.current
            })
          })

          revisionRef.current = Number(
            result.revision ?? revisionRef.current + 1
          )

          setLastSync(new Date())

          if (mountedRef.current) {
            setSyncStatus('online')
          }
        } catch (error: any) {
          if (error?.status === 409) {
            const remote = error.result

            if (remote?.data) {
              applyRemoteData(
                remote.data as AppData,
                Number(remote.revision || 0)
              )
            } else {
              await refreshRemoteData()
            }

            throw new Error(
              'اطلاعات توسط کاربر دیگری تغییر کرده است. نسخه تازه دریافت شد؛ تغییر خود را دوباره ثبت کن.'
            )
          }

          if (mountedRef.current) {
            setSyncStatus('offline')
          }

          throw error
        } finally {
          syncingRef.current = false
        }
      })

      syncQueueRef.current = task.then(
        () => undefined,
        () => undefined
      )

      return task
    },
    [applyRemoteData, refreshRemoteData]
  )

  const addActivity = useCallback(
    async (text: string) => {
      const activity = {
        id: createId(),
        text,
        date: new Date().toISOString()
      }

      const next = [
        activity,
        ...(dataRef.current.activities || [])
      ].slice(0, MAX_ACTIVITY_ITEMS)

      try {
        await onSyncData('activities', next)

        setData(old => ({
          ...old,
          activities: next
        }))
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

      revisionRef.current = Number(
        result.revision ?? revisionRef.current + 1
      )

      dataRef.current = next
      setData(next)
      saveData(next)
      setSyncStatus('online')
      setLastSync(new Date())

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

  // اتصال زنده، تلاش مجدد و دریافت پشتیبان دوره‌ای
  useEffect(() => {
    if (!user) return

    const token = getToken()

    if (!token) return

    let socket: WebSocket | null = null
    let reconnectTimer: number | null = null
    let pollTimer: number | null = null
    let reconnectDelay = 1500
    let stopped = false

    const connect = () => {
      if (stopped) return

      const protocol =
        location.protocol === 'https:' ? 'wss:' : 'ws:'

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

        if (mountedRef.current) {
          setSyncStatus(current =>
            current === 'syncing' ? current : 'online'
          )
        }
      }

      socket.onmessage = event => {
        try {
          const message = JSON.parse(event.data)

          if (message.type === 'data_updated') {
            addNotification(
              'اطلاعات باشگاه به‌روزرسانی شد',
              'تغییرات جدیدی از سمت سرور دریافت شده است.'
            )

            void syncQueueRef.current.then(async () => {
              try {
                await refreshRemoteData()

                if (mountedRef.current) {
                  setSyncStatus('online')
                }
              } catch (error) {
                console.error('Remote update refresh failed:', error)

                if (mountedRef.current) {
                  setSyncStatus('offline')
                }
              }
            })
          }
        } catch (error) {
          console.warn(
            'WebSocket message could not be parsed:',
            error
          )
        }
      }

      socket.onerror = () => {
        if (mountedRef.current) {
          setSyncStatus('offline')
        }
      }

      socket.onclose = () => {
        if (mountedRef.current) {
          setSyncStatus('offline')
        }

        scheduleReconnect()
      }
    }

    const scheduleReconnect = () => {
      if (stopped || reconnectTimer !== null) return

      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null
        connect()
      }, reconnectDelay)

      reconnectDelay = Math.min(reconnectDelay * 2, 30000)
    }

    connect()

    pollTimer = window.setInterval(async () => {
      if (stopped || syncingRef.current) return

      try {
        await refreshRemoteData()

        if (
          mountedRef.current &&
          socket?.readyState !== WebSocket.OPEN
        ) {
          setSyncStatus('online')
        }
      } catch {
        if (mountedRef.current) {
          setSyncStatus('offline')
        }
      }
    }, POLL_INTERVAL)

    return () => {
      stopped = true

      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer)
      }

      if (pollTimer !== null) {
        window.clearInterval(pollTimer)
      }

      if (socket) {
        socket.onclose = null
        socket.close()
      }
    }
  }, [user, refreshRemoteData, addNotification])

  // میانبرهای صفحه‌کلید
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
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
  }, [])

  const allowed = useMemo(() => {
    return nav.filter(([id]) => {
      if (id === 'coach') return isPrivileged(user)

      if (user && (user as any).isOwner === true) {
        return true
      }

      return can(user, id)
    })
  }, [user])

  const allowedModules = useMemo(
    () => allowed.map(item => item[0]),
    [allowed]
  )

  const searchResults = useMemo(
    () => buildSearchResults(data, search, allowedModules),
    [data, search, allowedModules]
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
              />

              {searchOpen && search.trim() && (
                <div className="xvr-popover">
                  <div className="xvr-popover-title">
                    نتایج جست‌وجو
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
                    <div className="xvr-popover-title">
                      مرکز اعلان‌ها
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
          {page}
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

  const upcoming = [
    ...data.trainings.map(training => ({
      ...training,
      kindLabel: 'تمرین',
      sortDate: training.date
    })),
    ...data.matches.map(match => ({
      ...match,
      title: `مسابقه با ${match.opponent}`,
      time: '—',
      location: match.venue,
      kindLabel: 'مسابقه',
      sortDate: match.date
    }))
  ]
    .filter(item => item.sortDate)
    .sort((a, b) => a.sortDate.localeCompare(b.sortDate))
    .slice(0, 4)

  const nextEvent = upcoming[0]
  const nextEventDate = nextEvent
    ? new Date(`${nextEvent.sortDate}T00:00:00`)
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
    (user as any).isOwner === true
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
            label="بازیکنان ثبت‌شده"
            value={visiblePlayers.length}
            sub={`${activePlayers} بازیکن فعال`}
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

        {!isPlayer && (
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
            upcoming.map((item: any) => (
              <div className="schedule-row" key={item.id}>
                <div className="date-tile">
                  <b>
                    {new Date(
                      item.sortDate + 'T00:00:00'
                    ).toLocaleDateString('fa-IR', {
                      day: '2-digit'
                    })}
                  </b>

                  <small>
                    {new Date(
                      item.sortDate + 'T00:00:00'
                    ).toLocaleDateString('fa-IR', {
                      month: 'short'
                    })}
                  </small>
                </div>

                <div className="schedule-info">
                  <b>{item.title ?? item.opponent}</b>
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
                {nextEvent.title || nextEvent.opponent}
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
    if ((user as any).isOwner === true) return true
    return can(user, link.id)
  })
}
