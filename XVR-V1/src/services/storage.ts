
import type { AppData, User } from '../types'
import { seedData } from './seed'

/* =====================================
   XVR STORAGE ENGINE
===================================== */

const DATA_KEY = 'xvr.data.v2'
const USER_KEY = 'xvr.session.v2'
const TOKEN_KEY = 'xvr.token.v1'

const API_BASE = '/api'

const DATA_VERSION = 2

type RemoteDataResponse = {
  data: AppData
  revision?: number
  updatedAt?: string
}

export type SyncResult = {
  success: boolean
  data?: AppData
  revision?: number
  message: string
}

/* =====================================
   SAFE STORAGE HELPERS
===================================== */

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeLocal(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    console.warn(`XVR: Could not save ${key}`)
    return false
  }
}

function removeLocal(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    console.warn(`XVR: Could not remove ${key}`)
  }
}

function cloneSeed(): AppData {
  return structuredClone(seedData)
}

/* =====================================
   DATA VALIDATION
===================================== */

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isValidAppData(value: unknown): value is AppData {
  if (!isRecord(value)) return false

  const arrayKeys = [
    'players',
    'trainings',
    'matches',
    'payments',
    'announcements',
    'videos',
    'equipment',
    'tactics',
    'activities'
  ]

  if (!arrayKeys.every(key => Array.isArray(value[key]))) {
    return false
  }

  const club = value.club

  if (!isRecord(club)) return false

  return (
    typeof club.name === 'string' &&
    typeof club.season === 'string' &&
    typeof club.venue === 'string' &&
    typeof club.phone === 'string' &&
    typeof club.description === 'string'
  )
}

function normalizeData(value: unknown): AppData {
  const base = cloneSeed()

  if (!isRecord(value)) return base

  const result = {
    ...base,
    ...value
  }

  if (!isValidAppData(result)) {
    return base
  }

  return structuredClone(result)
}

/* =====================================
   LOCAL DATA MANAGEMENT
===================================== */

export function loadData(): AppData {
  try {
    const raw = readLocal(DATA_KEY)

    if (raw) {
      const parsed: unknown = JSON.parse(raw)

      if (isRecord(parsed)) {
        return normalizeData(parsed)
      }
    }
  } catch {
    console.warn('XVR: Local data could not be loaded.')
  }

  // نسخه قدیمی را به شکل خودکار به داده‌های ساختگی تبدیل نمی‌کنیم.
  removeLocal('xvr.data.v1')

  return cloneSeed()
}

export function saveData(data: AppData): boolean {
  if (!isValidAppData(data)) {
    console.error('XVR: Invalid data. Save cancelled.')
    return false
  }

  return writeLocal(DATA_KEY, JSON.stringify(data))
}

export function clearLocalData(): void {
  removeLocal(DATA_KEY)
}

/* =====================================
   SESSION MANAGEMENT
===================================== */

function isValidUser(value: unknown): value is User {
  if (!isRecord(value)) return false

  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    ['admin', 'coach', 'captain', 'player'].includes(value.role)
  )
}

export function getSession(): User | null {
  try {
    const raw = readLocal(USER_KEY)

    if (!raw) return null

    const parsed: unknown = JSON.parse(raw)

    if (!isValidUser(parsed)) {
      removeLocal(USER_KEY)
      return null
    }

    return parsed
  } catch {
    removeLocal(USER_KEY)
    return null
  }
}

export function setSession(user: User | null): void {
  if (!user) {
    removeLocal(USER_KEY)
    return
  }

  if (!isValidUser(user)) {
    console.warn('XVR: Invalid session user.')
    return
  }

  writeLocal(USER_KEY, JSON.stringify(user))
}

/* =====================================
   TOKEN MANAGEMENT
===================================== */

export function getToken(): string {
  return readLocal(TOKEN_KEY) || ''
}

export function setToken(token: string | null): void {
  if (token && token.trim()) {
    writeLocal(TOKEN_KEY, token)
  } else {
    removeLocal(TOKEN_KEY)
  }
}

/* =====================================
   SERVER REQUEST ENGINE
===================================== */

async function serverRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken()

  const headers = new Headers(options.headers)

  headers.set('Accept', 'application/json')

  if (options.body) {
    headers.set('Content-Type', 'application/json')
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
    cache: 'no-store'
  })

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error('نشست شما معتبر نیست. دوباره وارد شوید.')
    }

    if (response.status === 403) {
      throw new Error('اجازه دسترسی به این اطلاعات را ندارید.')
    }

    throw new Error(`خطای سرور: ${response.status}`)
  }

  return response.json() as Promise<T>
}

/* =====================================
   REMOTE DATA: DOWNLOAD
===================================== */

export async function fetchRemoteData(): Promise<SyncResult> {
  try {
    const response = await serverRequest<
      RemoteDataResponse | AppData
    >('/data', {
      method: 'GET'
    })

    const remoteData = isRecord(response) && 'data' in response
      ? response.data
      : response

    if (!isValidAppData(remoteData)) {
      throw new Error('اطلاعات دریافتی از سرور معتبر نیست.')
    }

    const data = structuredClone(remoteData)

    saveData(data)

    const revision =
      isRecord(response) && typeof response.revision === 'number'
        ? response.revision
        : undefined

    return {
      success: true,
      data,
      revision,
      message: 'اطلاعات از سرور دریافت شد.'
    }
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error
        ? error.message
        : 'دریافت اطلاعات از سرور ناموفق بود.'
    }
  }
}

/* =====================================
   REMOTE DATA: UPLOAD
===================================== */

export async function pushRemoteData(
  data: AppData
): Promise<SyncResult> {
  if (!isValidAppData(data)) {
    return {
      success: false,
      message: 'اطلاعات برای ارسال معتبر نیست.'
    }
  }

  try {
    const response = await serverRequest<
      RemoteDataResponse | { success: boolean; revision?: number }
    >('/data', {
      method: 'PUT',
      body: JSON.stringify({
        version: DATA_VERSION,
        data
      })
    })

    const revision =
      isRecord(response) && typeof response.revision === 'number'
        ? response.revision
        : undefined

    return {
      success: true,
      data,
      revision,
      message: 'اطلاعات با موفقیت به سرور ارسال شد.'
    }
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error
        ? error.message
        : 'ارسال اطلاعات به سرور ناموفق بود.'
    }
  }
}

/* =====================================
   BACKUP EXPORT
===================================== */

export function exportData(data: AppData): void {
  if (!isValidAppData(data)) {
    throw new Error('اطلاعات قابل پشتیبان‌گیری نیست.')
  }

  const backup = {
    application: 'XVR',
    version: DATA_VERSION,
    exportedAt: new Date().toISOString(),
    data
  }

  const blob = new Blob(
    [JSON.stringify(backup, null, 2)],
    { type: 'application/json' }
  )

  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')

  anchor.href = url
  anchor.download = `xvr-backup-${new Date()
    .toISOString()
    .slice(0, 10)}.json`

  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()

  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/* =====================================
   BACKUP IMPORT
===================================== */

export async function importData(file: File): Promise<AppData> {
  if (!file || !file.name.toLowerCase().endsWith('.json')) {
    throw new Error('لطفاً یک فایل پشتیبان JSON انتخاب کنید.')
  }

  if (file.size > 10 * 1024 * 1024) {
    throw new Error('حجم فایل پشتیبان بیشتر از ۱۰ مگابایت است.')
  }

  let parsed: unknown

  try {
    parsed = JSON.parse(await file.text())
  } catch {
    throw new Error('محتوای فایل JSON معتبر نیست.')
  }

  if (!isRecord(parsed)) {
    throw new Error('ساختار فایل پشتیبان معتبر نیست.')
  }

  const data = 'data' in parsed ? parsed.data : parsed

  if (!isValidAppData(data)) {
    throw new Error('ساختار اطلاعات داخل پشتیبان معتبر نیست.')
  }

  return structuredClone(data)
}
