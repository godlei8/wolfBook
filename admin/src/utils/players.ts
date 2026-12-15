// 后台「玩家」页的纯函数：时间写法、名单的标签 / 筛选 / 排序 / 分页、图表刻度、漏斗。测试在 tests/players.test.mjs。
// 后端的时间都是不带时区的本地时间（北京时间），today 用后端给的日期，两边口径一致。
import type { PlayerFunnelStep, PlayerRow } from '../types'

export const RANGES = [
  { days: 1, label: '今天' },
  { days: 7, label: '近 7 天' },
  { days: 30, label: '近 30 天' },
  { days: 90, label: '近 90 天' },
] as const

export type PlayerFilter = 'all' | 'active7' | 'new' | 'host' | 'gone'
export type PlayerTag = 'new' | 'host' | 'gone'
export type SortKey = 'lastActiveTime' | 'createTime' | 'played' | 'hosted' | 'notes' | 'asks' | 'favorites'

export const FILTERS: { key: PlayerFilter; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'active7', label: '近 7 天活跃' },
  { key: 'new', label: '新来' },
  { key: 'host', label: '开过局' },
  { key: 'gone', label: '好久没来' },
]

export const TAG_LABELS: Record<PlayerTag, string> = { new: '新来', host: '常开局', gone: '好久没来' }

const DAY_MS = 24 * 60 * 60 * 1000

function dayNumber(date: string) {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number)
  return Date.UTC(y, m - 1, d) / DAY_MS
}

/** today 往前数几天（今天 0、昨天 1）。 */
export function daysAgo(time: string | null | undefined, today: string) {
  if (!time) return Number.POSITIVE_INFINITY
  return dayNumber(today) - dayNumber(time)
}

/** 今天 22:41 / 昨天 09:05 / 12月10日 / 2025年12月10日 */
export function formatWhen(time: string | null | undefined, today: string) {
  if (!time) return '—'
  const clock = time.slice(11, 16)
  const ago = daysAgo(time, today)
  if (ago === 0) return `今天 ${clock}`
  if (ago === 1) return `昨天 ${clock}`
  const [y, m, d] = time.slice(0, 10).split('-').map(Number)
  const md = `${m}月${d}日`
  return String(y) === today.slice(0, 4) ? md : `${y}年${md}`
}

export function playerTags(row: PlayerRow, today: string): PlayerTag[] {
  const tags: PlayerTag[] = []
  if (daysAgo(row.createTime, today) <= 6) tags.push('new')
  if (row.hosted >= 3) tags.push('host')
  if (daysAgo(row.lastActiveTime, today) > 30) tags.push('gone')
  return tags
}

function matches(row: PlayerRow, filter: PlayerFilter, today: string) {
  switch (filter) {
    case 'active7':
      return daysAgo(row.lastActiveTime, today) <= 6
    case 'new':
      return daysAgo(row.createTime, today) <= 6
    case 'host':
      return row.hosted > 0
    case 'gone':
      return daysAgo(row.lastActiveTime, today) > 30
    default:
      return true
  }
}

export function filterPlayers(rows: PlayerRow[], filter: PlayerFilter, keyword: string, today: string) {
  const word = keyword.trim().toLowerCase()
  return rows.filter(
    (row) => matches(row, filter, today) && (!word || (row.nickname || '').toLowerCase().includes(word)),
  )
}

export function filterCounts(rows: PlayerRow[], today: string): Record<PlayerFilter, number> {
  const counts = { all: 0, active7: 0, new: 0, host: 0, gone: 0 }
  for (const key of Object.keys(counts) as PlayerFilter[]) {
    counts[key] = rows.filter((row) => matches(row, key, today)).length
  }
  return counts
}

/** 排序时空值永远在最后，同值保持原来的顺序（后端按最近活跃排好了）。 */
export function sortPlayers(rows: PlayerRow[], key: SortKey, dir: 'asc' | 'desc') {
  const sign = dir === 'asc' ? 1 : -1
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const x = a.row[key]
      const y = b.row[key]
      if (x == null || y == null) {
        if (x == null && y == null) return a.index - b.index
        return x == null ? 1 : -1
      }
      if (x < y) return -sign
      if (x > y) return sign
      return a.index - b.index
    })
    .map((entry) => entry.row)
}

export function pageOf<T>(rows: T[], page: number, size: number) {
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const current = Math.min(Math.max(1, page), pages)
  return { page: current, pages, items: rows.slice((current - 1) * size, current * size) }
}

/** 和上一段同样长的时间比：+12% / -10% / 持平 / 新增 */
export function changeText(current: number, previous: number) {
  if (!previous) return current ? '新增' : ''
  const diff = Math.round(((current - previous) / previous) * 100)
  if (diff === 0) return '持平'
  return diff > 0 ? `+${diff}%` : `${diff}%`
}

export function percent(part: number, whole: number) {
  return whole ? Math.round((part / whole) * 100) : 0
}

/** 纵轴最大值：向上取到 1 / 2 / 2.5 / 5 × 10ⁿ，至少 4（分四格）。 */
export function niceMax(value: number) {
  if (value <= 4) return 4
  const power = 10 ** Math.floor(Math.log10(value))
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (value <= step * power) return step * power
  }
  return 10 * power
}

/** 漏斗：条宽按第一步算，比例按上一步算。 */
export function funnelRows(steps: PlayerFunnelStep[]) {
  const first = steps[0]?.users || 0
  return steps.map((step, index) => ({
    ...step,
    width: percent(step.users, first),
    rate: index === 0 ? (first ? 100 : 0) : percent(step.users, steps[index - 1].users),
  }))
}

/** 热力格子的深浅，0 是没有，1~4 逐级变亮。 */
export function heatLevel(value: number, max: number) {
  if (!value || !max) return 0
  return Math.max(1, Math.min(4, Math.ceil((value / max) * 4)))
}

const RESULT_LABELS: Record<string, string> = {
  win: '胜',
  lose: '负',
  draw: '流局',
  playing: '还在打',
  lobby: '没开局',
  good: '好人胜',
  wolf: '狼人胜',
}

export function resultLabel(result: string | null | undefined) {
  return result ? RESULT_LABELS[result] || '' : ''
}

export function winRate(record: { wins: number; losses: number }) {
  const total = record.wins + record.losses
  return total ? Math.round((record.wins / total) * 100) : null
}
