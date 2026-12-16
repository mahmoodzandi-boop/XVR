import type { Role, User } from '../types'

/* =========================================================
   XVR PERMISSION ENGINE V3.0
   Role policies + owner privileges + access diagnostics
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

export type AccessDecision = {
  allowed: boolean
  reason: string
  role: Role | null
  module: string
  action: PermissionAction
}

export type RoleCapabilities = {
  label: string
  description: string
  isStaff: boolean
  isOwner: boolean
  permissions: PermissionMap
}

/* =========================================================
   MODULE DEFINITIONS
   ========================================================= */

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

export const MODULE_LABELS: Record<AppModule, string> = {
  dashboard: 'داشبورد',
  coach: 'پنل مربی',
  players: 'بازیکنان',
  profile: 'پروفایل',
  training: 'تمرینات',
  matches: 'مسابقات',
  payments: 'پرداخت‌ها',
  tactics: 'تاکتیک‌ها',
  videos: 'ویدئوها',
  announcements: 'اطلاعیه‌ها',
  equipment: 'تجهیزات',
  statistics: 'آمار',
  messenger: 'پیام‌رسان',
  settings: 'تنظیمات'
}

/* =========================================================
   PERMISSION BUILDERS
   ========================================================= */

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

const viewEdit = (): ModulePermission => ({
  ...readOnly(),
  edit: true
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

function createPermissionMap(
  builder: () => ModulePermission
): PermissionMap {
  return Object.fromEntries(
    MODULES.map(module => [module, builder()])
  )
}

function clonePermission(
  permission: ModulePermission
): ModulePermission {
  return { ...permission }
}

/* =========================================================
   ROLE POLICIES
   ========================================================= */

// Administrator: complete application access.
const adminPermissions = createPermissionMap(fullAccess)

// Coach: complete operational access.
const coachPermissions = createPermissionMap(fullAccess)

// Captain: broad team visibility and tactical editing.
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

// Player: access to personal and team-facing modules.
// Private records remain separately protected.
const playerPermissions: PermissionMap = {
  dashboard: readOnly(),
  players: readOnly(),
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

/* =========================================================
   ROLE INFORMATION
   ========================================================= */

const VALID_ROLES: readonly string[] = [
  'admin',
  'coach',
  'captain',
  'player'
]

const ROLE_LABELS: Record<Role, string> = {
  admin: 'مدیر سامانه',
  coach: 'سرمربی',
  captain: 'کاپیتان',
  player: 'بازیکن'
}

const ROLE_DESCRIPTIONS: Record<Role, string> = {
  admin: 'دسترسی مدیریتی کامل به سامانه',
  coach: 'مدیریت کامل امور ورزشی و باشگاه',
  captain: 'دسترسی گسترده به امکانات تیم و تاکتیک‌ها',
  player: 'دسترسی به امکانات شخصی و اطلاعات عمومی تیم'
}

export function isValidRole(
  role: unknown
): role is Role {
  return (
    typeof role === 'string' &&
    VALID_ROLES.includes(role)
  )
}

export function roleLabel(role: Role): string {
  return isValidRole(role)
    ? ROLE_LABELS[role]
    : 'کاربر'
}

export function getRoleDescription(role: Role): string {
  return isValidRole(role)
    ? ROLE_DESCRIPTIONS[role]
    : 'نقش نامشخص'
}

/* =========================================================
   USER VALIDATION
   ========================================================= */

export function isValidUser(
  user: User | null | undefined
): user is User {
  if (
    !user ||
    typeof user !== 'object' ||
    Array.isArray(user)
  ) {
    return false
  }

  return (
    typeof user.id === 'string' &&
    user.id.trim().length > 0 &&
    typeof user.name === 'string' &&
    user.name.trim().length > 0 &&
    isValidRole(user.role)
  )
}

/* =========================================================
   OWNER DETECTION
   ========================================================= */

// Ownership must be assigned and verified by the server.
// A client-side isOwner value is only a UI hint.
export function isOwner(user: User | null): boolean {
  return (
    isValidUser(user) &&
    user.isOwner === true
  )
}

/* =========================================================
   ROLE CHECKS
   ========================================================= */

export function hasRole(
  user: User | null,
  roles: Role | Role[]
): boolean {
  if (!isValidUser(user)) return false

  const allowedRoles = Array.isArray(roles)
    ? roles
    : [roles]

  return allowedRoles.includes(user.role)
}

export function isAdmin(user: User | null): boolean {
  return isOwner(user) || hasRole(user, 'admin')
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
  return (
    isOwner(user) ||
    hasRole(user, ['admin', 'coach'])
  )
}

/* =========================================================
   PERMISSION RESOLUTION
   ========================================================= */

export function getPermissions(
  user: User | null,
  module: string
): ModulePermission {
  if (!isValidUser(user)) return denyAll()

  if (typeof module !== 'string') {
    return denyAll()
  }

  if (!MODULES.includes(module as AppModule)) {
    return denyAll()
  }

  // Owner has complete interface access.
  if (isOwner(user)) {
    return fullAccess()
  }

  const roleMap = ROLE_PERMISSIONS[user.role]

  if (!roleMap) return denyAll()

  const permission = roleMap[module]

  return permission
    ? clonePermission(permission)
    : denyAll()
}

/* =========================================================
   BASIC ACCESS
   ========================================================= */

export function can(
  user: User | null,
  module: string
): boolean {
  return getPermissions(user, module).view
}

export function canView(
  user: User | null,
  module: string
): boolean {
  return can(user, module)
}

/* =========================================================
   ACTION-LEVEL ACCESS
   ========================================================= */

const VALID_ACTIONS: readonly PermissionAction[] = [
  'view',
  'create',
  'edit',
  'delete',
  'manage',
  'export',
  'import'
]

export function canPerform(
  user: User | null,
  module: string,
  action: PermissionAction
): boolean {
  if (!isValidUser(user)) return false

  if (!VALID_ACTIONS.includes(action)) {
    return false
  }

  const permissions = getPermissions(user, module)

  return permissions[action] === true
}

export function canCreate(
  user: User | null,
  module: string
): boolean {
  return canPerform(user, module, 'create')
}

export function canEdit(
  user: User | null,
  module: string
): boolean {
  return canPerform(user, module, 'edit')
}

export function canDelete(
  user: User | null,
  module: string
): boolean {
  return canPerform(user, module, 'delete')
}

export function canManage(
  user: User | null,
  module: string
): boolean {
  return canPerform(user, module, 'manage')
}

export function canExport(
  user: User | null,
  module: string
): boolean {
  return canPerform(user, module, 'export')
}

export function canImport(
  user: User | null,
  module: string
): boolean {
  return canPerform(user, module, 'import')
}

/* =========================================================
   MULTIPLE PERMISSIONS
   ========================================================= */

export function canAny(
  user: User | null,
  modules: string[]
): boolean {
  if (!Array.isArray(modules)) return false

  return modules.some(module => can(user, module))
}

export function canAll(
  user: User | null,
  modules: string[]
): boolean {
  if (!Array.isArray(modules)) return false

  return modules.every(module => can(user, module))
}

export function canPerformAny(
  user: User | null,
  module: string,
  actions: PermissionAction[]
): boolean {
  if (!Array.isArray(actions)) return false

  return actions.some(action =>
    canPerform(user, module, action)
  )
}

export function canPerformAll(
  user: User | null,
  module: string,
  actions: PermissionAction[]
): boolean {
  if (!Array.isArray(actions)) return false

  return actions.every(action =>
    canPerform(user, module, action)
  )
}

/* =========================================================
   SENSITIVE DATA ACCESS
   ========================================================= */

// Only staff and owner can view all financial records.
export function canViewAllPayments(
  user: User | null
): boolean {
  return isStaff(user)
}

// A player can access their own payment record.
// Staff can access all payment records.
export function canViewPaymentRecord(
  user: User | null,
  playerId: string
): boolean {
  if (!isValidUser(user)) return false

  if (isStaff(user)) return true

  return (
    isPlayer(user) &&
    typeof user.playerId === 'string' &&
    user.playerId === playerId
  )
}

// General team roster visibility.
export function canViewTeamRoster(
  user: User | null
): boolean {
  return can(user, 'players')
}

// Editing the roster is a staff operation.
export function canManagePlayers(
  user: User | null
): boolean {
  return (
    isStaff(user) &&
    canPerform(user, 'players', 'edit')
  )
}

// Private player details are restricted.
export function canViewPrivatePlayerData(
  user: User | null
): boolean {
  return isStaff(user)
}

// Players may access their own profile.
export function canViewPlayerProfile(
  user: User | null,
  playerId: string
): boolean {
  if (!isValidUser(user)) return false

  if (isStaff(user)) return true

  if (isCaptain(user)) return true

  return (
    isPlayer(user) &&
    user.playerId === playerId
  )
}

export function canManageTraining(
  user: User | null
): boolean {
  return (
    isStaff(user) &&
    canPerform(user, 'training', 'edit')
  )
}

export function canManageMatches(
  user: User | null
): boolean {
  return (
    isStaff(user) &&
    canPerform(user, 'matches', 'edit')
  )
}

export function canManageTactics(
  user: User | null
): boolean {
  return canPerform(user, 'tactics', 'edit')
}

export function canManageAnnouncements(
  user: User | null
): boolean {
  return (
    isStaff(user) &&
    canPerform(user, 'announcements', 'edit')
  )
}

export function canManageEquipment(
  user: User | null
): boolean {
  return (
    isStaff(user) &&
    canPerform(user, 'equipment', 'edit')
  )
}

export function canManageUsers(
  user: User | null
): boolean {
  return isOwner(user) || hasRole(user, 'admin')
}

/* =========================================================
   PROFILE AND PERSONAL ACCESS
   ========================================================= */

export function canEditOwnProfile(
  user: User | null,
  targetUserId: string
): boolean {
  if (!isValidUser(user)) return false

  return (
    isStaff(user) ||
    user.id === targetUserId
  )
}

export function canAccessOwnData(
  user: User | null,
  targetPlayerId: string
): boolean {
  if (!isValidUser(user)) return false

  return (
    isStaff(user) ||
    user.playerId === targetPlayerId
  )
}

/* =========================================================
   NAVIGATION PERMISSIONS
   ========================================================= */

export function getAllowedModules(
  user: User | null
): AppModule[] {
  if (!isValidUser(user)) return []

  return MODULES.filter(module =>
    can(user, module)
  )
}

export function getDeniedModules(
  user: User | null
): AppModule[] {
  if (!isValidUser(user)) {
    return [...MODULES]
  }

  return MODULES.filter(module =>
    !can(user, module)
  )
}

export function getModuleLabel(
  module: AppModule
): string {
  return MODULE_LABELS[module] || module
}

/* =========================================================
   ROLE CAPABILITIES
   ========================================================= */

export function getRoleCapabilities(
  role: Role
): RoleCapabilities {
  if (!isValidRole(role)) {
    return {
      label: 'کاربر',
      description: 'نقش نامشخص',
      isStaff: false,
      isOwner: false,
      permissions: {}
    }
  }

  const permissions: PermissionMap = {}

  for (const module of MODULES) {
    permissions[module] = clonePermission(
      ROLE_PERMISSIONS[role][module] || denyAll()
    )
  }

  return {
    label: roleLabel(role),
    description: getRoleDescription(role),
    isStaff: role === 'admin' || role === 'coach',
    isOwner: false,
    permissions
  }
}

/* =========================================================
   PERMISSION LABELS
   ========================================================= */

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

  return labels[action] || 'دسترسی'
}

/* =========================================================
   ACCESS DIAGNOSTICS
   ========================================================= */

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

export function explainActionAccess(
  user: User | null,
  module: string,
  action: PermissionAction
): AccessDecision {
  const valid = isValidUser(user)
  const allowed = canPerform(user, module, action)

  let reason = 'دسترسی مجاز نیست.'

  if (!valid) {
    reason = 'نشست کاربر معتبر نیست.'
  } else if (allowed) {
    reason = 'دسترسی تأیید شد.'
  } else if (!MODULES.includes(module as AppModule)) {
    reason = 'این بخش در سامانه تعریف نشده است.'
  } else {
    reason = 'نقش کاربر مجوز انجام این عملیات را ندارد.'
  }

  return {
    allowed,
    reason,
    role: valid ? user.role : null,
    module,
    action
  }
}

/* =========================================================
   PERMISSION SNAPSHOT
   ========================================================= */

export function getPermissionSnapshot(
  user: User | null
): Record<string, ModulePermission> {
  const snapshot: Record<string, ModulePermission> = {}

  for (const module of MODULES) {
    snapshot[module] = getPermissions(user, module)
  }

  return snapshot
}

/* =========================================================
   SAFE PERMISSION CHECK
   ========================================================= */

export function hasAnyPermission(
  user: User | null,
  module: string
): boolean {
  const permissions = getPermissions(user, module)

  return Object.values(permissions).some(Boolean)
}

export function hasFullModuleAccess(
  user: User | null,
  module: string
): boolean {
  const permissions = getPermissions(user, module)

  return Object.values(permissions).every(Boolean)
}
