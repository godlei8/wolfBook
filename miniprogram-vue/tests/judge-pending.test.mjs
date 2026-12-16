import test from 'node:test'
import assert from 'node:assert/strict'
import { pendingPanel } from '../src/utils/judge/pending.js'

const players = [1, 2, 3, 4, 5].map((seatNo) => ({ seatNo, nickname: `P${seatNo}`, alive: seatNo !== 5, playing: true }))
const room = (self, pending, extra = {}) => ({
  roomStatus: 'playing', currentPhase: 'skill_pending', judgeViewer: false, players, selfPlayer: self, pending, ...extra,
})

test('villagerOnlyConfirms', () => {
  const panel = pendingPanel(room({ seatNo: 3 }, { kind: 'skill_ask', seatNo: 3, options: ['skip'], deadline: null }))
  assert.equal(panel.kind, 'skill_ask')
  assert.equal(panel.needsTarget, false)
  assert.deepEqual(panel.buttons.map((button) => [button.decision, button.label]), [['skip', '确认']])
  assert.equal(panel.hint, undefined, '面板上只有按钮和倒计时，不再解释到点会怎样')
})

test('hunterChoosesToShootThenPicksATarget', () => {
  const ask = pendingPanel(room({ seatNo: 2 }, { kind: 'skill_ask', seatNo: 2, options: ['use', 'skip'] }))
  assert.deepEqual(ask.buttons.map((button) => [button.decision, button.label]), [['use', '发动技能'], ['skip', '不发动']])
  assert.equal(ask.hint, undefined)
  const shot = pendingPanel(room({ seatNo: 2 }, { kind: 'hunter_shot', seatNo: 2, options: ['use', 'skip'] }), 4)
  assert.equal(shot.needsTarget, true)
  assert.deepEqual(shot.targets, [1, 3, 4], '活人，不含自己')
  assert.deepEqual(shot.buttons.map((button) => [button.decision, button.label, button.target, button.disabled]), [
    ['use', '开枪带走 4 号', 4, false],
    ['skip', '不开枪', null, false],
  ])
  const noTarget = pendingPanel(room({ seatNo: 2 }, { kind: 'hunter_shot', seatNo: 2, options: ['use', 'skip'] }))
  assert.equal(noTarget.buttons[0].disabled, true)
  const badge = pendingPanel(room({ seatNo: 1 }, { kind: 'badge', seatNo: 1, options: ['use', 'skip'] }), 3)
  assert.deepEqual(badge.buttons.map((button) => button.label), ['警徽给 3 号', '撕掉警徽'])
})

test('othersOnlySeeWaiting', () => {
  const other = pendingPanel(room({ seatNo: 4 }, null))
  assert.equal(other.kind, 'waiting')
  assert.equal(other.title, '等待出局玩家确认')
  assert.equal(/\d/.test(other.title), false)
  assert.deepEqual(other.buttons, [])
  const judge = pendingPanel(room({ seatNo: null, judgeObserver: true }, { kind: 'hunter_shot', seatNo: 2, options: ['use', 'skip'] }, { judgeViewer: true }))
  assert.equal(judge.kind, 'waiting')
  assert.deepEqual(judge.buttons, [])
  assert.equal(judge.detail, '2 号 · 开枪')
})

test('shotPanelNeverSaysHunter', () => {
  // 狼王和猎人共用开枪待办：标题、说明、按钮里都不能写「猎人」
  const shot = pendingPanel(room({ seatNo: 2 }, { kind: 'hunter_shot', seatNo: 2, options: ['use', 'skip'] }), 4)
  const judge = pendingPanel(room({ seatNo: null, judgeObserver: true }, { kind: 'hunter_shot', seatNo: 2, options: ['use', 'skip'] }, { judgeViewer: true }))
  const texts = [shot.title, shot.detail, judge.title, judge.detail, ...shot.buttons.map((button) => button.label)].filter(Boolean)
  assert.equal(texts.some((text) => text.includes('猎人')), false, texts.join(' / '))
})

test('lastWordsAreOpenToEveryone', () => {
  // 通用流程 12：遗言全场可见（currentPending）；本人「结束遗言」，法官可以「跳过」，其他人只看（无法官房主也不能跳）
  const words = { kind: 'last_words', seatNo: 3, options: ['skip'], deadline: '2026-11-12T20:02:00' }
  const own = pendingPanel(room({ seatNo: 3 }, words, { currentPending: words }))
  assert.equal(own.kind, 'last_words')
  assert.equal(own.title, '请留遗言')
  assert.equal(own.hint, undefined, '遗言面板不解释到点会怎样')
  assert.deepEqual(own.buttons.map((button) => [button.decision, button.label]), [['skip', '结束遗言']])
  const judge = pendingPanel(room({ seatNo: null }, null, { currentPending: words, host: true, judgeViewer: true }))
  assert.equal(judge.title, '3 号留遗言')
  assert.deepEqual(judge.buttons.map((button) => [button.decision, button.label]), [['skip', '跳过']])
  assert.deepEqual(pendingPanel(room({ seatNo: 4 }, null, { currentPending: words, host: true })).buttons, [], '无法官房主不能跳过')
  const other = pendingPanel(room({ seatNo: 5 }, null, { currentPending: words }))
  assert.equal(other.kind, 'last_words')
  assert.equal(other.title, '3 号留遗言')
  assert.deepEqual(other.buttons, [])
  assert.equal(other.needsTarget, false)
})

test('theWhiteWolfKingPicksWhoToTakeAfterExploding', () => {
  // roles/白狼王.md：自爆后直接选带人的目标，可以不带；后端和开枪共用同一种待办。面板上只有标题、倒计时和按钮，不解释规则
  const king = { seatNo: 2, mechanic: 'white_wolf_king' }
  const pending = { kind: 'hunter_shot', seatNo: 2, options: ['use', 'skip'], deadline: '2026-12-15T20:00:20' }
  const take = pendingPanel(room(king, pending), 4)
  assert.equal(take.kind, 'hunter_shot')
  assert.equal(take.title, '自爆带走一人')
  assert.equal(take.hint, undefined)
  assert.equal(take.needsTarget, true)
  assert.deepEqual(take.targets, [1, 3, 4], '除自己外活着的人')
  assert.deepEqual(take.buttons.map((button) => [button.decision, button.label, button.target, button.disabled]), [
    ['use', '带走 4 号', 4, false],
    ['skip', '不带人', null, false],
  ])
  assert.equal(pendingPanel(room(king, pending)).buttons[0].disabled, true, '没选座位不能点')
  const texts = [take.title, ...take.buttons.map((button) => button.label)]
  assert.equal(texts.some((text) => text.includes('开枪')), false, texts.join(' / '))
  // 法官看得到身份：写「带人」
  const withRoles = players.map((player) => (player.seatNo === 2 ? { ...player, mechanic: 'white_wolf_king' } : player))
  const judge = pendingPanel(room({ seatNo: null, judgeObserver: true }, pending, { judgeViewer: true, players: withRoles }))
  assert.equal(judge.detail, '2 号 · 带人')
  // 别人照旧只看到等待
  assert.equal(pendingPanel(room({ seatNo: 4 }, null)).title, '等待出局玩家确认')
})
