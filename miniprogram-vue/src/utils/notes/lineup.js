// 记一局的自定义板子：从图鉴里点角色组阵容（纯函数，有单测）。点一下 +1，角标上的「−」减一，人数就是阵容加起来，最多 15 人。
// 组好的阵容交给 list.js 的 boardFacts（狼数、能跳的身份、特殊角色）和 board.js 的 roleIcons（缩略图，记在笔记里）。
import { roleToken } from './board.js'

export const MAX_LINEUP = 15

const GROUPS = [
  { key: 'wolf', title: '狼人', test: (role) => role.faction === '狼人' },
  { key: 'god', title: '神职', test: (role) => role.faction !== '狼人' && role.faction !== '第三方' && role.roleType !== '平民' },
  { key: 'villager', title: '平民', test: (role) => role.faction !== '狼人' && role.faction !== '第三方' && role.roleType === '平民' },
  { key: 'third', title: '第三方', test: (role) => role.faction === '第三方' },
]

/** 图鉴按 狼人 / 神职 / 平民 / 第三方 分组，每个角色带选了几个、缩略图或一个字。空组不出。 */
export function lineupGroups(roles, counts = {}) {
  const list = (roles || []).filter((role) => role && role.name)
  return GROUPS.map((group) => {
    const items = list.filter(group.test).map((role) => {
      const token = roleToken(role.name, role.portrait ? { [role.name]: role.portrait } : {})
      return { id: role.id, name: role.name, icon: token.icon, char: token.char, count: counts[role.id] || 0 }
    })
    return { key: group.key, title: group.title, roles: items, count: items.reduce((sum, role) => sum + role.count, 0) }
  }).filter((group) => group.roles.length)
}

/** 某个角色 +1 / −1，减到 0 拿掉；满 15 人再加不进去。 */
export function stepRole(counts, id, delta) {
  if (delta > 0 && lineupTotal(counts) + delta > MAX_LINEUP) return counts
  const next = { ...counts }
  const value = Math.max(0, (next[id] || 0) + delta)
  if (value) next[id] = value
  else delete next[id]
  return next
}

export function lineupTotal(counts) {
  return Object.values(counts || {}).reduce((sum, value) => sum + (Number(value) || 0), 0)
}

/** 选好的阵容 → 和板子详情一样的 { roles }，按图鉴的顺序。 */
export function lineupBoard(roles, counts) {
  return {
    roles: (roles || []).filter((role) => counts[role.id]).map((role) => ({
      name: role.name, faction: role.faction, roleType: role.roleType, count: counts[role.id], portrait: role.portrait || '',
    })),
  }
}
