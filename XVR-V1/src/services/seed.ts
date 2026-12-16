
import type { AppData, Player } from '../types'

/* =====================================
   XVR ROSTER DATABASE
===================================== */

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

/* =====================================
   INITIAL DATA
===================================== */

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

/* =====================================
   PLAYER SEARCH
===================================== */

export function getPlayerById(id: string): Player | undefined {
  return initialPlayers.find(player => player.id === id)
}

export function searchPlayers(query: string): Player[] {
  const normalized = query.trim().toLocaleLowerCase('fa')

  if (!normalized) return [...initialPlayers]

  return initialPlayers.filter(player =>
    player.name.toLocaleLowerCase('fa').includes(normalized) ||
    player.nickname.toLocaleLowerCase('fa').includes(normalized) ||
    String(player.jersey).includes(normalized) ||
    player.id.toLowerCase().includes(normalized)
  )
}

/* =====================================
   AGE GROUP MANAGEMENT
===================================== */

export function getPlayersByAgeGroup(
  ageGroup: Player['ageGroup']
): Player[] {
  return initialPlayers.filter(player => player.ageGroup === ageGroup)
}

export function getAgeGroupStats() {
  return {
    teenagers: getPlayersByAgeGroup('نوجوانان').length,
    children: getPlayersByAgeGroup('خردسالان').length
  }
}

/* =====================================
   CAPTAIN SYSTEM
===================================== */

export function getCaptains(): Player[] {
  return initialPlayers
    .filter(player => player.captainRank !== undefined)
    .sort((a, b) => (a.captainRank ?? 99) - (b.captainRank ?? 99))
}

export function getCaptain(rank: number): Player | undefined {
  return getCaptains().find(player => player.captainRank === rank)
}

/* =====================================
   POSITION SYSTEM
===================================== */

export function getGoalkeepers(): Player[] {
  return initialPlayers.filter(player =>
    player.position === 'دروازه‌بان'
  )
}

/* =====================================
   ROSTER STATISTICS
===================================== */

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
    active: players.filter(p => p.status === 'فعال').length,
    inactive: players.filter(p => p.status === 'غیرفعال').length,
    injured: players.filter(p => p.status === 'مصدوم').length,
    teenagers: players.filter(p => p.ageGroup === 'نوجوانان').length,
    children: players.filter(p => p.ageGroup === 'خردسالان').length,
    captains: players.filter(p => p.captainRank !== undefined).length,
    goalkeepers: players.filter(p => p.position === 'دروازه‌بان').length
  }
}

/* =====================================
   JERSEY NUMBER MANAGEMENT
===================================== */

export function getUsedJerseyNumbers(
  players: Player[] = initialPlayers
): number[] {
  return [...new Set(players.map(player => player.jersey))]
    .sort((a, b) => a - b)
}

export function getAvailableJerseyNumbers(
  players: Player[] = initialPlayers,
  maxNumber = 99
): number[] {
  const used = new Set(players.map(player => player.jersey))

  return Array.from(
    { length: maxNumber },
    (_, index) => index + 1
  ).filter(number => !used.has(number))
}

/* =====================================
   ROSTER VALIDATION
===================================== */

export interface RosterIssue {
  playerId: string
  playerName: string
  issue: string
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
        issue: 'شناسه بازیکن خالی است.'
      })
    } else if (ids.has(player.id)) {
      issues.push({
        playerId: player.id,
        playerName: player.name,
        issue: 'شناسه بازیکن تکراری است.'
      })
    }

    ids.add(player.id)

    if (!player.name.trim()) {
      issues.push({
        playerId: player.id,
        playerName: player.name,
        issue: 'نام بازیکن وارد نشده است.'
      })
    }

    if (!Number.isInteger(player.jersey) || player.jersey < 1) {
      issues.push({
        playerId: player.id,
        playerName: player.name,
        issue: 'شماره پیراهن معتبر نیست.'
      })
    } else if (jerseys.has(player.jersey)) {
      issues.push({
        playerId: player.id,
        playerName: player.name,
        issue: `شماره پیراهن ${player.jersey} تکراری است.`
      })
    } else {
      jerseys.set(player.jersey, player)
    }
  }

  return issues
}

/* =====================================
   ROSTER UTILITIES
===================================== */

export function getActivePlayers(
  players: Player[] = initialPlayers
): Player[] {
  return players.filter(player => player.status === 'فعال')
}

export function getPlayerCountByPosition(
  players: Player[] = initialPlayers
): Record<string, number> {
  return players.reduce<Record<string, number>>((result, player) => {
    result[player.position] = (result[player.position] ?? 0) + 1
    return result
  }, {})
}
