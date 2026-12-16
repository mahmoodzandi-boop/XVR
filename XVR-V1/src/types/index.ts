
/* =========================================================
   XVR V2 — ADVANCED APPLICATION TYPE SYSTEM
   VERJA FUTSAL CLUB
========================================================= */

/* =========================
   01. CORE TYPES
========================= */

export type Role =
  | 'admin'
  | 'coach'
  | 'captain'
  | 'player'

export type PlayerStatus =
  | 'فعال'
  | 'غیرفعال'
  | 'مصدوم'

export type AgeGroup =
  | 'نوجوانان'
  | 'خردسالان'

export type FootPreference =
  | 'راست'
  | 'چپ'
  | 'هر دو'

export type ChallengeStatus =
  | 'فعال'
  | 'تکمیل‌شده'
  | 'لغوشده'

export type NotificationType =
  | 'announcement'
  | 'training'
  | 'match'
  | 'challenge'
  | 'system'
  | 'achievement'
  | 'message'
  | 'update'
  | 'reminder'

export type SyncStatus =
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'conflict'
  | 'error'

export type ActivityCategory =
  | 'player'
  | 'training'
  | 'match'
  | 'payment'
  | 'tactic'
  | 'announcement'
  | 'messenger'
  | 'system'
  | 'security'

export type MessageKind =
  | 'text'
  | 'poll'
  | 'system'
  | 'sticker'
  | 'announcement'

export type UpdateStatus =
  | 'available'
  | 'mandatory'
  | 'installed'
  | 'cancelled'

/* =========================
   02. PERMISSION SYSTEM
========================= */

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'manage'
  | 'export'
  | 'import'

export interface ModulePermission {
  view: boolean
  create: boolean
  edit: boolean
  delete: boolean
  manage: boolean
  export: boolean
  import: boolean
}

export type PermissionMap =
  Record<string, ModulePermission>

/* =========================
   03. USER & SESSION SYSTEM
========================= */

export interface User {
  id: string
  name: string
  role: Role

  playerId?: string
  nickname?: string
  captainRank?: number
  avatar?: string
  lastSeenAt?: string

  // فقط سرور مجاز است این ویژگی را تعیین کند.
  isOwner?: boolean

  // وضعیت حضور و تجربه کاربری
  online?: boolean
  lastActiveAt?: string
  preferredTheme?: 'dark' | 'light' | 'system'
  language?: string

  // اطلاعات نشست
  sessionId?: string
  sessionExpiresAt?: string
}

export interface UserSession {
  id: string
  userId: string
  createdAt: string
  lastActivityAt: string
  expiresAt: string
  deviceLabel?: string
  status: 'active' | 'expired' | 'revoked'
}

export interface UserPreferences {
  theme: 'dark' | 'light' | 'system'
  compactMode?: boolean
  animationsEnabled?: boolean
  soundEnabled?: boolean
  notificationsEnabled?: boolean
  language?: string
}

/* =========================
   04. PLAYER SYSTEM
========================= */

export interface Player {
  id: string
  name: string
  nickname: string
  ageGroup: AgeGroup
  captainRank?: number
  jersey: number
  phone: string
  birthDate: string
  position: string
  status: PlayerStatus
  joinedAt: string
  notes: string

  photo?: string
  preferredFoot?: FootPreference
  secondaryPosition?: string
  achievements?: string[]

  // قابلیت‌های تکمیلی
  height?: number
  weight?: number
  bio?: string
  favoritePosition?: string
  profileColor?: string
  profileUpdatedAt?: string
  totalTrainings?: number
  totalMatches?: number
  totalGoals?: number
  totalAssists?: number
  totalAchievements?: number
}

export interface PlayerStatistics {
  playerId: string
  matchesPlayed: number
  trainingsAttended: number
  trainingsMissed: number
  goals: number
  assists: number
  cleanSheets?: number
  performanceScore?: number
  updatedAt: string
}

export interface PlayerPerformance {
  id: string
  playerId: string
  matchId?: string
  trainingId?: string
  rating?: number
  goals?: number
  assists?: number
  notes?: string
  recordedBy: string
  createdAt: string
}

/* =========================
   05. TRAINING SYSTEM
========================= */

export interface Training {
  id: string
  title: string
  date: string
  time: string
  location: string
  kind: string
  notes: string
  attendance: string[]

  durationMinutes?: number
  createdBy?: string

  // قابلیت‌های تکمیلی
  endTime?: string
  capacity?: number
  cancelled?: boolean
  cancellationReason?: string
  attendanceLocked?: boolean
  objectives?: string[]
  equipmentNeeded?: string[]
  updatedAt?: string
}

/* =========================
   06. MATCH SYSTEM
========================= */

export interface Match {
  id: string
  opponent: string
  date: string
  venue: string
  competition: string
  ourScore: number | null
  theirScore: number | null
  scorers: string[]
  notes: string

  status?:
    | 'برنامه‌ریزی‌شده'
    | 'برگزارشده'
    | 'لغوشده'

  lineup?: string[]

  // اطلاعات تکمیلی مسابقه
  startTime?: string
  endTime?: string
  referee?: string
  matchType?: string
  result?: 'برد' | 'مساوی' | 'باخت'
  assists?: string[]
  opponentLogo?: string
  matchReport?: string
  playerRatings?: Record<string, number>
  highlights?: string[]
}

/* =========================
   07. FINANCIAL SYSTEM
========================= */

export interface Payment {
  id: string
  playerId: string
  amount: number
  month: string
  date: string
  status: 'پرداخت‌شده' | 'پرداخت‌نشده'
  note: string

  // اطلاعات تکمیلی
  updatedAt?: string
  recordedBy?: string
  receiptReference?: string
}

export interface FinancialSummary {
  totalExpected: number
  totalReceived: number
  totalRemaining: number
  updatedAt: string
}

/* =========================
   08. ANNOUNCEMENT SYSTEM
========================= */

export interface Announcement {
  id: string
  title: string
  body: string
  date: string
  pinned?: boolean
  createdBy?: string

  priority?: 'low' | 'normal' | 'high'
  recipientIds?: string[]
  expiresAt?: string
  updatedAt?: string
  attachmentUrls?: string[]
}

/* =========================
   09. VIDEO SYSTEM
========================= */

export interface Video {
  id: string
  title: string
  category: string
  url: string
  description: string
  thumbnail?: string

  durationSeconds?: number
  uploadedAt?: string
  uploadedBy?: string
  tags?: string[]
  featured?: boolean
}

/* =========================
   10. EQUIPMENT SYSTEM
========================= */

export interface Equipment {
  id: string
  playerId: string
  item: string
  size: string
  status: 'تحویل‌شده' | 'در انتظار'
  date: string
  note: string

  condition?: string
  returnedAt?: string
  updatedAt?: string
  recordedBy?: string
}

/* =========================
   11. TACTICS STUDIO
========================= */

export interface TacticPosition {
  playerId: string
  x: number
  y: number
  role?: string
  label?: string
}

export interface TacticMark {
  id: string
  kind: 'pass' | 'run' | 'line'
  x1: number
  y1: number
  x2: number
  y2: number
  color?: string
  label?: string
}

export interface Tactic {
  id: string
  name: string
  formation: string
  description: string
  positions: TacticPosition[]
  marks?: TacticMark[]

  createdBy?: string
  updatedAt?: string

  category?: string
  isFavorite?: boolean
  tags?: string[]
  matchId?: string
  version?: number
}

/* =========================
   12. ACTIVITY & AUDIT SYSTEM
========================= */

export interface Activity {
  id: string
  text: string
  date: string
  actorId?: string
  category?: string

  action?: string
  targetId?: string
  targetType?: string
  metadata?: Record<string, unknown>
  severity?: 'info' | 'warning' | 'critical'
}

export interface AuditEvent {
  id: string
  actorId: string
  action: string
  resource: string
  resourceId?: string
  timestamp: string
  result: 'success' | 'denied' | 'failed'
  metadata?: Record<string, unknown>
}

/* =========================
   13. CLUB SYSTEM
========================= */

export interface Club {
  name: string
  season: string
  venue: string
  phone: string
  description: string
  logoUrl?: string

  foundedAt?: string
  primaryColor?: string
  secondaryColor?: string
  website?: string
  updatedAt?: string
}

/* =========================
   14. CHALLENGE SYSTEM
========================= */

export interface Challenge {
  id: string
  title: string
  description: string
  createdBy: string
  createdAt: string
  deadline?: string
  targetPlayerIds: string[]
  completedBy: string[]
  status: ChallengeStatus
  reward?: string

  points?: number
  category?: string
  updatedAt?: string
}

/* =========================
   15. NOTIFICATION SYSTEM
========================= */

export interface Notification {
  id: string
  title: string
  body: string
  type: NotificationType
  createdAt: string
  recipientIds: string[]
  readBy: string[]
  linkTo?: string

  priority?: 'low' | 'normal' | 'high'
  expiresAt?: string
  createdBy?: string
  metadata?: Record<string, unknown>
  dismissedBy?: string[]
}

/* =========================
   16. ACHIEVEMENT SYSTEM
========================= */

export interface Achievement {
  id: string
  playerId: string
  title: string
  description: string
  awardedAt: string
  awardedBy: string

  icon?: string
  category?: string
  points?: number
  season?: string
}

/* =========================
   17. MESSENGER SYSTEM
========================= */

export interface MessageReaction {
  emoji: string
  userIds: string[]
}

export interface MessageAttachment {
  id: string
  name: string
  url: string
  type: string
  size?: number
}

export interface MessengerMessage {
  id: string
  senderId: string
  senderName: string
  senderRole: Role
  text: string
  createdAt: string

  kind?: MessageKind
  replyTo?: string
  editedAt?: string
  deletedAt?: string
  reactions?: MessageReaction[]
  attachments?: MessageAttachment[]
  pinned?: boolean
}

export interface MessengerPoll {
  id: string
  messageId: string
  question: string
  options: {
    id: string
    text: string
    votes: string[]
  }[]
  createdBy: string
  createdAt: string
  expiresAt?: string
  multipleChoice?: boolean
}

/* =========================
   18. APPLICATION UPDATE SYSTEM
========================= */

export interface AppUpdate {
  version: string
  title: string
  description: string
  releaseDate: string
  status: UpdateStatus

  changes: string[]
  minimumVersion?: string
  mandatory?: boolean
  publishedBy?: string
  publishedAt?: string
}

export interface AppVersionInfo {
  currentVersion: string
  latestVersion: string
  releaseDate?: string
  updateAvailable: boolean
  updateUrl?: string
}

/* =========================
   19. SYNC & REVISION SYSTEM
========================= */

export interface SyncMetadata {
  revision: number
  updatedAt: string
  updatedBy: string

  status?: SyncStatus
  serverRevision?: number
  clientRevision?: number
  lastSuccessfulSync?: string
  lastAttemptAt?: string
  conflictCount?: number
}

export interface SyncConflict {
  id: string
  resource: string
  resourceId?: string
  localRevision: number
  remoteRevision: number
  detectedAt: string
  resolvedAt?: string
  resolution?: 'local' | 'remote' | 'merged'
}

export interface SyncEvent {
  id: string
  revision: number
  actorId: string
  timestamp: string
  operation: 'create' | 'update' | 'delete' | 'replace'
  resource: string
  resourceId?: string
}

/* =========================
   20. SYSTEM SETTINGS
========================= */

export interface AppSettings {
  animationsEnabled?: boolean
  soundEnabled?: boolean
  notificationsEnabled?: boolean
  compactMode?: boolean
  maintenanceMode?: boolean
  allowPlayerMessaging?: boolean
  updatedAt?: string
  updatedBy?: string
}

/* =========================
   21. GLOBAL APP DATA
========================= */

export interface AppData {
  players: Player[]
  trainings: Training[]
  matches: Match[]
  payments: Payment[]
  announcements: Announcement[]
  videos: Video[]
  equipment: Equipment[]
  tactics: Tactic[]
  activities: Activity[]
  club: Club

  // ماژول‌های توسعه‌یافته
  challenges?: Challenge[]
  notifications?: Notification[]
  achievements?: Achievement[]
  performances?: PlayerPerformance[]
  auditEvents?: AuditEvent[]

  // همگام‌سازی
  sync?: SyncMetadata
  syncEvents?: SyncEvent[]
  syncConflicts?: SyncConflict[]

  // تنظیمات و نسخه
  settings?: AppSettings
  appUpdate?: AppUpdate
}

/* =========================
   22. API & SERVER TYPES
========================= */

export interface ApiErrorResponse {
  error: string
  code?: string
  details?: unknown
  timestamp?: string
}

export interface ApiSuccessResponse<T> {
  success: true
  data: T
  revision?: number
  timestamp?: string
}

export interface PaginatedResult<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
  hasMore: boolean
}
