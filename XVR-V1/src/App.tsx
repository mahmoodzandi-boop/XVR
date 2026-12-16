
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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

const API = '/api'

async function apiRequest(path: string, token: string, options: RequestInit = {}) {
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
    Object.assign(error, { status: response.status, result })
    throw error
  }

  return result
}

export default function App() {
  const [data, setData] = useState<AppData>(() => loadData())
  const [user, setUser] = useState<User | null>(() => getSession())
  const [active, setActive] = useState('dashboard')
  const [menu, setMenu] = useState(false)
  const [notice, setNotice] = useState('')
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('checking')

  const revisionRef = useRef(0)
  const syncQueueRef = useRef<Promise<void>>(Promise.resolve())
  const mountedRef = useRef(true)

  const showNotice = useCallback((message: string) => {
    setNotice(message)
  }, [])

  const refreshRemoteData = useCallback(async () => {
    const token = getToken()
    if (!token) throw new Error('نشست کاربری معتبر نیست.')

    const result = await apiRequest('/data', token)

    if (result.data) {
      revisionRef.current = Number(result.revision || 0)
      setData(result.data as AppData)
      saveData(result.data as AppData)
      return true
    }

    revisionRef.current = Number(result.revision || 0)
    return false
  }, [])

  const initializeRemoteData = useCallback(async (currentUser: User) => {
    const token = getToken()
    if (!token) throw new Error('توکن ورود پیدا نشد.')

    const existing = await apiRequest('/data', token)

    if (existing.data) {
      revisionRef.current = Number(existing.revision || 0)
      setData(existing.data as AppData)
      saveData(existing.data as AppData)
      return
    }

    const privileged =
      currentUser.role === 'coach' ||
      currentUser.role === 'admin' ||
      (currentUser as any).isOwner === true

    if (!privileged) {
      throw new Error('اطلاعات مرکزی هنوز توسط مدیر باشگاه راه‌اندازی نشده است.')
    }

    const created = await apiRequest('/data', token, {
      method: 'POST',
      body: JSON.stringify({ data })
    })

    revisionRef.current = Number(created.revision || 1)
    setSyncStatus('online')
  }, [data])

  const validateAndLoadSession = useCallback(async () => {
    const token = getToken()
    const savedUser = getSession()

    if (!token || !savedUser) {
      setSyncStatus('offline')
      return
    }

    try {
      const session = await apiRequest('/session', token)

      if (!session.user) {
        throw new Error('نشست کاربری معتبر نیست.')
      }

      setUser(session.user as User)
      await initializeRemoteData(session.user as User)

      if (mountedRef.current) setSyncStatus('online')
    } catch (error) {
      console.error('Session initialization failed:', error)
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
    }
  }, [validateAndLoadSession])

  useEffect(() => {
    saveData(data)
  }, [data])

  const update = useCallback((key: keyof AppData, rows: any) => {
    setData(old => ({ ...old, [key]: rows }))
  }, [])

  const onSyncData = useCallback(
    (key: keyof AppData, value: AppData[keyof AppData]): Promise<void> => {
      const task = syncQueueRef.current.then(async () => {
        const token = getToken()
        if (!token) throw new Error('توکن ورود موجود نیست.')

        setSyncStatus('syncing')

        try {
          const result = await apiRequest('/data', token, {
            method: 'PATCH',
            body: JSON.stringify({
              key,
              value,
              revision: revisionRef.current
            })
          })

          revisionRef.current = Number(result.revision ?? revisionRef.current + 1)
          setSyncStatus('online')
        } catch (error: any) {
          if (error?.status === 409) {
            const remote = error.result

            if (remote?.data) {
              setData(remote.data as AppData)
              saveData(remote.data as AppData)
            }

            if (remote?.revision !== undefined) {
              revisionRef.current = Number(remote.revision)
            } else {
              await refreshRemoteData()
            }

            throw new Error(
              'اطلاعات توسط کاربر دیگری تغییر کرده است. اطلاعات تازه دریافت شد؛ تغییر خود را دوباره ثبت کن.'
            )
          }

          setSyncStatus('offline')
          throw error
        }
      })

      syncQueueRef.current = task.then(
        () => undefined,
        () => undefined
      )

      return task
    },
    [refreshRemoteData]
  )

  const addActivity = useCallback(async (text: string) => {
    const activity = {
      id: crypto.randomUUID(),
      text,
      date: new Date().toISOString()
    }

    const next = [activity, ...data.activities].slice(0, 80)

    try {
      await onSyncData('activities', next)
      setData(old => ({ ...old, activities: next }))
    } catch (error) {
      console.error('Activity sync failed:', error)
      showNotice('فعالیت ثبت شدنی نبود؛ اتصال سرور را بررسی کن.')
    }
  }, [data.activities, onSyncData, showNotice])

  const login = async (loggedInUser: User, token: string) => {
    setSession(loggedInUser)
    setToken(token)
    setUser(loggedInUser)
    setActive('dashboard')
    setSyncStatus('checking')

    try {
      await initializeRemoteData(loggedInUser)
      setSyncStatus('online')
      showNotice('ورود موفق بود؛ اطلاعات باشگاه همگام شد.')
    } catch (error) {
      console.error('Login data loading failed:', error)
      setSyncStatus('offline')
      showNotice(
        error instanceof Error
          ? error.message
          : 'ورود انجام شد اما دریافت اطلاعات مرکزی ناموفق بود.'
      )
    }
  }

  const logout = async () => {
    const token = getToken()

    if (token) {
      try {
        await apiRequest('/logout', token, { method: 'POST' })
      } catch (error) {
        console.warn('Remote logout failed:', error)
      }
    }

    setSession(null)
    setToken(null)
    setUser(null)
    setActive('dashboard')
    setSyncStatus('offline')
  }

  const backup = () => exportData(data)

  const restore = async (file: File) => {
    try {
      const next = await importData(file)
      const token = getToken()

      if (!token) throw new Error('ابتدا وارد حساب شوید.')

      const result = await apiRequest('/data', token, {
        method: 'PUT',
        body: JSON.stringify({
          data: next,
          revision: revisionRef.current
        })
      })

      revisionRef.current = Number(result.revision ?? revisionRef.current + 1)
      setData(next)
      saveData(next)
      setSyncStatus('online')
      showNotice('نسخه پشتیبان با موفقیت برای همه کاربران ثبت شد.')
    } catch (error) {
      console.error('Backup restore failed:', error)
      showNotice(
        error instanceof Error ? error.message : 'خطا در بازیابی نسخه پشتیبان.'
      )
    }
  }

  useEffect(() => {
    if (!user) return

    const token = getToken()
    if (!token) return

    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    const socket = new WebSocket(
      `${protocol}//${location.host}/ws?token=${encodeURIComponent(token)}`
    )

    socket.onopen = () => {
      setSyncStatus('online')
    }

    socket.onmessage = event => {
      try {
        const message = JSON.parse(event.data)

        if (message.type === 'data_updated') {
          void syncQueueRef.current.then(async () => {
            try {
              await refreshRemoteData()
              setSyncStatus('online')
            } catch (error) {
              console.error('Remote update refresh failed:', error)
              setSyncStatus('offline')
            }
          })
        }
      } catch (error) {
        console.warn('WebSocket message could not be parsed:', error)
      }
    }

    socket.onerror = () => setSyncStatus('offline')

    socket.onclose = () => {
      setSyncStatus(current => current === 'syncing' ? current : 'offline')
    }

    const poll = window.setInterval(() => {
      if (socket.readyState !== WebSocket.OPEN) {
        void refreshRemoteData().catch(() => setSyncStatus('offline'))
      }
    }, 20000)

    return () => {
      window.clearInterval(poll)
      socket.close()
    }
  }, [user, refreshRemoteData])

  const allowed = useMemo(
    () =>
      nav.filter(([id]) =>
        id === 'coach'
          ? user?.role === 'coach' ||
            user?.role === 'admin' ||
            (user as any)?.isOwner === true
          : can(user, id)
      ),
    [user]
  )

  if (!user) return <Login onLogin={login} />

  const privileged =
    user.role === 'coach' ||
    user.role === 'admin' ||
    (user as any).isOwner === true

  const page =
    active === 'dashboard' ? (
      <Dashboard data={data} user={user} setActive={setActive} />
    ) : active === 'coach' && privileged ? (
      <CoachPanel data={data} user={user} setActive={setActive} />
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
          if (confirm('فقط اطلاعات محلی این دستگاه حذف شوند؟')) {
            localStorage.removeItem('xvr.data.v2')
            location.reload()
          }
        }}
      />
    )

  const connectionLabel =
    syncStatus === 'online'
      ? 'همگام با سرور'
      : syncStatus === 'syncing'
        ? 'در حال همگام‌سازی'
        : syncStatus === 'checking'
          ? 'در حال بررسی اتصال'
          : 'عدم اتصال به سرور'

  return (
    <div className="app-shell">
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
            <div className="user-avatar">{user.name.slice(0, 1)}</div>
            <div>
              <b>{user.name}</b>
              <small>{user.nickname || roleLabel(user.role)}</small>
            </div>
          </div>

          <button className="nav-item logout" onClick={logout}>
            <Icon name="logout" /> خروج از حساب
          </button>

          <small className="version">XVR V1.2.0 · VERJA COMMAND</small>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button
            className="icon-btn mobile-menu"
            onClick={() => setMenu(true)}
          >
            <Icon name="menu" />
          </button>

          <div className="topbar-title">
            <span className="gold-dot" /> VERJA FUTSAL CLUB
            <span className="top-sep">/</span>
            {user.role === 'coach' ? 'اتاق فرمان مربی' : 'پنل باشگاه'}
          </div>

          <div className="topbar-right">
            <span
              className={`online-dot ${
                syncStatus === 'online' ? '' : 'offline'
              }`}
            />
            {connectionLabel}
            <div className="top-avatar">{user.name.slice(0, 1)}</div>
          </div>
        </header>

        <div className="content-wrap">{page}</div>

        <footer className="app-footer">
          XVR <span>·</span> ساخته‌شده برای مسیر قهرمانی ورجا
        </footer>
      </main>

      {notice && (
        <div className="toast" onClick={() => setNotice('')}>
          {notice} ×
        </div>
      )}
    </div>
  )
}

function Dashboard({
  data,
  user,
  setActive
}: {
  data: AppData
  user: User
  setActive: (s: string) => void
}) {
  const upcoming = [
    ...data.trainings.map(t => ({ ...t, kindLabel: 'تمرین' })),
    ...data.matches.map(m => ({
      ...m,
      title: `مسابقه با ${m.opponent}`,
      time: '—',
      location: m.venue,
      kindLabel: 'مسابقه'
    }))
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 4)

  const visiblePlayers =
    user.role === 'player'
      ? data.players.filter(p => p.id === user.playerId)
      : data.players

  return (
    <section className="dashboard">
      <div className="hero">
        <div className="hero-content">
          <div className="eyebrow">
            WELCOME TO VERJA · SEASON ۱۴۰۵–۱۴۰۶
          </div>
          <h1>
            برای لحظه‌های بزرگ،
            <br />
            <em>با هم آماده‌ایم.</em>
          </h1>
          <p>
            {user.role === 'coach'
              ? 'آقای نصرتی، اتاق فرمان اختصاصی شما آماده است.'
              : `${user.name} عزیز، ${
                  user.nickname ? `(${user.nickname}) ` : ''
                }به فضای اختصاصی ورجا خوش آمدی.`}
          </p>
          <button
            className="btn gold-btn"
            onClick={() =>
              setActive(
                user.role === 'coach' || user.role === 'admin'
                  ? 'players'
                  : 'profile'
              )
            }
          >
            مشاهده {user.role === 'player' ? 'پروفایل من' : 'ترکیب تیم'}{' '}
            <span>←</span>
          </button>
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
        <span className="muted-text">آخرین وضعیت ثبت‌شده</span>
      </div>

      <div className="stat-grid">
        {can(user, 'players') && (
          <StatCard
            label="بازیکنان ثبت‌شده"
            value={visiblePlayers.length}
            sub={`${
              visiblePlayers.filter(p => p.status === 'فعال').length
            } بازیکن فعال`}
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
        {user.role !== 'player' && (
          <StatCard
            label="مطالبات معوق"
            value={data.payments
              .filter(p => p.status === 'پرداخت‌نشده')
              .reduce((s, p) => s + p.amount, 0)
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
            upcoming.map((x: any) => (
              <div className="schedule-row" key={x.id}>
                <div className="date-tile">
                  <b>
                    {new Date(x.date + 'T00:00:00').toLocaleDateString(
                      'fa-IR',
                      { day: '2-digit' }
                    )}
                  </b>
                  <small>
                    {new Date(x.date + 'T00:00:00').toLocaleDateString(
                      'fa-IR',
                      { month: 'short' }
                    )}
                  </small>
                </div>
                <div className="schedule-info">
                  <b>{x.title ?? x.opponent}</b>
                  <small>
                    {x.kindLabel} · {x.location}
                  </small>
                </div>
                <span className="schedule-time">{x.time}</span>
              </div>
            ))
          ) : (
            <div className="empty">برنامه‌ای ثبت نشده است.</div>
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

          {data.announcements.slice(0, 3).map(a => (
            <article className="notice-row" key={a.id}>
              <span className="notice-mark">✦</span>
              <div>
                <b>{a.title}</b>
                <p>{a.body}</p>
                <small>{a.date}</small>
              </div>
            </article>
          ))}

          {!data.announcements.length && (
            <div className="empty">اطلاعیه‌ای وجود ندارد.</div>
          )}
        </section>
      </div>

      <div className="panel activity-panel">
        <div className="panel-heading">
          <h3>فعالیت‌های اخیر</h3>
          <span className="muted-text">گزارش ثبت‌شده</span>
        </div>

        {data.activities.slice(0, 4).map(a => (
          <div className="activity-row" key={a.id}>
            <span className="activity-dot" />
            <span>{a.text}</span>
            <small>{new Date(a.date).toLocaleString('fa-IR')}</small>
          </div>
        ))}

        {!data.activities.length && (
          <div className="empty">فعالیتی ثبت نشده است.</div>
        )}
      </div>
    </section>
  )
}
