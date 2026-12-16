
import type { AppData, Player, AgeGroup, FootPreference } from '../types'

/* =========================================================
   XVR V2 — SMART ROSTER ENGINE
   VERJA FUTSAL CLUB
========================================================= */

/* =========================================================
   01. ORIGINAL TEAM DATABASE
   اطلاعات واقعی بازیکنان حفظ شده‌اند.
========================================================= */

export const initialPlayers: Player[] = [
  { id: 'p01', name: 'امیرعلی رضاییان', nickname: 'بست پلیر', ageGroup: 'نوجوانان', captainRank: 2, jersey: 1, phone: '', birthDate: '', position: 'کاپیتان دوم', status: 'فعال', joinedAt: '', notes: '' },
  { id: 'p02', name: 'سامیار زندی', nickname: 'تانک مرکز', ageGroup: 'نوجوانان', captainRank: 1, jersey: 2, phone: '', birthDate: '', position: 'کاپیتان اول', status: 'فعال', joinedAt: '', notes: '' },
  { id: 'p03', name: 'حسام قربانی', nickname: 'موشک‌زن', ageGroup: 'نوجوانان', captainRank: 3, jersey: 3, phone: '', birthDate: '', position: 'کاپیتان سوم', status: 'فعال', joinedAt: '', notes: '' },

  { id: 'p04', name: 'احسان قربانی', nickname: 'نیم‌وجبی جادویی', ageGroup: 'خردسالان', jersey: 4, phone: '', birthDate: '', position: 'بازیکن', status: 'فعال', joinedAt: '', notes: '' },
  { id: 'p05', name: 'علیرضا داداش‌پور', nickname: 'غول دفاع', ageGroup: 'نوجوانان', jersey: 5, phone: '', birthDate: '', position: 'بازیکن', status: 'فعال', joinedAt: '', notes: '' },
  { id: 'p06', name: 'یاسین همراهی', nickname: 'ستاره کوچک', ageGroup: 'خردسالان', jersey: 6, phone: '', birthDate: '', position: 'بازیکن', status: 'فعال', joinedAt: '', notes: '' },
  { id: 'p07', name: 'امیررضا کردورکانه', nickname: 'پدافند کوچولو', ageGroup: 'خردسالان', jersey: 7, phone: '', birthDate: '', position: 'بازیکن', status: 'فعال', joinedAt: '', notes: '' },
  { id: 'p08', name: 'حسام کردورکانه', nickname: 'باتجربه قوی', ageGroup: 'نوجوانان', jersey: 8, phone: '', birthDate: '', position: 'بازیکن', status: 'فعال', joinedAt: '', notes: '' },
  { id: 'p09', name: 'پویان ظرافتی', nickname: 'فرفره طلایی', ageGroup: 'خردسالان', jersey: 9, phone: '', birthDate: '', position: 'بازیکن', status: 'فعال', joinedAt: '', notes: '' },
  { id: 'p10', name: 'پارسا ظرافتی', nickname: 'دینامیت', ageGroup: 'خردسالان', jersey: 10, phone: '', birthDate: '', position: 'بازیکن', status: 'فعال', joinedAt: '', notes: '' },
  { id: 'p11', name: 'مهدی لطفی', nickname: 'دیوار خاموش', ageGroup: 'نوجوانان', jersey: 11, phone: '', birthDate: '', position: 'دروازه‌بان', status: 'فعال', joinedAt: '', notes: '' },
  { id: 'p12', name: 'مبین محمدی', nickname: 'ستاره کوچولو', ageGroup: 'خردسالان', jersey: 12, phone: '', birthDate: '', position: 'بازیکن', status: 'فعال', joinedAt: '', notes: '' },
  { id: 'p13', name: 'سامیار جواهری', nickname: 'پرحرف کوچیک', ageGroup: 'خردسالان', jersey: 13, phone: '', birthDate: '', position: 'بازیکن', status: 'فعال', joinedAt: '', notes: '' },
  { id: 'p14', name: 'ارسلان ترکاشوند', nickname: 'سنگر دفاعی', ageGroup: 'نوجوانان', jersey: 14, phone: '', birthDate: '', position: 'بازیکن', status: 'فعال', joinedAt: '', notes: '' },
  { id: 'p15', name: 'محمدمهدی احمدی', nickname: 'شاه‌مهره', ageGroup: 'نوجوانان', jersey: 15, phone: '', birthDate: '', position: 'بازیکن', status: 'فعال', joinedAt: '', notes: '' },
  { id: 'p16', name: 'امیررضا رجبی', nickname: 'تخس طلایی', ageGroup: 'نوجوانان', jersey: 16, phone: '', birthDate: '', position: 'بازیکن', status: 'فعال', joinedAt: '', notes: '' },
  { id: 'p17', name: 'محمد علی محمدی', nickname: 'جادوگر چپ‌پا', ageGroup: 'نوجوانان', jersey: 17, phone: '', birthDate: '', position: 'بازیکن', status: 'فعال', joinedAt: '', notes: '' }
]

/* =========================================================
   02. NORMALIZATION ENGINE
========================================================= */

export function normalizePersianText(value: string): string {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[ۀة]/g, 'ه')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[\u200c\u200f\u200e]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('fa')
}

export function normalizeDigits(value: string): string {
  return String(value ?? '')
    .replace(/[۰-۹]/g, digit =>
      String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))
    )
    .replace(/[٠-٩]/g, digit =>
      String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))
    )
}

export function normalizePlayerQuery(value: string): string {
  return normalizePersianText(normalizeDigits(value))
}

function containsNormalized(
  source: string | undefined,
  query: string
): boolean {
  if (!source || !query) return false

  return normalizePlayerQuery(source).includes(query)
}

/* =========================================================
   03. INITIAL DATA GENERATOR
========================================================= */

function createInitialData(): AppData {
  return {
    players: structuredClone(initialPlayers),
    trainings: [],
    matches: [],
    payments: [],
    announcements: [],
    videos: [],
    equipment: [],
    tactics: [],
    activities: [],
    club: {
      name: 'VERJA FUTSAL CLUB',
      season: '۱۴۰۵–۱۴۰۶',
      venue: '',
      phone: '',
      description: 'باشگاه فوتسال ورجا'
    }
  }
}

export const seedData: AppData = createInitialData()

export function createSeedData(): AppData {
  return createInitialData()
}

/* =========================================================
   04. PLAYER IDENTITY ENGINE
========================================================= */

export type PlayerMatchMethod =
  | 'id'
  | 'name'
  | 'nickname'
  | 'jersey'

export interface PlayerIdentityResult {
  player?: Player
  candidates: Player[]
  matched: boolean
  ambiguous: boolean
  method?: PlayerMatchMethod
  confidence: number
}

export function identifyPlayer(
  query: string,
  players: Player[] = initialPlayers
): PlayerIdentityResult {
  const normalized = normalizePlayerQuery(query)

  if (!normalized) {
    return {
      candidates: [],
      matched: false,
      ambiguous: false,
      confidence: 0
    }
  }

  const methods: {
    method: PlayerMatchMethod
    score: number
    match: (player: Player) => boolean
  }[] = [
    {
      method: 'id',
      score: 100,
      match: player =>
        normalizePlayerQuery(player.id) === normalized
    },
    {
      method: 'name',
      score: 100,
      match: player =>
        normalizePlayerQuery(player.name) === normalized
    },
    {
      method: 'nickname',
      score: 95,
      match: player =>
        normalizePlayerQuery(player.nickname) === normalized
    },
    {
      method: 'jersey',
      score: 90,
      match: player =>
        normalizeDigits(String(player.jersey)) === normalized
    }
  ]

  for (const item of methods) {
    const matches = players.filter(item.match)

    if (matches.length === 1) {
      return {
        player: matches[0],
        candidates: matches,
        matched: true,
        ambiguous: false,
        method: item.method,
        confidence: item.score
      }
    }

    if (matches.length > 1) {
      return {
        candidates: matches,
        matched: false,
        ambiguous: true,
        method: item.method,
        confidence: 0
      }
    }
  }

  const partialMatches = players.filter(player =>
    containsNormalized(player.name, normalized) ||
    containsNormalized(player.nickname, normalized) ||
    containsNormalized(player.id, normalized)
  )

  return {
    player: partialMatches.length === 1
      ? partialMatches[0]
      : undefined,
    candidates: partialMatches,
    matched: partialMatches.length === 1,
    ambiguous: partialMatches.length > 1,
    confidence: partialMatches.length === 1 ? 70 : 0
  }
}

/* =========================================================
   05. PLAYER LOOKUP
========================================================= */

export function getPlayerById(
  id: string,
  players: Player[] = initialPlayers
): Player | undefined {
  return players.find(player => player.id === id)
}

export function getPlayerByJersey(
  jersey: number,
  players: Player[] = initialPlayers
): Player | undefined {
  return players.find(player => player.jersey === jersey)
}

export function getPlayerByName(
  name: string,
  players: Player[] = initialPlayers
): Player | undefined {
  const normalized = normalizePlayerQuery(name)

  return players.find(player =>
    normalizePlayerQuery(player.name) === normalized
  )
}

export function getPlayersByNickname(
  nickname: string,
  players: Player[] = initialPlayers
): Player[] {
  const normalized = normalizePlayerQuery(nickname)

  return players.filter(player =>
    normalizePlayerQuery(player.nickname) === normalized
  )
}

/* =========================================================
   06. SMART PLAYER SEARCH
========================================================= */

export function searchPlayers(
  query: string,
  players: Player[] = initialPlayers
): Player[] {
  const normalized = normalizePlayerQuery(query)

  if (!normalized) return [...players]

  return players.filter(player =>
    containsNormalized(player.name, normalized) ||
    containsNormalized(player.nickname, normalized) ||
    containsNormalized(player.id, normalized) ||
    normalizeDigits(String(player.jersey)).includes(normalized) ||
    containsNormalized(player.position, normalized)
  )
}

/* =========================================================
   07. AGE GROUP MANAGEMENT
========================================================= */

export function getPlayersByAgeGroup(
  ageGroup: AgeGroup,
  players: Player[] = initialPlayers
): Player[] {
  return players.filter(player =>
    player.ageGroup === ageGroup
  )
}

export function getAgeGroupStats(
  players: Player[] = initialPlayers
) {
  return {
    teenagers: getPlayersByAgeGroup('نوجوانان', players).length,
    children: getPlayersByAgeGroup('خردسالان', players).length,
    total: players.length
  }
}

export function groupPlayersByAge(
  players: Player[] = initialPlayers
): Record<AgeGroup, Player[]> {
  return {
    نوجوانان: getPlayersByAgeGroup('نوجوانان', players),
    خردسالان: getPlayersByAgeGroup('خردسالان', players)
  }
}

/* =========================================================
   08. CAPTAIN MANAGEMENT
========================================================= */

export function getCaptains(
  players: Player[] = initialPlayers
): Player[] {
  return players
    .filter(player => player.captainRank !== undefined)
    .sort((a, b) =>
      (a.captainRank ?? 99) - (b.captainRank ?? 99)
    )
}

export function getCaptain(
  rank: number,
  players: Player[] = initialPlayers
): Player | undefined {
  return getCaptains(players).find(player =>
    player.captainRank === rank
  )
}

export function getCaptainByPlayerId(
  playerId: string,
  players: Player[] = initialPlayers
): Player | undefined {
  return getCaptains(players).find(player =>
    player.id === playerId
  )
}

/* =========================================================
   09. POSITION MANAGEMENT
========================================================= */

export function getGoalkeepers(
  players: Player[] = initialPlayers
): Player[] {
  return players.filter(player =>
    normalizePlayerQuery(player.position).includes(
      normalizePlayerQuery('دروازه‌بان')
    )
  )
}

export function getPlayersByPosition(
  position: string,
  players: Player[] = initialPlayers
): Player[] {
  const normalized = normalizePlayerQuery(position)

  return players.filter(player =>
    normalizePlayerQuery(player.position) === normalized
  )
}

export function getPlayerCountByPosition(
  players: Player[] = initialPlayers
): Record<string, number> {
  return players.reduce<Record<string, number>>(
    (result, player) => {
      result[player.position] =
        (result[player.position] ?? 0) + 1

      return result
    },
    {}
  )
}

/* =========================================================
   10. PREFERRED FOOT MANAGEMENT
========================================================= */

export function getPlayersByFoot(
  foot: FootPreference,
  players: Player[] = initialPlayers
): Player[] {
  return players.filter(player =>
    player.preferredFoot === foot
  )
}

export function getFootStatistics(
  players: Player[] = initialPlayers
) {
  return {
    right: getPlayersByFoot('راست', players).length,
    left: getPlayersByFoot('چپ', players).length,
    both: getPlayersByFoot('هر دو', players).length,
    unspecified: players.filter(player =>
      !player.preferredFoot
    ).length
  }
}

/* =========================================================
   11. ROSTER STATISTICS
========================================================= */

export interface RosterStats {
  total: number
  active: number
  inactive: number
  injured: number
  teenagers: number
  children: number
  captains: number
  goalkeepers: number
}

export function getRosterStats(
  players: Player[] = initialPlayers
): RosterStats {
  return {
    total: players.length,

    active: players.filter(p =>
      p.status === 'فعال'
    ).length,

    inactive: players.filter(p =>
      p.status === 'غیرفعال'
    ).length,

    injured: players.filter(p =>
      p.status === 'مصدوم'
    ).length,

    teenagers: players.filter(p =>
      p.ageGroup === 'نوجوانان'
    ).length,

    children: players.filter(p =>
      p.ageGroup === 'خردسالان'
    ).length,

    captains: players.filter(p =>
      p.captainRank !== undefined
    ).length,

    goalkeepers: getGoalkeepers(players).length
  }
}

/* =========================================================
   12. EXTENDED ROSTER STATISTICS
========================================================= */

export function getExtendedRosterStats(
  players: Player[] = initialPlayers
) {
  const base = getRosterStats(players)

  return {
    ...base,
    missingFoot: players.filter(p =>
      !p.preferredFoot
    ).length,

    missingPhone: players.filter(p =>
      !p.phone.trim()
    ).length,

    missingBirthDate: players.filter(p =>
      !p.birthDate.trim()
    ).length,

    missingNickname: players.filter(p =>
      !p.nickname.trim()
    ).length,

    uniquePositions: Object.keys(
      getPlayerCountByPosition(players)
    ).length,

    rosterCompleteness: players.length === 0
      ? 100
      : Math.round(
          (
            players.filter(p =>
              p.name.trim() &&
              p.nickname.trim() &&
              p.position.trim() &&
              p.preferredFoot
            ).length / players.length
          ) * 100
        )
  }
}

/* =========================================================
   13. JERSEY NUMBER MANAGEMENT
========================================================= */

export function getUsedJerseyNumbers(
  players: Player[] = initialPlayers
): number[] {
  return [...new Set(
    players.map(player => player.jersey)
  )].sort((a, b) => a - b)
}

export function getAvailableJerseyNumbers(
  players: Player[] = initialPlayers,
  maxNumber = 99
): number[] {
  const used = new Set(
    players.map(player => player.jersey)
  )

  return Array.from(
    { length: Math.max(0, maxNumber) },
    (_, index) => index + 1
  ).filter(number => !used.has(number))
}

export function isJerseyAvailable(
  jersey: number,
  players: Player[] = initialPlayers,
  excludePlayerId?: string
): boolean {
  if (!Number.isInteger(jersey) || jersey < 1) {
    return false
  }

  return !players.some(player =>
    player.jersey === jersey &&
    player.id !== excludePlayerId
  )
}

export function suggestJerseyNumber(
  players: Player[] = initialPlayers,
  maxNumber = 99
): number | undefined {
  return getAvailableJerseyNumbers(
    players,
    maxNumber
  )[0]
}

/* =========================================================
   14. ROSTER VALIDATION
========================================================= */

export interface RosterIssue {
  playerId: string
  playerName: string
  issue: string
  severity?: 'warning' | 'error'
}

export function validateRoster(
  players: Player[] = initialPlayers
): RosterIssue[] {
  const issues: RosterIssue[] = []
  const ids = new Set<string>()
  const jerseys = new Map<number, Player>()

  for (const player of players) {
    if (!player.id.trim()) {
      issues.push({
        playerId: player.id,
        playerName: player.name,
        issue: 'شناسه بازیکن خالی است.',
        severity: 'error'
      })
    } else if (ids.has(player.id)) {
      issues.push({
        playerId: player.id,
        playerName: player.name,
        issue: 'شناسه بازیکن تکراری است.',
        severity: 'error'
      })
    }

    ids.add(player.id)

    if (!player.name.trim()) {
      issues.push({
        playerId: player.id,
        playerName: player.name,
        issue: 'نام بازیکن وارد نشده است.',
        severity: 'error'
      })
    }

    if (!Number.isInteger(player.jersey) || player.jersey < 1) {
      issues.push({
        playerId: player.id,
        playerName: player.name,
        issue: 'شماره پیراهن معتبر نیست.',
        severity: 'error'
      })
    } else if (jerseys.has(player.jersey)) {
      issues.push({
        playerId: player.id,
        playerName: player.name,
        issue: `شماره پیراهن ${player.jersey} تکراری است.`,
        severity: 'error'
      })
    } else {
      jerseys.set(player.jersey, player)
    }

    if (!player.nickname.trim()) {
      issues.push({
        playerId: player.id,
        playerName: player.name,
        issue: 'لقب بازیکن ثبت نشده است.',
        severity: 'warning'
      })
    }

    if (!player.position.trim()) {
      issues.push({
        playerId: player.id,
        playerName: player.name,
        issue: 'پست بازی ثبت نشده است.',
        severity: 'warning'
      })
    }

    if (
      player.preferredFoot &&
      !['راست', 'چپ', 'هر دو'].includes(player.preferredFoot)
    ) {
      issues.push({
        playerId: player.id,
        playerName: player.name,
        issue: 'پای تخصصی نامعتبر است.',
        severity: 'error'
      })
    }
  }

  return issues
}

/* =========================================================
   15. DUPLICATE PLAYER DETECTION
========================================================= */

export interface DuplicatePlayerGroup {
  players: Player[]
  reason: string
}

export function findPossibleDuplicatePlayers(
  players: Player[] = initialPlayers
): DuplicatePlayerGroup[] {
  const groups: DuplicatePlayerGroup[] = []
  const checked = new Set<string>()

  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const first = players[i]
      const second = players[j]

      const key = [first.id, second.id].sort().join(':')

      if (checked.has(key)) continue
      checked.add(key)

      const sameName =
        normalizePlayerQuery(first.name) ===
        normalizePlayerQuery(second.name)

      const samePhone =
        first.phone.trim() !== '' &&
        first.phone.trim() === second.phone.trim()

      if (sameName || samePhone) {
        groups.push({
          players: [first, second],
          reason: sameName
            ? 'نام یکسان'
            : 'شماره تماس یکسان'
        })
      }
    }
  }

  return groups
}

/* =========================================================
   16. ACTIVE PLAYER FILTER
========================================================= */

export function getActivePlayers(
  players: Player[] = initialPlayers
): Player[] {
  return players.filter(player =>
    player.status === 'فعال'
  )
}

export function getInactivePlayers(
  players: Player[] = initialPlayers
): Player[] {
  return players.filter(player =>
    player.status === 'غیرفعال'
  )
}

export function getInjuredPlayers(
  players: Player[] = initialPlayers
): Player[] {
  return players.filter(player =>
    player.status === 'مصدوم'
  )
}

/* =========================================================
   17. PLAYER SORTING
========================================================= */

export type PlayerSortMode =
  | 'name'
  | 'jersey'
  | 'ageGroup'
  | 'captain'
  | 'position'

export function sortPlayers(
  players: Player[],
  mode: PlayerSortMode,
  direction: 'asc' | 'desc' = 'asc'
): Player[] {
  const result = [...players]

  result.sort((a, b) => {
    let comparison = 0

    switch (mode) {
      case 'name':
        comparison = a.name.localeCompare(
          b.name,
          'fa'
        )
        break

      case 'jersey':
        comparison = a.jersey - b.jersey
        break

      case 'ageGroup':
        comparison = a.ageGroup.localeCompare(
          b.ageGroup,
          'fa'
        )
        break

      case 'captain':
        comparison =
          (a.captainRank ?? 99) -
          (b.captainRank ?? 99)
        break

      case 'position':
        comparison = a.position.localeCompare(
          b.position,
          'fa'
        )
        break
    }

    return direction === 'desc'
      ? -comparison
      : comparison
  })

  return result
}

/* =========================================================
   18. PLAYER PROFILE COMPLETENESS
========================================================= */

export function getPlayerProfileCompleteness(
  player: Player
): {
  percentage: number
  completed: string[]
  missing: string[]
} {
  const fields: {
    key: string
    label: string
    value: unknown
  }[] = [
    { key: 'name', label: 'نام', value: player.name },
    { key: 'nickname', label: 'لقب', value: player.nickname },
    { key: 'position', label: 'پست بازی', value: player.position },
    { key: 'phone', label: 'شماره تماس', value: player.phone },
    { key: 'birthDate', label: 'تاریخ تولد', value: player.birthDate },
    { key: 'preferredFoot', label: 'پای تخصصی', value: player.preferredFoot }
  ]

  const completed = fields
    .filter(field =>
      String(field.value ?? '').trim() !== ''
    )
    .map(field => field.label)

  const missing = fields
    .filter(field =>
      String(field.value ?? '').trim() === ''
    )
    .map(field => field.label)

  return {
    percentage: Math.round(
      (completed.length / fields.length) * 100
    ),
    completed,
    missing
  }
}

/* =========================================================
   19. TEAM ROSTER SNAPSHOT
========================================================= */

export function getRosterSnapshot(
  players: Player[] = initialPlayers
) {
  return {
    generatedAt: new Date().toISOString(),
    totalPlayers: players.length,
    stats: getRosterStats(players),
    footStats: getFootStatistics(players),
    positions: getPlayerCountByPosition(players),
    ageGroups: groupPlayersByAge(players),
    captains: getCaptains(players),
    goalkeepers: getGoalkeepers(players),
    validation: validateRoster(players)
  }
}

/* =========================================================
   20. PLAYER FILTER ENGINE
========================================================= */

export interface PlayerFilters {
  ageGroup?: AgeGroup
  status?: Player['status']
  preferredFoot?: FootPreference
  position?: string
  captainOnly?: boolean
  goalkeeperOnly?: boolean
  query?: string
}

export function filterPlayers(
  players: Player[],
  filters: PlayerFilters
): Player[] {
  let result = [...players]

  if (filters.ageGroup) {
    result = result.filter(player =>
      player.ageGroup === filters.ageGroup
    )
  }

  if (filters.status) {
    result = result.filter(player =>
      player.status === filters.status
    )
  }

  if (filters.preferredFoot) {
    result = result.filter(player =>
      player.preferredFoot === filters.preferredFoot
    )
  }

  if (filters.position) {
    const position = normalizePlayerQuery(filters.position)

    result = result.filter(player =>
      normalizePlayerQuery(player.position).includes(position)
    )
  }

  if (filters.captainOnly) {
    result = result.filter(player =>
      player.captainRank !== undefined
    )
  }

  if (filters.goalkeeperOnly) {
    result = getGoalkeepers(result)
  }

  if (filters.query) {
    result = searchPlayers(filters.query, result)
  }

  return result
}

/* =========================================================
   21. PLAYER PROFILE VALIDATION
========================================================= */

export function validatePlayerProfile(
  player: Player
): RosterIssue[] {
  const issues: RosterIssue[] = []

  if (!player.name.trim()) {
    issues.push({
      playerId: player.id,
      playerName: player.name,
      issue: 'نام بازیکن الزامی است.',
      severity: 'error'
    })
  }

  if (!Number.isInteger(player.jersey) || player.jersey < 1) {
    issues.push({
      playerId: player.id,
      playerName: player.name,
      issue: 'شماره پیراهن باید یک عدد مثبت باشد.',
      severity: 'error'
    })
  }

  if (!player.preferredFoot) {
    issues.push({
      playerId: player.id,
      playerName: player.name,
      issue: 'پای تخصصی هنوز مشخص نشده است.',
      severity: 'warning'
    })
  }

  return issues
}

/* =========================================================
   22. ROSTER EXPORT HELPERS
========================================================= */

export function getPublicRoster(
  players: Player[] = initialPlayers
): Pick<
  Player,
  | 'id'
  | 'name'
  | 'nickname'
  | 'ageGroup'
  | 'jersey'
  | 'position'
  | 'status'
  | 'preferredFoot'
  | 'captainRank'
  | 'photo'
>[] {
  return players.map(player => ({
    id: player.id,
    name: player.name,
    nickname: player.nickname,
    ageGroup: player.ageGroup,
    jersey: player.jersey,
    position: player.position,
    status: player.status,
    preferredFoot: player.preferredFoot,
    captainRank: player.captainRank,
    photo: player.photo
  }))
}

/* =========================================================
   23. TEAM SEARCH SUGGESTIONS
========================================================= */

export function getPlayerSearchSuggestions(
  query: string,
  players: Player[] = initialPlayers,
  limit = 5
): Player[] {
  if (!query.trim()) return []

  return searchPlayers(query, players).slice(
    0,
    Math.max(0, limit)
  )
}

/* =========================================================
   24. SAFE PLAYER DATA HELPERS
========================================================= */

export function clonePlayers(
  players: Player[] = initialPlayers
): Player[] {
  return structuredClone(players)
}

export function getPlayersCount(
  players: Player[] = initialPlayers
): number {
  return players.length
}
