// 对局笔记里几处共用的小东西（纯函数，有单测）：没有板子时能跳的身份、「我看他」能标哪几种（狼 / 好 / 神 + 板子里的特殊角色）、
// 角色的缩略图或一个字、笔记列表卡片上的狼坑汇总。
// 圆桌画面本身在 table.js。
import { seatOf } from './model.js'

// 笔记桌子后面的默认背景（自定义板子、没配背景图的板子）
export const NOTE_BACKDROP = '/static/scenes/moon.webp'

export const DEFAULT_CLAIMS = ['预言家', '女巫', '猎人', '守卫', '白痴', '平民']

const BASIC = [
  { v: 'wolf', short: '狼', name: '狼', tone: 'wolf' },
  { v: 'good', short: '好', name: '好人', tone: 'good' },
  { v: 'god', short: '神', name: '神', tone: 'god' },
]

/** 特殊角色用哪个字：先挑名字里除了「狼」的字（狼美人 → 美、白狼王 → 白），和已经用过的字不重复。 */
function shortOf(name, taken) {
  const chars = [...name]
  const pick = chars.filter((c) => c !== '狼').concat(chars).find((c) => !taken.has(c)) || chars[0]
  taken.add(pick)
  return pick
}

/** 「我看他」和盘狼能标的几种：狼 / 好 / 神，再加板子里的特殊角色（带缩略图 icons[名字]，没有就写一个字）。 */
export function guessOptions(note, icons = {}) {
  const taken = new Set(BASIC.map((g) => g.short))
  const specials = (note?.specials || []).map((item) => ({
    v: item.name, short: shortOf(item.name, taken), name: item.name, tone: item.camp === 'third' ? 'third' : 'wolf', icon: icons[item.name] || '',
  }))
  return BASIC.map((g) => ({ ...g, icon: '' })).concat(specials)
}

/** 标成狼的（普通狼和特殊狼都算）。 */
export function isWolfGuess(note, guess) {
  if (guess === 'wolf') return true
  if (!guess || guess === 'good' || guess === 'god') return false
  const special = (note?.specials || []).find((item) => item.name === guess)
  return !special || special.camp === 'wolf'
}

/** 板子里每个角色的缩略图：{ 角色名: 地址 }，没图的不放。 */
export function roleIcons(board) {
  const icons = {}
  for (const role of board?.roles || []) {
    if (role?.name && role.portrait) icons[role.name] = role.portrait
  }
  return icons
}

/** 一个角色的小头像：有缩略图用图，没有写名字的第一个字。 */
export function roleToken(name, icons = {}) {
  return { icon: icons[name] || '', char: [...(name || '')][0] || '' }
}

/** 我的狼坑：座位上标成狼的那几个，自动汇总；知道板子有几狼时说还差几个。 */
export function wolfPit(note) {
  const seats = []
  for (let no = 1; no <= note.playerCount; no += 1) {
    const seat = seatOf(note, no)
    if (isWolfGuess(note, seat.guess)) seats.push({ no, gone: Boolean(seat.out) })
  }
  const count = seats.length
  const wolves = note.wolves || 0
  let text = '点座位，标出你怀疑的人'
  if (count && !wolves) text = `标了 ${count} 个`
  else if (count && count < wolves) text = `${wolves} 狼还差 ${wolves - count} 个`
  else if (count && count === wolves) text = `${wolves} 狼标齐了`
  else if (count) text = `标了 ${count} 个，板子只有 ${wolves} 狼`
  return { seats, text }
}
