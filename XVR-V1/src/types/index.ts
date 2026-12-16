
export type Role = 'admin' | 'coach' | 'captain' | 'player'
export type PlayerStatus = 'فعال' | 'غیرفعال' | 'مصدوم'
export type AgeGroup = 'نوجوانان' | 'خردسالان'
export type FootPreference = 'راست' | 'چپ' | 'هر دو'
export type ChallengeStatus = 'فعال' | 'تکمیل‌شده' | 'لغوشده'
export type NotificationType =
  | 'announcement'
  | 'training'
  | 'match'
  | 'challenge'
  | 'system'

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

export type PermissionMap = Record<string, ModulePermission>

export interface User {
  id: string
  name: string
  role: Role
  playerId?: string
  nickname?: string
  captainRank?: number
  avatar?: string
  lastSeenAt?: string
}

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
}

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
}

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
  status?: 'برنامه‌ریزی‌شده' | 'برگزارشده' | 'لغوشده'
  lineup?: string[]
}

export interface Payment {
  id: string
  playerId: string
  amount: number
  month: string
  date: string
  status: 'پرداخت‌شده' | 'پرداخت‌نشده'
  note: string
}

export interface Announcement {
  id: string
  title: string
  body: string
  date: string
  pinned?: boolean
  createdBy?: string
}

export interface Video {
  id: string
  title: string
  category: string
  url: string
  description: string
  thumbnail?: string
}

export interface Equipment {
  id: string
  playerId: string
  item: string
  size: string
  status: 'تحویل‌شده' | 'در انتظار'
  date: string
  note: string
}

export interface Tactic {
  id: string
  name: string
  formation: string
  description: string
  positions: { playerId: string; x: number; y: number }[]
  marks?: {
    id: string
    kind: 'pass' | 'run' | 'line'
    x1: number
    y1: number
    x2: number
    y2: number
  }[]
  createdBy?: string
  updatedAt?: string
}

export interface Activity {
  id: string
  text: string
  date: string
  actorId?: string
  category?: string
}

export interface Club {
  name: string
  season: string
  venue: string
  phone: string
  description: string
  logoUrl?: string
}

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
}

export interface Notification {
  id: string
  title: string
  body: string
  type: NotificationType
  createdAt: string
  recipientIds: string[]
  readBy: string[]
  linkTo?: string
}

export interface Achievement {
  id: string
  playerId: string
  title: string
  description: string
  awardedAt: string
  awardedBy: string
}

export interface SyncMetadata {
  revision: number
  updatedAt: string
  updatedBy: string
}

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
  challenges?: Challenge[]
  notifications?: Notification[]
  achievements?: Achievement[]
  sync?: SyncMetadata
}
