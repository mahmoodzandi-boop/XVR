
import type { Role, User } from '../types'

/* =========================================================
   XVR PERMISSION ENGINE V2
   Centralized client-side permission definitions
   ========================================================= */

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'manage'
  | 'export'
  | 'import'

export type ModulePermission = {
  view: boolean
  create: boolean
  edit: boolean
  delete: boolean
  manage: boolean
  export: boolean
  import: boolean
}

export type PermissionMap = Record<string, ModulePermission>

const denyAll = (): ModulePermission => ({
  view: false,
  create: false,
  edit: false,
  delete: false,
  manage: false,
  export: false,
  import: false
})

const readOnly = (): ModulePermission => ({
  ...denyAll(),
  view: true
})

const fullAccess = (): ModulePermission => ({
  view: true,
  create: true,
  edit: true,
  delete: true,
  manage: true,
  export: true,
  import: true
})

const viewEdit = (): ModulePermission => ({
  ...readOnly(),
  edit: true
})

const playerAccess = (): ModulePermission => ({
  ...readOnly()
})

/* -------------------------
   Module definitions
-------------------------- */

export const MODULES = [
  'dashboard',
  'coach',
  'players',
  'profile',
  'training',
  'matches',
  'payments',
  'tactics',
  'videos',
  'announcements',
  'equipment',
  'statistics',
  'messenger',
  'settings'
] as const

export type AppModule = typeof MODULES[number]

/* -------------------------
   Role permission policies
-------------------------- */

const adminPermissions: PermissionMap = Object.fromEntries(
  MODULES.map(module => [module, fullAccess()])
)

const coachPermissions: PermissionMap = Object.fromEntries(
  MODULES.map(module => [module, fullAccess()])
)

const captainPermissions: PermissionMap = {
  dashboard: readOnly(),
  players: readOnly(),
  profile: readOnly(),
  training: readOnly(),
  matches: readOnly(),
  tactics: {
    ...readOnly(),
    create: true,
    edit: true,
    delete: true
  },
  videos: readOnly(),
  announcements: readOnly(),
  statistics: readOnly(),
  messenger: readOnly()
}

const playerPermissions: PermissionMap = {
  dashboard: readOnly(),
  profile: readOnly(),
  training: readOnly(),
  matches: readOnly(),
  payments: readOnly(),
  tactics: readOnly(),
  videos: readOnly(),
  announcements: readOnly(),
  messenger: readOnly()
}

export const ROLE_PERMISSIONS: Record<Role, PermissionMap> = {
  admin: adminPermissions,
  coach: coachPermissions,
  captain: captainPermissions,
  player: playerPermissions
}

/* -------------------------
   Role validation
-------------------------- */

const VALID_ROLES: readonly string[] = [
  'admin',
  'coach',
  'captain',
  'player'
]

export function isValidRole(role: unknown): role is Role {
  return typeof role === 'string' && VALID_ROLES.includes(role)
}

/* -------------------------
   User validation
-------------------------- */

export function isValidUser(user: User | null | undefined): user is User {
  if (!user || typeof user !== 'object') return false

  return (
    typeof user.id === 'string' &&
    user.id.trim().length > 0 &&
    typeof user.name === 'string' &&
    user.name.trim().length > 0 &&
    isValidRole(user.role)
  )
}

/* -------------------------
   Permission resolution
-------------------------- */

export function getPermissions(
  user: User | null,
  module: string
): ModulePermission {
  if (!isValidUser(user)) return denyAll()

  const roleMap = ROLE_PERMISSIONS[user.role]

  if (!roleMap || typeof module !== 'string') {
    return denyAll()
  }

  return roleMap[module] ?? denyAll()
}

/* -------------------------
   Basic access
-------------------------- */

export function can(
  user: User | null,
  module: string
): boolean {
  return getPermissions(user, module).view
}

/* -------------------------
   Action-level access
-------------------------- */

export function canPerform(
  user: User | null,
  module: string,
  action: PermissionAction
): boolean {
  const permissions = getPermissions(user, module)

  if (!permissions) return false

  return permissions[action] === true
}

/* -------------------------
   Multiple permissions
-------------------------- */

export function canAny(
  user: User | null,
  modules: string[]
): boolean {
  return modules.some(module => can(user, module))
}

export function canAll(
  user: User | null,
  modules: string[]
): boolean {
  return modules.every(module => can(user, module))
}

/* -------------------------
   Role checks
-------------------------- */

export function hasRole(
  user: User | null,
  roles: Role | Role[]
): boolean {
  if (!isValidUser(user)) return false

  const allowedRoles = Array.isArray(roles) ? roles : [roles]

  return allowedRoles.includes(user.role)
}

export function isAdmin(user: User | null): boolean {
  return hasRole(user, 'admin')
}

export function isCoach(user: User | null): boolean {
  return hasRole(user, 'coach')
}

export function isCaptain(user: User | null): boolean {
  return hasRole(user, 'captain')
}

export function isPlayer(user: User | null): boolean {
  return hasRole(user, 'player')
}

export function isStaff(user: User | null): boolean {
  return hasRole(user, ['admin', 'coach'])
}

/* -------------------------
   Sensitive data permissions
-------------------------- */

export function canViewAllPayments(user: User | null): boolean {
  return isStaff(user)
}

export function canManagePlayers(user: User | null): boolean {
  return isStaff(user) &&
    canPerform(user, 'players', 'edit')
}

export function canManageTraining(user: User | null): boolean {
  return isStaff(user) &&
    canPerform(user, 'training', 'edit')
}

export function canManageMatches(user: User | null): boolean {
  return isStaff(user) &&
    canPerform(user, 'matches', 'edit')
}

export function canManageTactics(user: User | null): boolean {
  return canPerform(user, 'tactics', 'edit')
}

export function canManageAnnouncements(user: User | null): boolean {
  return isStaff(user) &&
    canPerform(user, 'announcements', 'edit')
}

/* -------------------------
   Navigation permissions
-------------------------- */

export function getAllowedModules(
  user: User | null
): AppModule[] {
  if (!isValidUser(user)) return []

  return MODULES.filter(module => can(user, module))
}

/* -------------------------
   Role labels
-------------------------- */

const ROLE_LABELS: Record<Role, string> = {
  admin: 'مالک سامانه',
  coach: 'سرمربی',
  captain: 'کاپیتان',
  player: 'بازیکن'
}

export function roleLabel(role: Role): string {
  return isValidRole(role)
    ? ROLE_LABELS[role]
    : 'کاربر'
}

/* -------------------------
   Permission descriptions
-------------------------- */

export function permissionLabel(
  action: PermissionAction
): string {
  const labels: Record<PermissionAction, string> = {
    view: 'مشاهده',
    create: 'ثبت',
    edit: 'ویرایش',
    delete: 'حذف',
    manage: 'مدیریت',
    export: 'خروجی گرفتن',
    import: 'بازیابی اطلاعات'
  }

  return labels[action]
}

/* -------------------------
   Permission diagnostics
-------------------------- */

export function explainAccess(
  user: User | null,
  module: string
): {
  allowed: boolean
  role: Role | null
  module: string
  permissions: ModulePermission
} {
  const valid = isValidUser(user)

  return {
    allowed: can(user, module),
    role: valid ? user.role : null,
    module,
    permissions: getPermissions(user, module)
  }
}
