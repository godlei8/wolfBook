import test from 'node:test'
import assert from 'node:assert/strict'

import { sessionGroups, sessionSource, sessionTime } from '../src/pages/assistant/session-list.js'

// 「现在」是北京时间 2026-12-14（周一）16:00
const NOW = Date.parse('2026-12-14T16:00:00+08:00')

test('eachSessionSaysWhereItWasAskedFrom', () => {
  assert.equal(sessionSource({ scene: 'role_detail', pageContext: { roleName: '女巫' } }), '女巫')
  assert.equal(sessionSource({ scene: 'board_detail', pageContext: { boardName: '预女猎白' } }), '预女猎白')
  assert.equal(sessionSource({ scene: 'world', pageContext: { page: 'world/index' } }), '夜镇编年史')
  assert.equal(sessionSource({ scene: 'judge_room', pageContext: { phase: 'day_speech' } }), '法官房')
  assert.equal(sessionSource({ scene: 'general' }), '规则速查')
  assert.equal(sessionSource(null), '规则速查')
})

test('timeIsClockTodayAndYesterdayWeekdayThisWeekDateBefore', () => {
  assert.equal(sessionTime('2026-12-14T15:49:21', NOW), '15:49')
  assert.equal(sessionTime('2026-12-13 22:41:00', NOW), '22:41')
  assert.equal(sessionTime('2026-12-10T09:00:00', NOW), '周四')
  assert.equal(sessionTime('2026-12-01T09:00:00', NOW), '12月1日')
  assert.equal(sessionTime('', NOW), '')
})

test('sessionsGroupByTodayYesterdayThisWeekAndEarlier', () => {
  const sessions = [
    { sessionId: 'a', title: '女巫第一晚能自救吗', scene: 'role_detail', pageContext: { roleName: '女巫' }, updateTime: '2026-12-14T15:49:00' },
    { sessionId: 'b', title: '', updateTime: '2026-12-14T00:10:00' },
    { sessionId: 'c', title: '狼美人魅惑的人会殉情吗', updateTime: '2026-12-13T23:59:00' },
    { sessionId: 'd', title: '守卫能连守吗', updateTime: '2026-12-08T10:00:00' },
    { sessionId: 'e', title: '推荐 9 人局', updateTime: '2026-12-07T23:00:00' },
  ]
  const groups = sessionGroups(sessions, '', NOW)
  assert.deepEqual(groups.map((group) => group.label), ['今天', '昨天', '这一周', '更早'])
  assert.deepEqual(groups.map((group) => group.items.map((item) => item.sessionId)), [['a', 'b'], ['c'], ['d'], ['e']])
  assert.equal(groups[0].items[0].meta, '女巫 · 15:49')
  assert.equal(groups[0].items[1].title, '未命名会话')
  assert.equal(groups[2].items[0].meta, '规则速查 · 周二')
})

test('searchKeepsSessionsWhoseTitleOrSourceMatches', () => {
  const sessions = [
    { sessionId: 'a', title: '女巫第一晚能自救吗', updateTime: '2026-12-14T15:49:00' },
    { sessionId: 'b', title: '上警怎么打', scene: 'board_detail', pageContext: { boardName: '预女猎白' }, updateTime: '2026-12-14T15:00:00' },
    { sessionId: 'c', title: '你好', updateTime: '2026-12-14T11:02:00' },
  ]
  const ids = (keyword) => sessionGroups(sessions, keyword, NOW).flatMap((group) => group.items.map((item) => item.sessionId))
  assert.deepEqual(ids(' 女巫 '), ['a'], '标题里有女巫')
  assert.deepEqual(ids('猎白'), ['b'], '出处是预女猎白')
  assert.deepEqual(ids('没有这个'), [])
  assert.deepEqual(ids(''), ['a', 'b', 'c'])
})
