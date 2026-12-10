import test from 'node:test'
import assert from 'node:assert/strict'
import { buildNightSteps, isWolfTeam } from '../src/utils/judge/night-order.js'

const roles = [
  { roleId: 1, name: '预言家', faction: '好人' },
  { roleId: 2, name: '女巫', faction: '好人' },
  { roleId: 3, name: '猎人', faction: '好人' },
  { roleId: 4, name: '狼人', faction: '狼人' },
  { roleId: 5, name: '白狼王', faction: '狼人' },
  { roleId: 6, name: '平民', faction: '好人' },
  { roleId: 7, name: '石像鬼', faction: '狼人' },
]

test('without a configured night order the default order is used and wolves share one step', () => {
  const steps = buildNightSteps({ roles, ruleDetail: { nightOrder: [] } })
  assert.deepEqual(steps.map((step) => step.roleName), ['狼人', '石像鬼', '女巫', '预言家', '猎人'])
  assert.equal(steps[0].kind, 'wolf')
  assert.equal(steps[0].roleId, 4)
  assert.equal(steps[2].kind, 'witch')
  assert.deepEqual(steps.map((step) => step.order), [1, 2, 3, 4, 5])
  assert.ok(steps.every((step) => step.action))
})

test('a configured night order is kept, with later wolf steps folded into the wolf team step', () => {
  const steps = buildNightSteps({
    roles,
    ruleDetail: {
      nightOrder: [
        { roleId: 4, roleName: '狼人', faction: '狼人', action: '狼人请睁眼' },
        { roleId: 5, roleName: '白狼王', faction: '狼人', action: '白狼王请睁眼' },
        { roleId: 1, roleName: '预言家', faction: '好人', action: '查验一名玩家' },
      ],
    },
  })
  assert.deepEqual(steps.map((step) => step.roleName), ['狼人', '预言家'])
  assert.equal(steps[1].action, '查验一名玩家')
  assert.equal(steps[1].kind, 'seer')
})

test('wolf team includes every wolf except solo wolves', () => {
  const players = [
    { seatNo: 1, roleId: 4, roleName: '狼人', faction: '狼人' },
    { seatNo: 2, roleId: 5, roleName: '白狼王', faction: '狼人' },
    { seatNo: 3, roleId: 7, roleName: '石像鬼', faction: '狼人' },
    { seatNo: 4, roleId: 2, roleName: '女巫', faction: '好人' },
  ]
  assert.deepEqual(players.filter(isWolfTeam).map((player) => player.seatNo), [1, 2])
  assert.equal(isWolfTeam(players[2]), false)
})

test('the beauty knifes with the wolves and then charms in her own step', () => {
  // 24 狼美人骑士：守卫 → 狼人 + 狼美人 → 狼美人（魅惑）→ 女巫 → 预言家
  const lineup = [
    { roleId: 1, name: '预言家', faction: '好人' },
    { roleId: 2, name: '女巫', faction: '好人' },
    { roleId: 4, name: '狼人', faction: '狼人' },
    { roleId: 8, name: '狼美人', faction: '狼人', mechanic: 'wolf_beauty' },
    { roleId: 9, name: '守卫', faction: '好人' },
  ]
  const auto = buildNightSteps({ roles: lineup, ruleDetail: { nightOrder: [] } })
  assert.deepEqual(auto.map((step) => step.roleName), ['守卫', '狼人', '狼美人', '女巫', '预言家'])
  assert.equal(auto[2].kind, 'charm')
  assert.equal(auto[2].action, '狼美人请睁眼，你今晚要魅惑谁？')
  const configured = buildNightSteps({
    roles: lineup,
    ruleDetail: { nightOrder: [
      { roleId: 9, roleName: '守卫', faction: '好人' },
      { roleId: 4, roleName: '狼人', faction: '狼人' },
      { roleId: 8, roleName: '狼美人', faction: '狼人' },
      { roleId: 2, roleName: '女巫', faction: '好人' },
    ] },
  })
  assert.deepEqual(configured.map((step) => step.roleName), ['守卫', '狼人', '狼美人', '女巫'])
  assert.equal(configured[2].kind, 'charm')
})

test('the psychic is called by name, not as the seer', () => {
  const steps = buildNightSteps({
    roles: [{ roleId: 1, name: '通灵师', faction: '好人' }, { roleId: 4, name: '狼人', faction: '狼人' }],
    ruleDetail: { nightOrder: [] },
  })
  const psychic = steps.find((step) => step.roleName === '通灵师')
  assert.equal(psychic.kind, 'seer')
  assert.equal(psychic.action, '通灵师请睁眼，你要查验谁？')
  const seer = buildNightSteps({ roles: [{ roleId: 2, name: '预言家', faction: '好人' }], ruleDetail: { nightOrder: [] } })[0]
  assert.equal(seer.action, '预言家请睁眼，你要查验谁？')
})
