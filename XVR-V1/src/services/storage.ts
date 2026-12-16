
import type { AppData, User } from '../types'
import { seedData } from './seed'

/* =====================================
   XVR STORAGE ENGINE V2.1
===================================== */

const DATA_KEY = 'xvr.data.v2'
const USER_KEY = 'xvr.session.v2'
const TOKEN_KEY = 'xvr.token.v1'
const REVISION_KEY = 'xvr.data-revision.v1'

const API_BASE = '/api'
const DATA_VERSION = 2

type RemoteDataResponse = {
  data: AppData | null
  revision: number
  created?: boolean
}

export type SyncResult = {
  success: boolean
  data?: AppData
  revision?: number
  conflict?: boolean
  message: string
}

type ServerError = {
  error?: string
  conflict?: boolean
  revision?: number
  data?: AppData
}

class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public details?: ServerError
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/* =====================================
   SAFE LOCAL STORAGE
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
}

/* =====================================
   DATA VALIDATION
===================================== */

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
    ...value,
    club: {
      ...base.club,
      ...(isRecord(value.club) ? value.club : {})
    }
  }

  if (!isValidAppData(result)) return base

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
  removeLocal(REVISION_KEY)
}

/* =====================================
   SESSION MANAGEMENT
===================================== */

function isValidUser(value: unknown): value is User {
  if (!isRecord(value)) return false

  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    ['admin', 'coach', 'captain', 'player'].includes(
      String(value.role)
    )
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
  if (token?.trim()) {
    writeLocal(TOKEN_KEY, token.trim())
  } else {
    removeLocal(TOKEN_KEY)
  }
}

export function getRemoteRevision(): number | undefined {
  const value = readLocal(REVISION_KEY)

  if (!value) return undefined

  const revision = Number(value)

  return Number.isInteger(revision) && revision >= 0
    ? revision
    : undefined
}

function setRemoteRevision(revision: number): void {
  if (Number.isInteger(revision) && revision >= 0) {
    writeLocal(REVISION_KEY, String(revision))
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

  let response: Response

  try {
    response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
      cache: 'no-store'
    })
  } catch {
    throw new Error('ارتباط با سرور برقرار نشد. اتصال اینترنت را بررسی کنید.')
  }

  let result: unknown

  try {
    result = await response.json()
  } catch {
    result = null
  }

  if (!response.ok) {
    const details = isRecord(result)
      ? result as ServerError
      : undefined

    const message =
      typeof details?.error === 'string'
        ? details.error
        : `خطای سرور: ${response.status}`

    throw new ApiError(message, response.status, details)
  }

  return result as T
}

/* =====================================
   SERVER SESSION VALIDATION
===================================== */

export async function validateRemoteSession(): Promise<boolean> {
  if (!getToken()) return false

  try {
    const response = await serverRequest<{ user: User }>('/session')

    if (!isValidUser(response.user)) {
      return false
    }

    const currentUser = getSession()

    if (currentUser && currentUser.id !== response.user.id) {
      setSession(null)
      setToken(null)
      return false
    }

    setSession(response.user)
    return true
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      setSession(null)
      setToken(null)
    }

    return false
  }
}

export async function logoutRemote(): Promise<void> {
  try {
    if (getToken()) {
      await serverRequest<{ success: boolean }>('/logout', {
        method: 'POST'
      })
    }
  } catch {
    console.warn('XVR: Remote logout could not be completed.')
  } finally {
    setSession(null)
    setToken(null)
  }
}

/* =====================================
   DOWNLOAD REMOTE DATA
===================================== */

export async function fetchRemoteData(): Promise<SyncResult> {
  try {
    const response = await serverRequest<RemoteDataResponse>(
      '/data',
      { method: 'GET' }
    )

    if (
      !response ||
      !Number.isInteger(response.revision) ||
      response.revision < 0
    ) {
      throw new Error('پاسخ سرور معتبر نیست.')
    }

    setRemoteRevision(response.revision)

    if (response.data === null) {
      return {
        success: true,
        revision: response.revision,
        message: 'اطلاعات سرور هنوز مقداردهی اولیه نشده است.'
      }
    }

    if (!isValidAppData(response.data)) {
      throw new Error('ساختار اطلاعات دریافتی معتبر نیست.')
    }

    const data = structuredClone(response.data)
    saveData(data)

    return {
      success: true,
      data,
      revision: response.revision,
      message: 'اطلاعات از سرور دریافت شد.'
    }
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error
        ? error.message
        : 'دریافت اطلاعات ناموفق بود.'
    }
  }
}

/* =====================================
   INITIALIZE REMOTE DATA
===================================== */

export async function bootstrapRemoteData(
  data: AppData
): Promise<SyncResult> {
  if (!isValidAppData(data)) {
    return {
      success: false,
      message: 'اطلاعات اولیه معتبر نیست.'
    }
  }

  try {
    const response = await serverRequest<RemoteDataResponse>(
      '/data',
      {
        method: 'POST',
        body: JSON.stringify({ data })
      }
    )

    if (
      !response ||
      !Number.isInteger(response.revision) ||
      !isValidAppData(response.data)
    ) {
      throw new Error('پاسخ مقداردهی اولیه معتبر نیست.')
    }

    setRemoteRevision(response.revision)
    saveData(response.data)

    return {
      success: true,
      data: response.data,
      revision: response.revision,
      message: response.created
        ? 'اطلاعات اولیه باشگاه در سرور ثبت شد.'
        : 'اطلاعات موجود سرور دریافت شد.'
    }
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error
        ? error.message
        : 'مقداردهی اولیه سرور ناموفق بود.'
    }
  }
}

/* =====================================
   UPLOAD REMOTE DATA
===================================== */

export async function pushRemoteData(
  data: AppData,
  revision = getRemoteRevision()
): Promise<SyncResult> {
  if (!isValidAppData(data)) {
    return {
      success: false,
      message: 'اطلاعات برای ارسال معتبر نیست.'
    }
  }

  if (revision === undefined) {
    return {
      success: false,
      message: 'ابتدا باید اطلاعات سرور دریافت و همگام‌سازی شوند.'
    }
  }

  try {
    const response = await serverRequest<{
      data?: AppData
      revision?: number
      success?: boolean
    }>('/data', {
      method: 'PUT',
      body: JSON.stringify({
        version: DATA_VERSION,
        data,
        revision
      })
    })

    if (
      !Number.isInteger(response.revision) ||
      response.revision === undefined
    ) {
      throw new Error('شماره نسخه دریافتی از سرور معتبر نیست.')
    }

    setRemoteRevision(response.revision)

    const savedData = isValidAppData(response.data)
      ? response.data
      : data

    saveData(savedData)

    return {
      success: true,
      data: savedData,
      revision: response.revision,
      message: 'اطلاعات با موفقیت همگام‌سازی شد.'
    }
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      const remoteRevision = error.details?.revision

      if (typeof remoteRevision === 'number') {
        setRemoteRevision(remoteRevision)
      }

      return {
        success: false,
        conflict: true,
        revision: remoteRevision,
        data: error.details?.data,
        message: error.message
      }
    }

    return {
      success: false,
      message: error instanceof Error
        ? error.message
        : 'ارسال اطلاعات ناموفق بود.'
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
