import type { AppData, User } from '../types'
import { seedData } from './seed'

/* ============================================================================
   XVR CENTRAL STORAGE ENGINE — RESILIENT SYNC EDITION
   - Local-first reads with validated remote snapshots
   - Revision-safe REST synchronization
   - Conflict protection (never advances a local revision on a 409)
   - Cross-tab notifications through BroadcastChannel + storage events
   - Optional polling for updates made by other signed-in users
   - Defensive storage, request, backup and session handling

   IMPORTANT:
   This module preserves the existing API contract:
   GET/POST/PUT /api/data, GET /api/session, POST /api/logout.
   Live synchronization requires startRemoteSync() to be started by the app
   after its initial remote bootstrap/fetch has completed.
============================================================================ */

const DATA_KEY = 'xvr.data.v2'
const USER_KEY = 'xvr.session.v2'
const TOKEN_KEY = 'xvr.token.v1'
const REVISION_KEY = 'xvr.data-revision.v1'

const LEGACY_DATA_KEY = 'xvr.data.v1'
const SYNC_TIME_KEY = 'xvr.last-sync.v1'
const REMOTE_CACHE_KEY = 'xvr.remote-cache.v1'

const API_BASE = '/api'
const DATA_VERSION = 2

const REQUEST_TIMEOUT = 15_000
const MAX_GET_RETRIES = 2
const RETRY_BASE_DELAY = 350
const MAX_RETRY_DELAY = 4_000
const MAX_BACKUP_SIZE = 10 * 1024 * 1024
const DEFAULT_SYNC_INTERVAL = 10_000
const MIN_SYNC_INTERVAL = 5_000
const MAX_SYNC_INTERVAL = 120_000
const STORAGE_EVENT = 'xvr:storage-updated'
const STORAGE_CHANNEL = 'xvr:storage-channel:v1'

type RemoteDataResponse = {
  data: AppData | null
  revision: number
  created?: boolean
}

type RemoteCache = {
  revision: number
  receivedAt: string
  data: AppData
}

export type SyncResult = {
  success: boolean
  data?: AppData
  revision?: number
  conflict?: boolean
  localSaved?: boolean
  message: string
}

type ServerError = {
  error?: string
  conflict?: boolean
  revision?: number
  data?: AppData
}

export type StorageHealth = {
  available: boolean
  dataAvailable: boolean
  tokenAvailable: boolean
  remoteCacheAvailable?: boolean
  pendingLocalChanges?: boolean
  online?: boolean
  revision?: number
  lastSync?: string
}

export type StorageUpdateEvent = {
  type: 'data' | 'session' | 'revision' | 'sync' | 'conflict' | 'remote-update'
  timestamp: number
  revision?: number
  source?: 'local' | 'remote' | 'cross-tab'
}

export type FetchRemoteOptions = {
  /** Set true only when intentionally replacing unsent local edits. */
  force?: boolean
  signal?: AbortSignal
}

export type RemoteSyncOptions = {
  /** Polling interval. Values are clamped to 5–120 seconds. */
  intervalMs?: number
  /** Run one check immediately. Defaults to true. */
  immediate?: boolean
  onUpdate?: (result: SyncResult) => void
  onConflict?: (result: SyncResult) => void
  onError?: (error: Error) => void
}

class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public details?: ServerError,
    public retryAfterMs?: number
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/* ============================================================================
   GENERAL UTILITIES
============================================================================ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function safeJsonParse(value: string): unknown {
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

function serialize(value: unknown): string | null {
  try {
    return JSON.stringify(value)
  } catch {
    return null
  }
}

function clone<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value)
  }

  const encoded = JSON.stringify(value)
  if (encoded === undefined) {
    throw new Error('XVR: مقدار قابل کپی‌سازی نیست.')
  }
  return JSON.parse(encoded) as T
}

function isSafeRevision(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0
}

function makeAbortError(message = 'درخواست لغو شد.'): Error {
  const error = new Error(message)
  error.name = 'AbortError'
  return error
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(makeAbortError())
      return
    }

    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      signal?.removeEventListener('abort', abort)
      resolve()
    }
    const timer = setTimeout(finish, Math.max(0, ms))
    const abort = () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      reject(makeAbortError())
    }

    signal?.addEventListener('abort', abort, { once: true })
  })
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined

  const seconds = Number(value)
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, MAX_RETRY_DELAY)
  }

  const date = Date.parse(value)
  if (Number.isNaN(date)) return undefined
  return Math.min(Math.max(0, date - Date.now()), MAX_RETRY_DELAY)
}

function getApiUrl(endpoint: string): string {
  const normalized = endpoint.startsWith('/') ? endpoint : `/${endpoint}`
  return `${API_BASE}${normalized}`
}

/* ============================================================================
   SAFE LOCAL STORAGE
============================================================================ */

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
  } catch (error) {
    console.warn(`XVR: ذخیره ${key} انجام نشد.`, error)
    return false
  }
}

function removeLocal(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    // Storage may be disabled by the browser; cleanup is best-effort.
  }
}

function storageIsAvailable(): boolean {
  try {
    const testKey = 'xvr.storage-test'
    localStorage.setItem(testKey, '1')
    localStorage.removeItem(testKey)
    return true
  } catch {
    return false
  }
}

/* ============================================================================
   CROSS-TAB + SAME-TAB EVENTS
============================================================================ */

let storageChannel: BroadcastChannel | null = null

function getStorageChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null
  }

  if (storageChannel) return storageChannel

  try {
    storageChannel = new BroadcastChannel(STORAGE_CHANNEL)
    return storageChannel
  } catch {
    return null
  }
}

function notifyStorage(
  type: StorageUpdateEvent['type'],
  revision?: number,
  source: StorageUpdateEvent['source'] = 'local'
): void {
  if (typeof window === 'undefined') return

  const detail: StorageUpdateEvent = {
    type,
    timestamp: Date.now(),
    ...(isSafeRevision(revision) ? { revision } : {}),
    source
  }

  try {
    window.dispatchEvent(new CustomEvent<StorageUpdateEvent>(STORAGE_EVENT, { detail }))
  } catch {
    // Notification is supplementary; persisted data remains authoritative.
  }

  try {
    getStorageChannel()?.postMessage(detail)
  } catch {
    // BroadcastChannel may be unavailable in restricted browser contexts.
  }
}

export function subscribeToStorage(
  callback: (event: StorageUpdateEvent) => void
): () => void {
  if (typeof window === 'undefined') return () => undefined

  const customHandler = (event: Event) => {
    const customEvent = event as CustomEvent<StorageUpdateEvent>
    if (customEvent.detail) callback(customEvent.detail)
  }

  const channel = getStorageChannel()
  const channelHandler = (event: MessageEvent<StorageUpdateEvent>) => {
    const detail = event.data
    if (!isRecord(detail) || typeof detail.type !== 'string') return

    callback({
      type: detail.type as StorageUpdateEvent['type'],
      timestamp: typeof detail.timestamp === 'number' ? detail.timestamp : Date.now(),
      ...(isSafeRevision(detail.revision) ? { revision: detail.revision } : {}),
      source: 'cross-tab'
    })
  }

  const storageHandler = (event: StorageEvent) => {
    const relevantKeys = [
      DATA_KEY,
      USER_KEY,
      TOKEN_KEY,
      REVISION_KEY,
      SYNC_TIME_KEY,
      REMOTE_CACHE_KEY
    ]

    if (event.key !== null && !relevantKeys.includes(event.key)) return

    const type: StorageUpdateEvent['type'] =
      event.key === USER_KEY || event.key === TOKEN_KEY
        ? 'session'
        : event.key === REVISION_KEY
          ? 'revision'
          : event.key === SYNC_TIME_KEY
            ? 'sync'
            : 'data'

    callback({ type, timestamp: Date.now(), source: 'cross-tab' })
  }

  window.addEventListener(STORAGE_EVENT, customHandler)
  window.addEventListener('storage', storageHandler)
  channel?.addEventListener('message', channelHandler)

  return () => {
    window.removeEventListener(STORAGE_EVENT, customHandler)
    window.removeEventListener('storage', storageHandler)
    channel?.removeEventListener('message', channelHandler)
  }
}

/* ============================================================================
   DATA VALIDATION
============================================================================ */

const REQUIRED_ARRAY_KEYS = [
  'players',
  'trainings',
  'matches',
  'payments',
  'announcements',
  'videos',
  'equipment',
  'tactics',
  'activities'
] as const

const OPTIONAL_ARRAY_KEYS = [
  'challenges',
  'notifications',
  'achievements',
  'auditEvents'
] as const

function isValidAppData(value: unknown): value is AppData {
  if (!isRecord(value)) return false

  if (!REQUIRED_ARRAY_KEYS.every(key => Array.isArray(value[key]))) {
    return false
  }

  for (const key of OPTIONAL_ARRAY_KEYS) {
    if (key in value && !Array.isArray(value[key])) return false
  }

  const club = value.club
  if (!isRecord(club)) return false

  const requiredClubFields = ['name', 'season', 'venue', 'phone', 'description']
  return requiredClubFields.every(key => typeof club[key] === 'string')
}

function validateRemoteData(value: unknown): AppData | null {
  if (!isValidAppData(value)) return null

  try {
    return clone(value)
  } catch {
    return null
  }
}

/* ============================================================================
   REMOTE SNAPSHOT CACHE + LOCAL DATA
============================================================================ */

function readRemoteCache(): RemoteCache | null {
  const raw = readLocal(REMOTE_CACHE_KEY)
  if (!raw) return null

  const parsed = safeJsonParse(raw)
  if (!isRecord(parsed) || !isSafeRevision(parsed.revision)) return null

  const data = validateRemoteData(parsed.data)
  if (!data) return null

  return {
    revision: parsed.revision,
    receivedAt: typeof parsed.receivedAt === 'string'
      ? parsed.receivedAt
      : '',
    data
  }
}

export function getRemoteSnapshot(): { revision: number; data: AppData } | null {
  const cache = readRemoteCache()
  if (!cache) return null

  return {
    revision: cache.revision,
    data: clone(cache.data)
  }
}

function hasPendingLocalChanges(): boolean {
  const localRaw = readLocal(DATA_KEY)
  const cache = readRemoteCache()

  if (!localRaw || !cache) return false

  const localData = safeJsonParse(localRaw)
  if (!isValidAppData(localData)) return true

  const localText = serialize(localData)
  const remoteText = serialize(cache.data)

  return localText === null || remoteText === null || localText !== remoteText
}

export function hasUnsyncedLocalChanges(): boolean {
  return hasPendingLocalChanges()
}

function storeRemoteSnapshot(data: AppData, revision: number): boolean {
  if (!isValidAppData(data) || !isSafeRevision(revision)) return false

  let snapshot: AppData
  try {
    snapshot = clone(data)
  } catch {
    return false
  }

  const receivedAt = new Date().toISOString()
  const cacheSaved = writeLocal(
    REMOTE_CACHE_KEY,
    JSON.stringify({ revision, receivedAt, data: snapshot } satisfies RemoteCache)
  )
  const dataSaved = writeLocal(DATA_KEY, JSON.stringify(snapshot))

  if (dataSaved) notifyStorage('data', revision, 'remote')

  // The revision is tied to the exact snapshot persisted locally. Never move
  // the revision forward if either half of this snapshot could not be saved.
  if (cacheSaved && dataSaved) {
    writeLocal(REVISION_KEY, String(revision))
    notifyStorage('revision', revision, 'remote')
    markSyncCompleted(revision)
    return true
  }

  return false
}

/* ============================================================================
   LOCAL DATA MANAGEMENT
============================================================================ */

export function loadData(): AppData {
  const raw = readLocal(DATA_KEY)

  if (raw) {
    const parsed = safeJsonParse(raw)
    if (isValidAppData(parsed)) {
      try {
        return clone(parsed)
      } catch {
        // Continue to the last verified snapshot below.
      }
    }
  }

  // Recover a valid last-known server snapshot before falling back to seed data.
  const remoteCache = readRemoteCache()
  if (remoteCache) {
    const recovered = clone(remoteCache.data)
    writeLocal(DATA_KEY, JSON.stringify(recovered))
    return recovered
  }

  // Controlled migration from the old local key.
  const legacy = readLocal(LEGACY_DATA_KEY)
  if (legacy) {
    const parsedLegacy = safeJsonParse(legacy)

    if (isValidAppData(parsedLegacy)) {
      try {
        const migrated = clone(parsedLegacy)
        writeLocal(DATA_KEY, JSON.stringify(migrated))
        removeLocal(LEGACY_DATA_KEY)
        return migrated
      } catch {
        // Seed fallback is used only when no valid local snapshot remains.
      }
    }
  }

  return clone(seedData)
}

export function saveData(data: AppData): boolean {
  if (!isValidAppData(data)) {
    console.error('XVR: داده نامعتبر است؛ ذخیره انجام نشد.')
    return false
  }

  const encoded = serialize(data)
  if (encoded === null) {
    console.error('XVR: تبدیل اطلاعات به JSON ناموفق بود.')
    return false
  }

  const saved = writeLocal(DATA_KEY, encoded)
  if (saved) notifyStorage('data')
  return saved
}

export function clearLocalData(): void {
  removeLocal(DATA_KEY)
  removeLocal(REVISION_KEY)
  removeLocal(SYNC_TIME_KEY)
  removeLocal(REMOTE_CACHE_KEY)
  removeLocal(LEGACY_DATA_KEY)
  notifyStorage('data')
}

/* ============================================================================
   SESSION MANAGEMENT
============================================================================ */

function isValidUser(value: unknown): value is User {
  if (!isRecord(value)) return false

  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    ['admin', 'coach', 'captain', 'player'].includes(String(value.role))
  )
}

function sanitizeSessionUser(user: User): User {
  const safe = { ...(user as unknown as Record<string, unknown>) }

  // Authentication secrets must not be persisted as part of the user profile.
  delete safe.pin
  delete safe.password
  delete safe.passwordHash
  delete safe.secret

  return safe as unknown as User
}

export function getSession(): User | null {
  const raw = readLocal(USER_KEY)
  if (!raw) return null

  const parsed = safeJsonParse(raw)
  if (!isValidUser(parsed)) {
    removeLocal(USER_KEY)
    return null
  }

  const safeUser = sanitizeSessionUser(parsed)
  const safeEncoded = serialize(safeUser)
  if (safeEncoded && safeEncoded !== raw) writeLocal(USER_KEY, safeEncoded)

  return safeUser
}

export function setSession(user: User | null): void {
  if (!user) {
    removeLocal(USER_KEY)
    notifyStorage('session')
    return
  }

  if (!isValidUser(user)) {
    console.warn('XVR: کاربر جلسه معتبر نیست.')
    return
  }

  const safeUser = sanitizeSessionUser(user)
  const encoded = serialize(safeUser)

  if (encoded && writeLocal(USER_KEY, encoded)) {
    notifyStorage('session')
  }
}

/* ============================================================================
   TOKEN MANAGEMENT
============================================================================ */

export function getToken(): string {
  return readLocal(TOKEN_KEY) || ''
}

export function setToken(token: string | null): void {
  const normalized = token?.trim()

  if (normalized) {
    if (writeLocal(TOKEN_KEY, normalized)) notifyStorage('session')
  } else {
    removeLocal(TOKEN_KEY)
    notifyStorage('session')
  }
}

export function getRemoteRevision(): number | undefined {
  const value = readLocal(REVISION_KEY)
  if (!value) return undefined

  const revision = Number(value)
  return isSafeRevision(revision) ? revision : undefined
}

export function getLastSyncTime(): string | null {
  return readLocal(SYNC_TIME_KEY)
}

function markSyncCompleted(revision?: number): void {
  const timestamp = new Date().toISOString()
  writeLocal(SYNC_TIME_KEY, timestamp)
  notifyStorage('sync', revision, 'remote')
}

/* ============================================================================
   STORAGE HEALTH
============================================================================ */

export function getStorageHealth(): StorageHealth {
  const data = readLocal(DATA_KEY)
  const token = getToken()
  const remoteCache = readRemoteCache()

  return {
    available: storageIsAvailable(),
    dataAvailable: Boolean(data),
    tokenAvailable: Boolean(token),
    remoteCacheAvailable: Boolean(remoteCache),
    pendingLocalChanges: hasPendingLocalChanges(),
    online: typeof navigator === 'undefined' ? undefined : navigator.onLine,
    revision: getRemoteRevision(),
    lastSync: getLastSyncTime() || undefined
  }
}

/* ============================================================================
   SERVER REQUEST ENGINE
============================================================================ */

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 425 || status === 429 || status >= 500
}

async function serverRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken()
  const method = (options.method || 'GET').toUpperCase()
  const headers = new Headers(options.headers)

  headers.set('Accept', 'application/json')
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const retryableMethod = method === 'GET'
  const maxAttempts = retryableMethod ? MAX_GET_RETRIES + 1 : 1
  const externalSignal = options.signal
  let lastError: Error = new Error('ارتباط با سرور برقرار نشد.')

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (externalSignal?.aborted) throw makeAbortError()

    const controller = new AbortController()
    let timedOut = false
    const abortExternal = () => controller.abort()

    externalSignal?.addEventListener('abort', abortExternal, { once: true })
    const timeout = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, REQUEST_TIMEOUT)

    try {
      const response = await fetch(getApiUrl(endpoint), {
        ...options,
        method,
        headers,
        signal: controller.signal,
        cache: 'no-store',
        credentials: 'same-origin'
      })

      const responseText = response.status === 204
        ? ''
        : await response.text()
      const parsed = responseText ? safeJsonParse(responseText) : null
      const result: unknown = parsed === null && responseText
        ? responseText
        : parsed

      if (!response.ok) {
        const details = isRecord(result) ? result as ServerError : undefined
        const message = typeof details?.error === 'string'
          ? details.error
          : `خطای سرور: ${response.status}`

        throw new ApiError(
          message,
          response.status,
          details,
          parseRetryAfter(response.headers.get('Retry-After'))
        )
      }

      return result as T
    } catch (error) {
      if (externalSignal?.aborted) throw makeAbortError()

      if (error instanceof ApiError) {
        lastError = error
        if (!retryableMethod || !isRetryableStatus(error.status) || attempt >= maxAttempts - 1) {
          throw error
        }
      } else {
        lastError = timedOut
          ? new Error('زمان پاسخ‌گویی سرور به پایان رسید.')
          : error instanceof Error
            ? error
            : new Error('خطای ناشناخته در ارتباط با سرور.')

        if (attempt >= maxAttempts - 1) throw lastError
      }
    } finally {
      clearTimeout(timeout)
      externalSignal?.removeEventListener('abort', abortExternal)
    }

    const exponentialDelay = Math.min(
      RETRY_BASE_DELAY * (2 ** attempt),
      MAX_RETRY_DELAY
    )
    const retryAfter = lastError instanceof ApiError
      ? lastError.retryAfterMs
      : undefined
    const jitter = Math.floor(Math.random() * 120)

    await wait(retryAfter ?? exponentialDelay + jitter, externalSignal ?? undefined)
  }

  throw lastError
}

/* ============================================================================
   SERVER SESSION VALIDATION
============================================================================ */

export async function validateRemoteSession(): Promise<boolean> {
  if (!getToken()) return false

  try {
    const response = await serverRequest<{ user: User }>('/session')

    if (!isValidUser(response?.user)) return false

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
      await serverRequest<{ success: boolean }>('/logout', { method: 'POST' })
    }
  } catch {
    console.warn('XVR: خروج از سرور انجام نشد؛ نشست محلی پاک می‌شود.')
  } finally {
    setSession(null)
    setToken(null)
  }
}

/* ============================================================================
   DOWNLOAD REMOTE DATA
============================================================================ */

export async function fetchRemoteData(
  options: FetchRemoteOptions = {}
): Promise<SyncResult> {
  try {
    const response = await serverRequest<RemoteDataResponse>('/data', {
      method: 'GET',
      signal: options.signal
    })

    if (!response || !isSafeRevision(response.revision)) {
      throw new Error('پاسخ سرور معتبر نیست.')
    }

    if (response.data === null) {
      return {
        success: true,
        revision: response.revision,
        message: 'اطلاعات سرور هنوز مقداردهی اولیه نشده است.'
      }
    }

    const data = validateRemoteData(response.data)
    if (!data) throw new Error('ساختار اطلاعات دریافتی معتبر نیست.')

    const cache = readRemoteCache()
    const localPending = hasPendingLocalChanges()

    if (!options.force && localPending && cache && response.revision !== cache.revision) {
      notifyStorage('conflict', response.revision, 'remote')
      return {
        success: false,
        conflict: true,
        data,
        revision: response.revision,
        message: 'اطلاعات سرور تغییر کرده است؛ تغییرات محلی حفظ شدند و نیاز به بررسی تعارض دارند.'
      }
    }

    if (!options.force && localPending && cache && response.revision === cache.revision) {
      return {
        success: true,
        data: loadData(),
        revision: cache.revision,
        message: 'تغییرات محلی حفظ شدند؛ هنوز برای سرور ارسال نشده‌اند.'
      }
    }

    const localSaved = storeRemoteSnapshot(data, response.revision)

    return {
      success: true,
      data,
      revision: response.revision,
      localSaved,
      message: localSaved
        ? 'اطلاعات از سرور دریافت و ذخیره شد.'
        : 'اطلاعات دریافت شد، اما ذخیره محلی کامل نبود.'
    }
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'دریافت اطلاعات ناموفق بود.'
    }
  }
}

/* ============================================================================
   INITIALIZE REMOTE DATA
============================================================================ */

export async function bootstrapRemoteData(data: AppData): Promise<SyncResult> {
  if (!isValidAppData(data)) {
    return { success: false, message: 'اطلاعات اولیه معتبر نیست.' }
  }

  try {
    const response = await serverRequest<RemoteDataResponse>('/data', {
      method: 'POST',
      body: JSON.stringify({ version: DATA_VERSION, data })
    })

    if (!response || !isSafeRevision(response.revision)) {
      throw new Error('پاسخ مقداردهی اولیه معتبر نیست.')
    }

    const savedData = validateRemoteData(response.data)
    if (!savedData) throw new Error('اطلاعات ثبت‌شده در سرور معتبر نیست.')

    const localSaved = storeRemoteSnapshot(savedData, response.revision)

    return {
      success: true,
      data: savedData,
      revision: response.revision,
      localSaved,
      message: response.created
        ? 'اطلاعات اولیه باشگاه در سرور ثبت شد.'
        : 'اطلاعات موجود سرور دریافت شد.'
    }
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'مقداردهی اولیه سرور ناموفق بود.'
    }
  }
}

/* ============================================================================
   EXPLICITLY ACCEPT A REMOTE SNAPSHOT
   Useful after the UI has reviewed/merged a conflict.
============================================================================ */

export function acceptRemoteSnapshot(
  data: AppData,
  revision: number
): SyncResult {
  if (!isValidAppData(data) || !isSafeRevision(revision)) {
    return { success: false, message: 'اطلاعات یا شماره نسخه معتبر نیست.' }
  }

  const localSaved = storeRemoteSnapshot(data, revision)
  if (!localSaved) {
    return {
      success: false,
      data: clone(data),
      revision,
      localSaved: false,
      message: 'نسخه سرور دریافت شد، اما ذخیره محلی کامل نبود.'
    }
  }

  return {
    success: true,
    data: clone(data),
    revision,
    localSaved: true,
    message: 'نسخه انتخاب‌شده سرور در حافظه محلی پذیرفته شد.'
  }
}

/* ============================================================================
   UPLOAD REMOTE DATA — OPTIMISTIC REVISION CONTROL
============================================================================ */

export async function pushRemoteData(
  data: AppData,
  revision = getRemoteRevision()
): Promise<SyncResult> {
  if (!isValidAppData(data)) {
    return { success: false, message: 'اطلاعات برای ارسال معتبر نیست.' }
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
      body: JSON.stringify({ version: DATA_VERSION, data, revision })
    })

    if (response?.success === false) {
      throw new Error('سرور ذخیره اطلاعات را تأیید نکرد.')
    }

    if (!isSafeRevision(response?.revision)) {
      throw new Error('شماره نسخه دریافتی از سرور معتبر نیست.')
    }

    const savedData = response.data === undefined
      ? clone(data)
      : validateRemoteData(response.data)

    if (!savedData) throw new Error('اطلاعات تأییدشده سرور معتبر نیست.')

    const localSaved = storeRemoteSnapshot(savedData, response.revision)

    return {
      success: true,
      data: savedData,
      revision: response.revision,
      localSaved,
      message: localSaved
        ? 'اطلاعات با موفقیت در سرور و دستگاه همگام‌سازی شد.'
        : 'سرور اطلاعات را ذخیره کرد، اما ذخیره محلی کامل نبود.'
    }
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      const remoteRevision = error.details?.revision
      const remoteData = error.details?.data
        ? validateRemoteData(error.details.data)
        : null

      // CRITICAL: do not update REVISION_KEY here. The local data is still the
      // older snapshot; advancing its revision could let a stale overwrite pass.
      notifyStorage('conflict', isSafeRevision(remoteRevision) ? remoteRevision : undefined, 'remote')

      return {
        success: false,
        conflict: true,
        revision: isSafeRevision(remoteRevision) ? remoteRevision : undefined,
        data: remoteData || undefined,
        message: error.message || 'اطلاعات در دستگاه دیگری تغییر کرده است.'
      }
    }

    return {
      success: false,
      message: error instanceof Error ? error.message : 'ارسال اطلاعات ناموفق بود.'
    }
  }
}

/* ============================================================================
   OPTIONAL LIVE REMOTE SYNC — REVISION POLLING
   Polls the existing GET /api/data endpoint. It does not require a new server
   endpoint, but it must be started by the app after initial bootstrap/fetch.
============================================================================ */

async function pollRemoteSnapshot(signal: AbortSignal): Promise<SyncResult> {
  const cache = readRemoteCache()
  if (!cache) {
    return {
      success: false,
      message: 'برای شروع همگام‌سازی زنده، ابتدا fetchRemoteData یا bootstrapRemoteData را اجرا کنید.'
    }
  }

  const response = await serverRequest<RemoteDataResponse>('/data', {
    method: 'GET',
    signal
  })

  if (!response || !isSafeRevision(response.revision)) {
    throw new Error('پاسخ همگام‌سازی سرور معتبر نیست.')
  }

  if (response.data === null) {
    return {
      success: true,
      revision: response.revision,
      message: 'سرور هنوز داده‌ای ندارد.'
    }
  }

  const remoteData = validateRemoteData(response.data)
  if (!remoteData) throw new Error('ساختار اطلاعات جدید سرور معتبر نیست.')

  if (response.revision === cache.revision) {
    return {
      success: true,
      revision: cache.revision,
      message: 'اطلاعات به‌روز است.'
    }
  }

  if (hasPendingLocalChanges()) {
    notifyStorage('conflict', response.revision, 'remote')
    return {
      success: false,
      conflict: true,
      data: remoteData,
      revision: response.revision,
      message: 'نسخه جدیدی روی سرور وجود دارد، اما تغییرات محلی ارسال‌نشده‌اند؛ برای جلوگیری از حذف اطلاعات، دریافت خودکار متوقف شد.'
    }
  }

  const localSaved = storeRemoteSnapshot(remoteData, response.revision)
  if (!localSaved) {
    throw new Error('نسخه جدید سرور دریافت شد، اما ذخیره آن در دستگاه کامل نشد.')
  }

  notifyStorage('remote-update', response.revision, 'remote')

  return {
    success: true,
    data: remoteData,
    revision: response.revision,
    localSaved: true,
    message: 'به‌روزرسانی جدید از سرور دریافت شد.'
  }
}

export function startRemoteSync(options: RemoteSyncOptions = {}): () => void {
  if (typeof window === 'undefined') return () => undefined

  const interval = Math.min(
    MAX_SYNC_INTERVAL,
    Math.max(MIN_SYNC_INTERVAL, options.intervalMs ?? DEFAULT_SYNC_INTERVAL)
  )

  let stopped = false
  let busy = false
  let timer: ReturnType<typeof setTimeout> | null = null
  let controller: AbortController | null = null
  let failureCount = 0
  let lastConflictRevision: number | undefined

  const clearTimer = () => {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }

  const schedule = (delay: number) => {
    if (stopped) return
    clearTimer()
    timer = setTimeout(() => {
      void runCheck()
    }, delay)
  }

  const safelyCall = (callback: (() => void) | undefined) => {
    try {
      callback?.()
    } catch (error) {
      console.error('XVR: خطا در callback همگام‌سازی.', error)
    }
  }

  const runCheck = async () => {
    if (stopped || busy) return

    if (!getToken() || !readRemoteCache()) {
      schedule(interval)
      return
    }

    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      schedule(Math.min(interval * 3, 60_000))
      return
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      schedule(Math.min(interval * 2, 60_000))
      return
    }

    busy = true
    controller = new AbortController()

    try {
      const result = await pollRemoteSnapshot(controller.signal)

      if (result.conflict) {
        failureCount = 0
        const conflictRevision = result.revision ?? -1
        if (conflictRevision !== lastConflictRevision) {
          lastConflictRevision = conflictRevision
          safelyCall(() => options.onConflict?.(result))
        }
      } else if (result.success) {
        failureCount = 0
        lastConflictRevision = undefined
        if (result.data) safelyCall(() => options.onUpdate?.(result))
      } else {
        failureCount += 1
        safelyCall(() => options.onError?.(new Error(result.message)))
      }
    } catch (error) {
      if (!stopped && !(error instanceof Error && error.name === 'AbortError')) {
        failureCount += 1
        safelyCall(() => options.onError?.(
          error instanceof Error ? error : new Error('خطای همگام‌سازی ناشناخته.')
        ))
      }
    } finally {
      busy = false
      controller = null

      if (!stopped) {
        const backoff = failureCount > 0
          ? Math.min(interval * (2 ** Math.min(failureCount, 3)), 60_000)
          : interval
        const jitter = Math.floor(Math.random() * 500)
        schedule(backoff + jitter)
      }
    }
  }

  const handleVisibility = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      schedule(250)
    }
  }

  const handleOnline = () => schedule(250)

  document.addEventListener('visibilitychange', handleVisibility)
  window.addEventListener('online', handleOnline)

  if (options.immediate !== false) {
    void runCheck()
  } else {
    schedule(interval)
  }

  return () => {
    stopped = true
    clearTimer()
    controller?.abort()
    document.removeEventListener('visibilitychange', handleVisibility)
    window.removeEventListener('online', handleOnline)
  }
}

/* ============================================================================
   BACKUP EXPORT
============================================================================ */

export function exportData(data: AppData): void {
  if (!isValidAppData(data)) {
    throw new Error('اطلاعات قابل پشتیبان‌گیری نیست.')
  }

  const backup = {
    application: 'XVR',
    version: DATA_VERSION,
    exportedAt: new Date().toISOString(),
    data: clone(data)
  }

  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: 'application/json;charset=utf-8'
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')

  anchor.href = url
  anchor.download = `xvr-backup-${new Date().toISOString().slice(0, 10)}.json`
  anchor.style.display = 'none'

  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()

  setTimeout(() => URL.revokeObjectURL(url), 2_000)
}

/* ============================================================================
   BACKUP IMPORT
============================================================================ */

export async function importData(file: File): Promise<AppData> {
  if (!file || !file.name.toLowerCase().endsWith('.json')) {
    throw new Error('لطفاً یک فایل پشتیبان JSON انتخاب کنید.')
  }

  if (file.size > MAX_BACKUP_SIZE) {
    throw new Error('حجم فایل پشتیبان بیشتر از ۱۰ مگابایت است.')
  }

  let parsed: unknown
  try {
    const text = (await file.text()).replace(/^\uFEFF/, '')
    parsed = safeJsonParse(text)
  } catch {
    throw new Error('خواندن فایل پشتیبان ناموفق بود.')
  }

  if (!isRecord(parsed)) {
    throw new Error('ساختار فایل پشتیبان معتبر نیست.')
  }

  if ('application' in parsed && parsed.application !== 'XVR') {
    throw new Error('این فایل متعلق به برنامه XVR نیست.')
  }

  if (
    typeof parsed.version === 'number' &&
    parsed.version > DATA_VERSION
  ) {
    throw new Error('این پشتیبان با نسخه جدیدتری از XVR ساخته شده است.')
  }

  const data = 'data' in parsed ? parsed.data : parsed
  const validData = validateRemoteData(data)

  if (!validData) {
    throw new Error('ساختار اطلاعات داخل پشتیبان معتبر نیست.')
  }

  return validData
}
