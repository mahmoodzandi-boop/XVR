import { lazy, memo, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, HTMLInputTypeAttribute, ReactNode } from 'react'
import type {
  AppData,
  Player,
  Training,
  Match,
  Payment,
  Announcement,
  Video,
  Equipment,
  User,
  Club,
} from '../types'
import Modal from '../components/Modal'
import { Field, SelectField, TextField } from '../components/Field'
import Icon from '../components/Icons'
const TacticsStudio = lazy(() => import('../components/TacticsStudio'))
const Messenger = lazy(() => import('../components/Messenger'))

type DataKey = Exclude<keyof AppData, 'club'>
type EditableModule = 'players' | 'training' | 'matches' | 'payments' | 'announcements' | 'videos' | 'equipment'
type FormValue = Record<string, any>

type SyncState = 'idle' | 'syncing' | 'synced' | 'error'
type SyncHandler = (key: keyof AppData, value: AppData[keyof AppData]) => Promise<void>

type Props = {
  module: string
  data: AppData
  user: User
  update: (key: keyof AppData, value: AppData[keyof AppData]) => void
  /** Optional central-sync bridge. App.tsx will provide this when the Worker API is ready. */
  onSyncData?: SyncHandler
  addActivity: (text: string) => void
  onExport: () => void
  onImport: (file: File) => Promise<void>
  onReset: () => void
}

const MODULE_KEYS: Partial<Record<string, DataKey>> = {
  players: 'players',
  training: 'trainings',
  matches: 'matches',
  payments: 'payments',
  announcements: 'announcements',
  videos: 'videos',
  equipment: 'equipment',
  tactics: 'tactics',
}

const TITLE_MAP: Record<string, string> = {
  players: 'مدیریت بازیکنان',
  training: 'تمرین‌ها و حضور و غیاب',
  matches: 'مسابقات و نتایج',
  payments: 'امور مالی',
  tactics: 'مرکز تاکتیک',
  videos: 'مرکز ویدئو',
  announcements: 'اطلاعیه‌های باشگاه',
  equipment: 'تجهیزات تیم',
  statistics: 'آمار و عملکرد',
  profile: 'پروفایل من',
  settings: 'تنظیمات باشگاه',
}

const EDITABLE_MODULES: EditableModule[] = [
  'players', 'training', 'matches', 'payments', 'announcements', 'videos', 'equipment',
]

function localDate(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function createId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID()
    }
  } catch {
    // Use the fallback below when the browser does not expose randomUUID.
  }
  return `xvr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 11)}`
}

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : String(value ?? '').trim()
}

function safeNumber(value: unknown): number {
  const number = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(number) ? number : 0
}

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[ي]/g, 'ی')
    .replace(/[ك]/g, 'ک')
    .replace(/[ۀة]/g, 'ه')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 1776))
}

function canSearchMatch(value: unknown, query: string): boolean {
  if (!query) return true
  try {
    return normalizeSearch(JSON.stringify(value ?? '')).includes(query)
  } catch {
    return normalizeSearch(String(value ?? '')).includes(query)
  }
}

function isSafeWebUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

function attendanceOf(training: Training): string[] {
  const value = (training as Training & { attendance?: unknown }).attendance
  return Array.isArray(value)
    ? [...new Set(value.filter((id): id is string => typeof id === 'string'))]
    : []
}

function formatNumber(value: number): string {
  return safeNumber(value).toLocaleString('fa-IR')
}

function ModulePage({
  module,
  data,
  user,
  update,
  onSyncData,
  addActivity,
  onExport,
  onImport,
  onReset,
}: Props) {
  const [query, setQuery] = useState('')
  const [modal, setModal] = useState(false)
  const [editing, setEditing] = useState<FormValue | null>(null)
  const [form, setForm] = useState<FormValue>({})
  const [formError, setFormError] = useState('')
  const [syncState, setSyncState] = useState<SyncState>('idle')
  const syncQueueRef = useRef<Promise<void>>(Promise.resolve())
  const syncBusyRef = useRef(false)

  const isAdmin = user.role === 'admin'
  const canEdit = isAdmin || user.role === 'coach'
  const canEditTactics = canEdit || user.role === 'captain'
  const deferredQuery = useDeferredValue(query)
  const normalizedQuery = useMemo(() => normalizeSearch(deferredQuery.trim()), [deferredQuery])

  useEffect(() => {
    setQuery('')
    setModal(false)
    setEditing(null)
    setForm({})
    setFormError('')
  }, [module])

  // Captains have roster visibility. Players only see their own linked record.
  const visiblePlayers = useMemo(() => {
    if (user.role === 'admin' || user.role === 'coach' || user.role === 'captain') {
      return data.players
    }
    return data.players.filter(player => player.id === user.playerId)
  }, [data.players, user.playerId, user.role])

  const title = TITLE_MAP[module] ?? 'XVR'
  const collectionKey = MODULE_KEYS[module]

  /**
   * All module writes pass through this function.
   * Until App.tsx supplies onSyncData, writes stay local and the UI says so.
   * Future contract: onSyncData must resolve only after the Worker confirms persistence.
   */
  const commitUpdate = async (
    key: keyof AppData,
    value: AppData[keyof AppData],
  ): Promise<boolean> => {
    // Prevent two full-snapshot writes from racing and overwriting one another.
    if (syncBusyRef.current) return false
    syncBusyRef.current = true

    try {
      if (!onSyncData) {
        update(key, value)
        return true
      }

      setSyncState('syncing')
      const operation = syncQueueRef.current.then(async () => {
        // The bridge must reject when the Worker does not confirm the write.
        await onSyncData(key, value)
        update(key, value)
      })
      syncQueueRef.current = operation.then(() => undefined, () => undefined)
      await operation
      setSyncState('synced')
      return true
    } catch (error) {
      console.error('XVR central sync failed:', error)
      setSyncState('error')
      return false
    } finally {
      syncBusyRef.current = false
    }
  }
  const collectionCount = collectionKey && Array.isArray(data[collectionKey])
    ? (data[collectionKey] as unknown as unknown[]).length
    : 0

  const open = (item: object | null = null) => {
    if (!canEdit || !EDITABLE_MODULES.includes(module as EditableModule)) return
    setEditing(item ? { ...item } : null)
    setForm(item ? { ...item } : {})
    setFormError('')
    setModal(true)
  }

  const closeModal = () => {
    setModal(false)
    setEditing(null)
    setForm({})
    setFormError('')
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canEdit) {
      setFormError('سطح دسترسی شما اجازهٔ ثبت یا ویرایش این اطلاعات را نمی‌دهد.')
      return
    }

    const key = MODULE_KEYS[module]
    if (!key || !EDITABLE_MODULES.includes(module as EditableModule)) {
      setFormError('این بخش از مسیر ثبت اطلاعات پشتیبانی نمی‌کند.')
      return
    }

    const id = editing?.id ? String(editing.id) : createId()
    const isEditing = Boolean(editing?.id)

    try {
      switch (module) {
        case 'players': {
          const name = cleanText(form.name)
          const phone = cleanText(form.phone)
          const jersey = Number(form.jersey)
          if (!name || !phone || !Number.isInteger(jersey) || jersey < 1 || jersey > 99) {
            setFormError('نام، شماره تماس و شماره پیراهن معتبر (۱ تا ۹۹) الزامی است.')
            return
          }
          if (data.players.some(player => player.id !== id && player.jersey === jersey)) {
            setFormError('این شماره پیراهن قبلاً برای بازیکن دیگری ثبت شده است.')
            return
          }
          const player: Player = {
            ...(form as Player),
            id,
            name,
            phone,
            jersey,
            nickname: cleanText(form.nickname) || 'بدون لقب',
            ageGroup: form.ageGroup === 'خردسالان' ? 'خردسالان' : 'نوجوانان',
            position: cleanText(form.position) || 'تعیین‌نشده',
            status: form.status === 'مصدوم' || form.status === 'غیرفعال' ? form.status : 'فعال',
            birthDate: cleanText(form.birthDate),
            joinedAt: cleanText(form.joinedAt) || localDate(),
            notes: cleanText(form.notes),
          }
          const next = isEditing
            ? data.players.map(item => item.id === id ? player : item)
            : [player, ...data.players]
          if (!(await commitUpdate('players', next))) {
            setFormError('اتصال همگام‌سازی مرکزی ناموفق بود؛ اطلاعات ذخیره نشد. دوباره تلاش کنید.')
            return
          }
          break
        }

        case 'training': {
          const titleValue = cleanText(form.title)
          const dateValue = cleanText(form.date)
          const timeValue = cleanText(form.time)
          const location = cleanText(form.location)
          if (!titleValue || !dateValue || !timeValue || !location) {
            setFormError('عنوان، تاریخ، ساعت و مکان تمرین باید تکمیل شوند.')
            return
          }
          const allowedIds = new Set(data.players.map(player => player.id))
          const attendance = Array.isArray(form.attendance)
            ? [...new Set(form.attendance.filter((playerId: unknown): playerId is string =>
                typeof playerId === 'string' && allowedIds.has(playerId),
              ))]
            : []
          const training: Training = {
            ...(form as Training),
            id,
            title: titleValue,
            date: dateValue,
            time: timeValue,
            location,
            kind: cleanText(form.kind) || 'ترکیبی',
            notes: cleanText(form.notes),
            attendance,
          }
          const next = isEditing
            ? data.trainings.map(item => item.id === id ? training : item)
            : [training, ...data.trainings]
          if (!(await commitUpdate('trainings', next))) {
            setFormError('اتصال همگام‌سازی مرکزی ناموفق بود؛ اطلاعات ذخیره نشد. دوباره تلاش کنید.')
            return
          }
          break
        }

        case 'matches': {
          const opponent = cleanText(form.opponent)
          const dateValue = cleanText(form.date)
          if (!opponent || !dateValue) {
            setFormError('نام تیم حریف و تاریخ مسابقه الزامی است.')
            return
          }
          const parseScore = (value: unknown): number | null => {
            if (value === '' || value === null || value === undefined) return null
            const score = Number(value)
            return Number.isInteger(score) && score >= 0 ? score : Number.NaN
          }
          const ourScore = parseScore(form.ourScore)
          const theirScore = parseScore(form.theirScore)
          if (Number.isNaN(ourScore) || Number.isNaN(theirScore)) {
            setFormError('گل‌های دو تیم باید عدد صحیح و صفر یا بیشتر باشند.')
            return
          }
          const match: Match = {
            ...(form as Match),
            id,
            opponent,
            date: dateValue,
            venue: cleanText(form.venue),
            competition: cleanText(form.competition),
            ourScore,
            theirScore,
            scorers: Array.isArray(form.scorers) ? form.scorers : [],
            notes: cleanText(form.notes),
          }
          const next = isEditing
            ? data.matches.map(item => item.id === id ? match : item)
            : [match, ...data.matches]
          if (!(await commitUpdate('matches', next))) {
            setFormError('اتصال همگام‌سازی مرکزی ناموفق بود؛ اطلاعات ذخیره نشد. دوباره تلاش کنید.')
            return
          }
          break
        }

        case 'payments': {
          const playerId = cleanText(form.playerId)
          const month = cleanText(form.month)
          const amount = Number(form.amount)
          if (!data.players.some(player => player.id === playerId) || !month ||
              !Number.isSafeInteger(amount) || amount <= 0) {
            setFormError('بازیکن، ماه پرداخت و مبلغ معتبر و بزرگ‌تر از صفر الزامی است.')
            return
          }
          const payment: Payment = {
            ...(form as Payment),
            id,
            playerId,
            month,
            amount,
            date: cleanText(form.date) || localDate(),
            status: form.status === 'پرداخت‌شده' ? 'پرداخت‌شده' : 'پرداخت‌نشده',
            note: cleanText(form.note),
          }
          const next = isEditing
            ? data.payments.map(item => item.id === id ? payment : item)
            : [payment, ...data.payments]
          if (!(await commitUpdate('payments', next))) {
            setFormError('اتصال همگام‌سازی مرکزی ناموفق بود؛ اطلاعات ذخیره نشد. دوباره تلاش کنید.')
            return
          }
          break
        }

        case 'announcements': {
          const announcementTitle = cleanText(form.title)
          const body = cleanText(form.body)
          if (!announcementTitle || !body) {
            setFormError('عنوان و متن اطلاعیه را کامل وارد کنید.')
            return
          }
          const announcement: Announcement = {
            ...(form as Announcement),
            id,
            title: announcementTitle,
            body,
            date: cleanText(form.date) || localDate(),
          }
          const next = isEditing
            ? data.announcements.map(item => item.id === id ? announcement : item)
            : [announcement, ...data.announcements]
          if (!(await commitUpdate('announcements', next))) {
            setFormError('اتصال همگام‌سازی مرکزی ناموفق بود؛ اطلاعات ذخیره نشد. دوباره تلاش کنید.')
            return
          }
          break
        }

        case 'videos': {
          const videoTitle = cleanText(form.title)
          const url = cleanText(form.url)
          if (!videoTitle || !url || !isSafeWebUrl(url)) {
            setFormError('عنوان ویدئو و یک نشانی معتبر با http یا https الزامی است.')
            return
          }
          const video: Video = {
            ...(form as Video),
            id,
            title: videoTitle,
            url,
            category: cleanText(form.category) || 'عمومی',
            description: cleanText(form.description),
          }
          const next = isEditing
            ? data.videos.map(item => item.id === id ? video : item)
            : [video, ...data.videos]
          if (!(await commitUpdate('videos', next))) {
            setFormError('اتصال همگام‌سازی مرکزی ناموفق بود؛ اطلاعات ذخیره نشد. دوباره تلاش کنید.')
            return
          }
          break
        }

        case 'equipment': {
          const playerId = cleanText(form.playerId)
          const itemName = cleanText(form.item)
          if (!data.players.some(player => player.id === playerId) || !itemName) {
            setFormError('انتخاب بازیکن و نام وسیله الزامی است.')
            return
          }
          const equipment: Equipment = {
            ...(form as Equipment),
            id,
            playerId,
            item: itemName,
            size: cleanText(form.size),
            status: form.status === 'تحویل‌شده' ? 'تحویل‌شده' : 'در انتظار',
            date: cleanText(form.date) || localDate(),
            note: cleanText(form.note),
          }
          const next = isEditing
            ? data.equipment.map(item => item.id === id ? equipment : item)
            : [equipment, ...data.equipment]
          if (!(await commitUpdate('equipment', next))) {
            setFormError('اتصال همگام‌سازی مرکزی ناموفق بود؛ اطلاعات ذخیره نشد. دوباره تلاش کنید.')
            return
          }
          break
        }

        default:
          setFormError('نوع اطلاعات انتخاب‌شده معتبر نیست.')
          return
      }

      addActivity(`${isEditing ? 'ویرایش' : 'ثبت'} ${title}`)
      closeModal()
    } catch (error) {
      console.error('XVR module save failed:', error)
      setFormError('ذخیره اطلاعات انجام نشد. دوباره تلاش کنید.')
    }
  }

  const remove = async (item: { id: string }) => {
    if (!canEdit) return
    const key = MODULE_KEYS[module]
    if (!key || !window.confirm('این مورد حذف شود؟ این عملیات قابل بازگشت نیست.')) return

    const rows = data[key] as unknown as Array<{ id: string }>
    const next = rows.filter(row => row.id !== item.id) as AppData[keyof AppData]
    const saved = await commitUpdate(key, next)
    if (!saved) {
      setSyncState('error')
      return
    }
    addActivity(`حذف مورد از ${title}`)
  }

  const playerName = (playerId: string) =>
    data.players.find(player => player.id === playerId)?.name ?? 'بازیکن حذف‌شده'

  const filtered = <T,>(items: T[]): T[] =>
    items.filter(item => canSearchMatch(item, normalizedQuery))

  const table = (
    headers: string[],
    rows: Array<{ id: string }>,
    renderRow: (row: any) => ReactNode,
  ) => (
    <div className="table-wrap xvr-table-wrap">
      <table className="xvr-data-table">
        <thead>
          <tr>{headers.map(header => <th key={header}>{header}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(row => <tr key={row.id}>{renderRow(row)}</tr>)}
        </tbody>
      </table>
      {!rows.length && (
        <div className="empty xvr-empty-state">
          {normalizedQuery ? 'موردی با عبارت جست‌وجوشده پیدا نشد.' : 'هنوز موردی ثبت نشده است.'}
        </div>
      )}
    </div>
  )

  const action = (item: { id: string }) => (
    <div className="row-actions xvr-row-actions">
      {canEdit && (
        <>
          <button type="button" className="icon-btn" onClick={() => open(item)} title="ویرایش" aria-label="ویرایش">
            <Icon name="edit" />
          </button>
          <button type="button" className="icon-btn danger" onClick={() => remove(item)} title="حذف" aria-label="حذف">
            <Icon name="trash" />
          </button>
        </>
      )}
    </div>
  )

  const input = (
    key: string,
    label: string,
    type: HTMLInputTypeAttribute = 'text',
    required = false,
  ) => (
    <Field
      label={label}
      type={type}
      required={required}
      min={type === 'number' ? (key === 'jersey' || key === 'amount' ? 1 : 0) : undefined}
      max={key === 'jersey' ? 99 : undefined}
      step={type === 'number' ? 1 : undefined}
      value={form[key] ?? ''}
      onChange={event => setForm((current: FormValue) => ({ ...current, [key]: event.target.value }))}
    />
  )

  const select = (key: string, label: string, options: string[]) => (
    <SelectField
      label={label}
      value={form[key] ?? options[0]}
      onChange={event => setForm((current: FormValue) => ({ ...current, [key]: event.target.value }))}
    >
      {options.map(option => <option key={option} value={option}>{option}</option>)}
    </SelectField>
  )

  const playerSelect = (
    <SelectField
      label="بازیکن"
      required
      value={form.playerId ?? ''}
      onChange={event => setForm((current: FormValue) => ({ ...current, playerId: event.target.value }))}
    >
      <option value="">انتخاب بازیکن</option>
      {data.players.map(player => <option value={player.id} key={player.id}>{player.name}</option>)}
    </SelectField>
  )

  let content: ReactNode = null

  switch (module) {
    case 'players': {
      const headers = ['بازیکن', 'شماره', 'پست', 'وضعیت', 'تماس', 'عملیات']
      const renderPlayer = (player: Player) => (
        <>
          <td>
            <b className={player.captainRank ? 'captain-name' : ''}>
              {player.name} {player.captainRank ? <span className="captain-crown">♛</span> : null}
            </b>
            <small className="cell-sub">
              {player.nickname} · {player.ageGroup}
              {player.captainRank ? ` · کاپیتان ${['', 'اول', 'دوم', 'سوم'][player.captainRank] ?? ''}` : ''}
            </small>
          </td>
          <td><span className="jersey">{player.jersey}</span></td>
          <td>{player.position || '—'}</td>
          <td>
            <span className={`status ${player.status === 'فعال' ? 'good' : player.status === 'مصدوم' ? 'warn' : 'muted'}`}>
              {player.status || 'نامشخص'}
            </span>
          </td>
          <td>{player.phone || '—'}</td>
          <td>{action(player)}</td>
        </>
      )
      const roster = filtered(visiblePlayers)
      content = (
        <div className="roster-groups xvr-roster-groups">
          <div className="xvr-group-heading"><h3>رده نوجوانان</h3><span>{formatNumber(roster.filter(player => player.ageGroup === 'نوجوانان').length)} بازیکن</span></div>
          {table(headers, roster.filter(player => player.ageGroup === 'نوجوانان'), renderPlayer)}
          <div className="xvr-group-heading"><h3>رده خردسالان</h3><span>{formatNumber(roster.filter(player => player.ageGroup === 'خردسالان').length)} بازیکن</span></div>
          {table(headers, roster.filter(player => player.ageGroup === 'خردسالان'), renderPlayer)}
        </div>
      )
      break
    }

    case 'training': {
      const rows = filtered(data.trainings)
      content = table(
        ['عنوان', 'تاریخ و ساعت', 'مکان', 'نوع', 'حاضرین', 'عملیات'],
        rows,
        (training: Training) => (
          <>
            <td><b>{training.title}</b></td>
            <td>{training.date} · {training.time}</td>
            <td>{training.location}</td>
            <td>{training.kind || '—'}</td>
            <td>{formatNumber(attendanceOf(training).length)} نفر</td>
            <td>
              {canEdit && <button type="button" className="btn tiny" onClick={() => open(training)}>مدیریت تمرین و حضور</button>}
              {action(training)}
            </td>
          </>
        ),
      )
      break
    }

    case 'matches': {
      content = table(
        ['حریف', 'تاریخ', 'مسابقه', 'نتیجه', 'مکان', 'عملیات'],
        filtered(data.matches),
        (match: Match) => (
          <>
            <td><b>{match.opponent}</b></td>
            <td>{match.date}</td>
            <td>{match.competition || '—'}</td>
            <td><b>{match.ourScore ?? '—'} : {match.theirScore ?? '—'}</b></td>
            <td>{match.venue || '—'}</td>
            <td>{action(match)}</td>
          </>
        ),
      )
      break
    }

    case 'payments': {
      const payments = data.payments.filter(payment =>
        user.role === 'admin' || user.role === 'coach' || payment.playerId === user.playerId,
      )
      content = table(
        ['بازیکن', 'ماه', 'مبلغ', 'وضعیت', 'تاریخ', 'عملیات'],
        filtered(payments),
        (payment: Payment) => (
          <>
            <td>{playerName(payment.playerId)}</td>
            <td>{payment.month}</td>
            <td>{formatNumber(payment.amount)} تومان</td>
            <td>
              <span className={`status ${payment.status === 'پرداخت‌شده' ? 'good' : 'warn'}`}>
                {payment.status}
              </span>
            </td>
            <td>{payment.date || '—'}</td>
            <td>{action(payment)}</td>
          </>
        ),
      )
      break
    }

    case 'announcements': {
      const announcements = filtered(data.announcements)
      content = announcements.length ? (
        <div className="announcement-grid xvr-announcement-grid">
          {announcements.map((announcement: Announcement) => (
            <article className="announcement xvr-announcement-card" key={announcement.id}>
              <div className="xvr-announcement-meta"><span>اطلاعیه باشگاه</span><small>{announcement.date || '—'}</small></div>
              <h3>{announcement.title}</h3>
              <p>{announcement.body}</p>
              {action(announcement)}
            </article>
          ))}
        </div>
      ) : <div className="empty">{normalizedQuery ? 'اطلاعیه‌ای مطابق جست‌وجو پیدا نشد.' : 'هنوز اطلاعیه‌ای ثبت نشده است.'}</div>
      break
    }

    case 'videos': {
      const videos = filtered(data.videos)
      content = videos.length ? (
        <div className="video-grid xvr-video-grid">
          {videos.map((video: Video) => (
            <article className="video-card xvr-video-card" key={video.id}>
              <div className="video-art xvr-video-art"><Icon name="play" size={34} /></div>
              <div className="xvr-video-details">
                <small>{video.category || 'عمومی'}</small>
                <h3>{video.title}</h3>
                <p>{video.description || 'بدون توضیحات'}</p>
                {isSafeWebUrl(video.url) ? (
                  <a href={video.url} target="_blank" rel="noopener noreferrer" className="text-link">مشاهده منبع ↗</a>
                ) : <span className="muted-text">نشانی ویدئو معتبر نیست.</span>}
                {action(video)}
              </div>
            </article>
          ))}
        </div>
      ) : <div className="empty">{normalizedQuery ? 'ویدئویی مطابق جست‌وجو پیدا نشد.' : 'هنوز ویدئویی ثبت نشده است.'}</div>
      break
    }

    case 'equipment': {
      content = table(
        ['بازیکن', 'وسیله', 'سایز', 'وضعیت', 'تاریخ', 'عملیات'],
        filtered(data.equipment),
        (equipment: Equipment) => (
          <>
            <td>{playerName(equipment.playerId)}</td>
            <td>{equipment.item}</td>
            <td>{equipment.size || '—'}</td>
            <td>
              <span className={`status ${equipment.status === 'تحویل‌شده' ? 'good' : 'warn'}`}>
                {equipment.status}
              </span>
            </td>
            <td>{equipment.date || '—'}</td>
            <td>{action(equipment)}</td>
          </>
        ),
      )
      break
    }

    case 'tactics':
      content = (
        <Suspense fallback={<div className="xvr-module-loading" role="status">در حال بارگذاری مرکز تاکتیک...</div>}>
        <TacticsStudio
          players={data.players}
          tactics={data.tactics}
          onSave={tactic => {
            if (!canEditTactics) return
            void commitUpdate('tactics', [tactic, ...data.tactics.filter(item => item.id !== tactic.id)])
          }}
          onDelete={id => {
            if (!canEditTactics) return
            void commitUpdate('tactics', data.tactics.filter(tactic => tactic.id !== id))
          }}
          onActivity={addActivity}
          readOnly={!canEditTactics}
        />
        </Suspense>
      )
      break

    case 'messenger':
      content = (
        <Suspense fallback={<div className="xvr-module-loading" role="status">در حال آماده‌سازی پیام‌رسان...</div>}>
          <Messenger user={user} data={data} />
        </Suspense>
      )
      break

    case 'statistics':
      content = <Stats data={data} showFinance={canEdit} />
      break

    case 'profile': {
      const player = data.players.find(item => item.id === user.playerId)
      content = player ? (
        <div className="profile-card xvr-profile-card">
          <div className="profile-avatar">{player.jersey}</div>
          <h2 className={player.captainRank ? 'captain-name' : ''}>{player.name}</h2>
          <p>{player.nickname} · {player.ageGroup} · {player.position} · شماره {player.jersey}</p>
          <div className="profile-facts">
            <span>تلفن: {player.phone || 'ثبت نشده'}</span>
            <span>وضعیت: {player.status}</span>
            <span>تاریخ عضویت: {player.joinedAt || '—'}</span>
          </div>
          {player.notes && <p className="xvr-profile-notes">{player.notes}</p>}
        </div>
      ) : <div className="empty">پروفایل بازیکن به این حساب متصل نشده است.</div>
      break
    }

    case 'settings':
      content = (
        <Settings
          data={data}
          commitUpdate={commitUpdate}
          onExport={onExport}
          onImport={onImport}
          onReset={onReset}
        />
      )
      break

    default:
      content = <div className="empty">این بخش در دسترس نیست.</div>
  }

  const canCreate = canEdit && EDITABLE_MODULES.includes(module as EditableModule)

  return (
    <section className="page-content xvr-module-page">
      <div className="page-head xvr-module-head">
        <div>
          <div className="eyebrow">VERJA / XVR · CLUB SYSTEM</div>
          <h1>{title}</h1>
          <p>{module === 'players' && user.role === 'captain'
            ? 'ترکیب تیم و اطلاعات بازیکنان باشگاه'
            : 'مدیریت یکپارچه، دقیق و قابل پیگیری باشگاه'}</p>
        </div>
        {canCreate && (
          <button type="button" className="btn primary xvr-create-button" onClick={() => open()}>
            <Icon name="plus" /> افزودن مورد جدید
          </button>
        )}
      </div>

      <div className={`xvr-sync-status ${onSyncData ? `is-${syncState}` : 'is-local'}`} role="status" aria-live="polite" style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '0 0 18px', padding: '12px 14px', border: '1px solid rgba(212,175,55,.22)', borderRadius: 14, background: 'rgba(212,175,55,.055)' }}>
        <span className="xvr-sync-status-dot" style={{ flex: '0 0 9px', width: 9, height: 9, borderRadius: '50%', background: !onSyncData ? '#d6a83f' : syncState === 'synced' ? '#38b87a' : syncState === 'error' ? '#df6464' : '#d6a83f', boxShadow: '0 0 12px currentColor' }} />
        <div style={{ minWidth: 0 }}>
          <strong style={{ display: 'block', fontSize: 13 }}>{!onSyncData
            ? 'ذخیره‌سازی محلی فعال است'
            : syncState === 'syncing'
              ? 'در حال همگام‌سازی با سرور…'
              : syncState === 'synced'
                ? 'آخرین تغییر با سرور همگام شد'
                : syncState === 'error'
                  ? 'همگام‌سازی ناموفق بود'
                  : 'در انتظار اتصال به سرویس همگام‌سازی'}</strong>
          <small style={{ display: 'block', marginTop: 3, opacity: .72, lineHeight: 1.6 }}>{!onSyncData
            ? 'اتصال مرکزی هنوز از App و Worker فعال نشده؛ این تغییرات فعلاً فقط روی همین دستگاه ذخیره می‌شوند.'
            : syncState === 'error'
              ? 'تغییر ذخیره نشد. اتصال را بررسی کنید و دوباره تلاش کنید.'
              : 'ذخیرهٔ مرکزی باید توسط سرور تأیید شود.'}</small>
        </div>
      </div>

      {module !== 'statistics' && module !== 'profile' && module !== 'settings' && module !== 'tactics' && module !== 'messenger' && (
        <div className="toolbar xvr-module-toolbar">
          <label className="search-box xvr-search-box">
            <Icon name="search" />
            <input
              type="search"
              placeholder="جست‌وجو در نام، توضیحات و اطلاعات این بخش..."
              value={query}
              onChange={event => setQuery(event.target.value)}
              aria-label="جست‌وجو در این بخش"
            />
            {query && <button type="button" className="xvr-clear-search" onClick={() => setQuery('')} aria-label="پاک کردن جست‌وجو">×</button>}
          </label>
          <span className="muted-text xvr-record-count">
            {formatNumber(collectionCount)} مورد در سامانه
          </span>
        </div>
      )}

      {content}

      {modal && (
        <Modal title={editing ? 'ویرایش اطلاعات' : 'ثبت مورد جدید'} onClose={closeModal}>
          <form className="form-grid xvr-module-form" onSubmit={save} noValidate>
            {formError && <div className="form-error xvr-form-error" role="alert">{formError}</div>}

            {module === 'players' && <>
              {input('name', 'نام و نام خانوادگی', 'text', true)}
              {input('nickname', 'لقب بازیکن')}
              {select('ageGroup', 'رده سنی', ['نوجوانان', 'خردسالان'])}
              {input('jersey', 'شماره پیراهن (۱ تا ۹۹)', 'number', true)}
              {input('phone', 'شماره تماس', 'tel', true)}
              {input('birthDate', 'تاریخ تولد', 'date')}
              {select('position', 'پست بازی', ['راس', 'فیکس', 'عقب‌گیر', 'دروازه‌بان'])}
              {select('status', 'وضعیت', ['فعال', 'غیرفعال', 'مصدوم'])}
              {input('joinedAt', 'تاریخ عضویت', 'date')}
              <TextField label="اطلاعات تکمیلی" value={form.notes ?? ''} onChange={event => setForm((current: FormValue) => ({ ...current, notes: event.target.value }))} />
            </>}

            {module === 'training' && <>
              {input('title', 'عنوان تمرین', 'text', true)}
              {input('date', 'تاریخ', 'date', true)}
              {input('time', 'ساعت', 'time', true)}
              {input('location', 'مکان', 'text', true)}
              {select('kind', 'نوع تمرین', ['تاکتیکی', 'بدنسازی', 'تکنیکی', 'ریکاوری', 'ترکیبی'])}
              <TextField label="توضیحات" value={form.notes ?? ''} onChange={event => setForm((current: FormValue) => ({ ...current, notes: event.target.value }))} />
              <label className="field span-2 xvr-attendance-field">
                <span>حاضران جلسه</span>
                <div className="check-grid xvr-attendance-grid">
                  {data.players.map(player => {
                    const selected = attendanceOf({ attendance: form.attendance } as Training).includes(player.id)
                    return (
                      <label key={player.id}>
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={event => setForm((current: FormValue) => {
                            const currentIds = attendanceOf({ attendance: current.attendance } as Training)
                            return {
                              ...current,
                              attendance: event.target.checked
                                ? [...currentIds, player.id]
                                : currentIds.filter(idValue => idValue !== player.id),
                            }
                          })}
                        />
                        {player.name}
                      </label>
                    )
                  })}
                </div>
              </label>
            </>}

            {module === 'matches' && <>
              {input('opponent', 'تیم حریف', 'text', true)}
              {input('date', 'تاریخ مسابقه', 'date', true)}
              {input('venue', 'مکان مسابقه')}
              {input('competition', 'نام رقابت')}
              {input('ourScore', 'گل ورجا', 'number')}
              {input('theirScore', 'گل حریف', 'number')}
              <TextField label="شرح مسابقه" value={form.notes ?? ''} onChange={event => setForm((current: FormValue) => ({ ...current, notes: event.target.value }))} />
            </>}

            {module === 'payments' && <>
              {playerSelect}
              {input('amount', 'مبلغ (تومان)', 'number', true)}
              {input('month', 'ماه پرداخت', 'text', true)}
              {input('date', 'تاریخ پرداخت', 'date')}
              {select('status', 'وضعیت', ['پرداخت‌شده', 'پرداخت‌نشده'])}
              {input('note', 'توضیحات')}
            </>}

            {module === 'announcements' && <>
              {input('title', 'عنوان اطلاعیه', 'text', true)}
              <TextField label="متن اطلاعیه" required value={form.body ?? ''} onChange={event => setForm((current: FormValue) => ({ ...current, body: event.target.value }))} />
            </>}

            {module === 'videos' && <>
              {input('title', 'عنوان ویدئو', 'text', true)}
              {input('category', 'دسته‌بندی')}
              {input('url', 'لینک ویدئو', 'url', true)}
              <TextField label="توضیحات" value={form.description ?? ''} onChange={event => setForm((current: FormValue) => ({ ...current, description: event.target.value }))} />
            </>}

            {module === 'equipment' && <>
              {playerSelect}
              {input('item', 'وسیله', 'text', true)}
              {input('size', 'سایز')}
              {select('status', 'وضعیت', ['در انتظار', 'تحویل‌شده'])}
              {input('date', 'تاریخ', 'date')}
              {input('note', 'توضیحات')}
            </>}

            <div className="form-actions span-2 xvr-form-actions">
              <button type="button" className="btn ghost" onClick={closeModal}>انصراف</button>
              <button className="btn primary" type="submit">{editing ? 'ذخیره تغییرات' : 'ثبت اطلاعات'}</button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  )
}

function Stats({ data, showFinance }: { data: AppData; showFinance: boolean }) {
  const active = data.players.filter(player => player.status === 'فعال').length
  const injured = data.players.filter(player => player.status === 'مصدوم').length
  const playedMatches = data.matches.filter(match =>
    typeof match.ourScore === 'number' && Number.isFinite(match.ourScore) &&
    typeof match.theirScore === 'number' && Number.isFinite(match.theirScore),
  )
  const wins = playedMatches.filter(match => safeNumber(match.ourScore) > safeNumber(match.theirScore)).length
  const draws = playedMatches.filter(match => safeNumber(match.ourScore) === safeNumber(match.theirScore)).length
  const losses = playedMatches.length - wins - draws
  const totalAttendance = data.trainings.reduce((sum, training) => sum + attendanceOf(training).length, 0)
  const averageAttendance = data.trainings.length ? totalAttendance / data.trainings.length : 0
  const attendanceCapacity = data.trainings.length * data.players.length
  const attendanceRate = attendanceCapacity ? Math.min(100, Math.round(totalAttendance / attendanceCapacity * 100)) : 0
  const paid = data.payments
    .filter(payment => payment.status === 'پرداخت‌شده')
    .reduce((sum, payment) => sum + safeNumber(payment.amount), 0)
  const due = data.payments
    .filter(payment => payment.status === 'پرداخت‌نشده')
    .reduce((sum, payment) => sum + safeNumber(payment.amount), 0)
  const activeRate = data.players.length ? Math.round(active / data.players.length * 100) : 0

  return (
    <div className="stats-grid xvr-stats-grid">
      <div className="panel xvr-stat-panel">
        <small>بازیکنان فعال</small>
        <h2>{formatNumber(active)} / {formatNumber(data.players.length)}</h2>
        <div className="bar"><i style={{ width: `${activeRate}%` }} /></div>
        <p>{formatNumber(injured)} بازیکن مصدوم</p>
      </div>
      <div className="panel xvr-stat-panel">
        <small>جلسات تمرین</small>
        <h2>{formatNumber(data.trainings.length)}</h2>
        <p>جلسه ثبت‌شده در سامانه</p>
      </div>
      <div className="panel xvr-stat-panel">
        <small>مسابقات برگزارشده با نتیجه</small>
        <h2>{formatNumber(playedMatches.length)}</h2>
        <p>{formatNumber(wins)} برد · {formatNumber(draws)} مساوی · {formatNumber(losses)} باخت</p>
      </div>
      <div className="panel xvr-stat-panel">
        <small>میانگین حضور تمرین</small>
        <h2>{formatNumber(Math.round(averageAttendance * 10) / 10)} نفر</h2>
        <p>نرخ حضور ثبت‌شده: {formatNumber(attendanceRate)}٪</p>
      </div>
      {showFinance && <>
        <div className="panel xvr-stat-panel">
          <small>مجموع دریافتی</small>
          <h2>{formatNumber(paid)}</h2>
          <p>تومان · پرداخت‌های ثبت‌شده</p>
        </div>
        <div className="panel xvr-stat-panel">
          <small>مطالبات معوق</small>
          <h2>{formatNumber(due)}</h2>
          <p>تومان · پرداخت‌های تسویه‌نشده</p>
        </div>
      </>}
    </div>
  )
}

function Settings({
  data,
  commitUpdate,
  onExport,
  onImport,
  onReset,
}: {
  data: AppData
  commitUpdate: (key: keyof AppData, value: AppData[keyof AppData]) => Promise<boolean>
  onExport: () => void
  onImport: (file: File) => Promise<void>
  onReset: () => void
}) {
  const [club, setClub] = useState<Club>(data.club)
  const [message, setMessage] = useState('')

  useEffect(() => {
    setClub(data.club)
  }, [data.club])

  const saveClub = async () => {
    const name = cleanText(club.name)
    if (!name) {
      setMessage('نام باشگاه نمی‌تواند خالی باشد.')
      return
    }
    const saved = await commitUpdate('club', { ...club, name })
    setMessage(saved ? 'اطلاعات باشگاه ذخیره شد.' : 'ذخیره در سرور انجام نشد؛ دوباره تلاش کنید.')
  }

  return (
    <div className="settings-card xvr-settings-card">
      <h3>اطلاعات باشگاه</h3>
      <div className="form-grid">
        <Field label="نام باشگاه" required value={club.name ?? ''} onChange={event => setClub(current => ({ ...current, name: event.target.value }))} />
        <Field label="فصل ورزشی" value={club.season ?? ''} onChange={event => setClub(current => ({ ...current, season: event.target.value }))} />
        <Field label="سالن اصلی" value={club.venue ?? ''} onChange={event => setClub(current => ({ ...current, venue: event.target.value }))} />
        <Field label="تلفن تماس" value={club.phone ?? ''} onChange={event => setClub(current => ({ ...current, phone: event.target.value }))} />
        <TextField label="درباره باشگاه" value={club.description ?? ''} onChange={event => setClub(current => ({ ...current, description: event.target.value }))} />
      </div>
      <div className="form-actions">
        <button type="button" className="btn primary" onClick={saveClub}>ذخیره اطلاعات باشگاه</button>
      </div>
      {message && <p className="xvr-settings-message" role="status">{message}</p>}

      <hr className="settings-divider" />
      <h3>مدیریت داده‌ها</h3>
      <div className="data-actions xvr-data-actions">
        <button type="button" className="btn" onClick={onExport}>خروجی پشتیبان JSON</button>
        <label className="btn file-button">
          بازیابی فایل JSON
          <input
            type="file"
            accept="application/json,.json"
            onChange={event => {
              const file = event.currentTarget.files?.[0]
              if (file) void onImport(file)
              event.currentTarget.value = ''
            }}
          />
        </label>
        <button type="button" className="btn danger-outline" onClick={onReset}>بازنشانی داده‌ها</button>
      </div>
      <p className="local-warning xvr-storage-note">
        پشتیبان‌گیری و بازیابی از همین پنل انجام می‌شود. محل ذخیره و همگام‌سازی داده‌ها را لایهٔ اصلی برنامه تعیین می‌کند؛ این صفحه به‌تنهایی همگام‌سازی بین دستگاه‌ها ایجاد نمی‌کند.
      </p>
    </div>
  )
}

export default memo(ModulePage)
