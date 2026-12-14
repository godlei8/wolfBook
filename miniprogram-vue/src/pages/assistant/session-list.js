// 规则速查左侧的会话抽屉：每条会话的出处、时间，按今天 / 昨天 / 这一周 / 更早分组，搜索。
// 后端给的 updateTime 是北京时间、不带时区（如 2026-12-14T15:49:21），分组和时间都按北京时间算。

const BEIJING_OFFSET = 8 * 3600 * 1000
const DAY = 24 * 3600 * 1000
const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function parseBeijing(input) {
  if (!input) return NaN
  const text = String(input).trim().replace(' ', 'T')
  return Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(text) ? text : `${text}+08:00`)
}

// 北京时间的「第几天」和那一刻的年月日时分、星期
function beijingParts(ms) {
  const shifted = new Date(ms + BEIJING_OFFSET)
  return {
    day: Math.floor((ms + BEIJING_OFFSET) / DAY),
    month: shifted.getUTCMonth() + 1,
    date: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    weekday: shifted.getUTCDay(),
  }
}

function pad(value) {
  return String(value).padStart(2, '0')
}

// 这一条是在哪问的：角色 / 板子 / 世界观 / 法官房，其余算规则速查
export function sessionSource(session) {
  const ctx = session?.pageContext || {}
  if (ctx.roleName) return ctx.roleName
  if (ctx.boardName) return ctx.boardName
  if (session?.scene === 'world' || ctx.page === 'world/index') return '夜镇编年史'
  if (ctx.phase || session?.scene === 'judge_room') return '法官房'
  return '规则速查'
}

// 几天前：今天和昨天写时分，这一周写星期，再早写几月几日
function daysAgo(ms, now) {
  return beijingParts(now).day - beijingParts(ms).day
}

export function sessionTime(input, now = Date.now()) {
  const ms = parseBeijing(input)
  if (Number.isNaN(ms)) return ''
  const parts = beijingParts(ms)
  const ago = daysAgo(ms, now)
  if (ago <= 1) return `${pad(parts.hour)}:${pad(parts.minute)}`
  if (ago < 7) return WEEKDAYS[parts.weekday]
  return `${parts.month}月${parts.date}日`
}

function groupLabel(ms, now) {
  if (Number.isNaN(ms)) return '更早'
  const ago = daysAgo(ms, now)
  if (ago <= 0) return '今天'
  if (ago === 1) return '昨天'
  if (ago < 7) return '这一周'
  return '更早'
}

const ORDER = ['今天', '昨天', '这一周', '更早']

// 抽屉里的分组：保持后端给的顺序（最近的在前），按关键词筛标题或出处
export function sessionGroups(sessions, keyword = '', now = Date.now()) {
  const word = String(keyword || '').trim()
  const groups = new Map(ORDER.map((label) => [label, []]))
  ;(sessions || []).forEach((session) => {
    const title = session?.title || '未命名会话'
    const source = sessionSource(session)
    if (word && !title.includes(word) && !source.includes(word)) return
    const ms = parseBeijing(session?.updateTime)
    const time = sessionTime(session?.updateTime, now)
    groups.get(groupLabel(ms, now)).push({
      sessionId: session.sessionId,
      title,
      meta: time ? `${source} · ${time}` : source,
    })
  })
  return ORDER.filter((label) => groups.get(label).length).map((label) => ({ label, items: groups.get(label) }))
}
