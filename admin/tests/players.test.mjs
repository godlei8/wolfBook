// 后台「玩家」页的纯函数（utils/players.ts）：node --test "tests/*.test.mjs"
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  changeText,
  filterCounts,
  filterPlayers,
  formatWhen,
  funnelRows,
  heatLevel,
  niceMax,
  pageOf,
  playerTags,
  resultLabel,
  sortPlayers,
  winRate,
} from '../src/utils/players.ts'

const TODAY = '2026-12-15'
const row = (openid, extra = {}) => ({
  openid,
  nickname: openid,
  avatar: null,
  createTime: '2026-11-01T10:00:00',
  lastActiveTime: '2026-12-15T10:00:00',
  lastOpenTime: null,
  played: 0,
  hosted: 0,
  notes: 0,
  asks: 0,
  favorites: 0,
  topBoard: null,
  ...extra,
})

test('formatWhenSaysTodayYesterdayThenTheDate', () => {
  assert.equal(formatWhen('2026-12-15T22:41:07', TODAY), '今天 22:41')
  assert.equal(formatWhen('2026-12-14T09:05:00', TODAY), '昨天 09:05')
  assert.equal(formatWhen('2026-12-10T09:05:00', TODAY), '12月10日')
  assert.equal(formatWhen('2025-12-10T09:05:00', TODAY), '2025年12月10日')
  assert.equal(formatWhen(null, TODAY), '—')
})

test('tagsMarkNewcomersFrequentHostsAndThoseLongGone', () => {
  assert.deepEqual(playerTags(row('a', { createTime: '2026-12-09T08:00:00' }), TODAY), ['new'])
  assert.deepEqual(playerTags(row('b', { createTime: '2026-12-08T08:00:00', hosted: 3 }), TODAY), ['host'])
  assert.deepEqual(playerTags(row('c', { lastActiveTime: '2026-11-14T23:00:00' }), TODAY), ['gone'])
  assert.deepEqual(playerTags(row('d', { lastActiveTime: '2026-11-15T00:00:00' }), TODAY), [])
})

test('filtersAndTheirCounts', () => {
  const rows = [
    row('a', { nickname: '月下的白狼', createTime: '2026-12-14T08:00:00' }),
    row('b', { nickname: '阿七', hosted: 1, lastActiveTime: '2026-12-08T08:00:00' }),
    row('c', { nickname: '林深', lastActiveTime: '2026-10-01T08:00:00' }),
  ]
  assert.deepEqual(filterCounts(rows, TODAY), { all: 3, active7: 1, new: 1, host: 1, gone: 1 })
  assert.deepEqual(filterPlayers(rows, 'active7', '', TODAY).map((r) => r.openid), ['a'])
  assert.deepEqual(filterPlayers(rows, 'all', '白狼', TODAY).map((r) => r.openid), ['a'])
  assert.deepEqual(filterPlayers(rows, 'host', '', TODAY).map((r) => r.openid), ['b'])
})

test('sortKeepsEmptyLastActiveAtTheBottom', () => {
  const rows = [row('a', { played: 2 }), row('b', { played: 9 }), row('c', { played: 5, lastActiveTime: null })]
  assert.deepEqual(sortPlayers(rows, 'played', 'desc').map((r) => r.openid), ['b', 'c', 'a'])
  assert.deepEqual(sortPlayers(rows, 'lastActiveTime', 'asc').map((r) => r.openid), ['a', 'b', 'c'])
})

test('pageOfClampsThePage', () => {
  const rows = Array.from({ length: 45 }, (_, i) => i)
  assert.deepEqual(pageOf(rows, 3, 20), { page: 3, pages: 3, items: [40, 41, 42, 43, 44] })
  assert.equal(pageOf(rows, 9, 20).page, 3)
  assert.deepEqual(pageOf([], 1, 20), { page: 1, pages: 1, items: [] })
})

test('changeTextComparesWithTheRangeBefore', () => {
  assert.equal(changeText(112, 100), '+12%')
  assert.equal(changeText(90, 100), '-10%')
  assert.equal(changeText(100, 100), '持平')
  assert.equal(changeText(5, 0), '新增')
  assert.equal(changeText(0, 0), '')
})

test('niceMaxRoundsUpForTheAxis', () => {
  assert.equal(niceMax(0), 4)
  assert.equal(niceMax(3), 4)
  assert.equal(niceMax(17), 20)
  assert.equal(niceMax(88), 100)
  assert.equal(niceMax(240), 250)
})

test('funnelWidthsFollowTheFirstStepAndRatesThePrevious', () => {
  const rows = funnelRows([
    { key: 'joined', label: '登录', users: 100 },
    { key: 'seated', label: '上过桌', users: 60 },
    { key: 'finished', label: '打完一局', users: 30 },
  ])
  assert.deepEqual(rows.map((r) => r.width), [100, 60, 30])
  assert.deepEqual(rows.map((r) => r.rate), [100, 60, 50])
  assert.deepEqual(funnelRows([{ key: 'joined', label: '登录', users: 0 }]).map((r) => r.rate), [0])
})

test('heatLevelsAndResults', () => {
  assert.equal(heatLevel(0, 10), 0)
  assert.equal(heatLevel(1, 10), 1)
  assert.equal(heatLevel(10, 10), 4)
  assert.equal(heatLevel(3, 0), 0)
  assert.equal(resultLabel('win'), '胜')
  assert.equal(resultLabel('wolf'), '狼人胜')
  assert.equal(resultLabel(null), '')
  assert.equal(winRate({ wins: 7, losses: 4 }), 64)
  assert.equal(winRate({ wins: 0, losses: 0 }), null)
})
