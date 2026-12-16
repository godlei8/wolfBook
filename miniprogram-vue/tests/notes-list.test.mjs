import test from 'node:test'
import assert from 'node:assert/strict'
import { decodeNote, encodeNote, isNoteV2 } from '../src/utils/notes/model.js'
import { boardFacts, newNoteSession, noteCard } from '../src/utils/notes/list.js'

const NOW = '2026-11-16T12:00:00.000Z'
const board = {
  id: 2, name: '预女猎白', playerCount: 12,
  roles: [
    { name: '预言家', faction: '好人', count: 1 }, { name: '女巫', faction: '好人', count: 1 }, { name: '猎人', faction: '好人', count: 1 },
    { name: '白痴', faction: '好人', count: 1 }, { name: '狼人', faction: '狼人', count: 4 }, { name: '平民', faction: '好人', count: 4 },
  ],
}

test('aNewNoteRemembersTheBoardsWolvesAndClaims', () => {
  assert.deepEqual(boardFacts(board), { wolves: 4, claims: ['预言家', '女巫', '猎人', '白痴', '平民'], specials: [] })
  assert.deepEqual(boardFacts(null), { wolves: 0, claims: [], specials: [] })
  const session = newNoteSession({
    sessionId: 's1', base: { boardMode: 'library', boardId: 2, boardName: '预女猎白', playerCount: 12 }, board, now: NOW,
  })
  assert.equal(isNoteV2(session), true)
  assert.equal(session.createTime, NOW)
  const note = decodeNote(session)
  assert.deepEqual([note.wolves, note.claims.length, note.days, note.playerCount], [4, 5, 1, 12])
  const custom = decodeNote(newNoteSession({ sessionId: 's2', base: { boardMode: 'custom', boardName: '周五局', playerCount: 9 }, board: null, now: NOW }))
  assert.deepEqual([custom.boardMode, custom.boardId, custom.wolves, custom.playerCount], ['custom', null, 0, 9])
})

test('specialWolvesAndThirdPartyRolesGetTheirOwnGuess', () => {
  // 板子里有狼美人、白狼王这种特殊狼（或第三方），「我看他」和盘狼多出一个它自己的标记；普通狼人不算
  const beauty = {
    roles: [
      { name: '狼人', faction: '狼人', count: 2 }, { name: '狼美人', faction: '狼人', count: 1 }, { name: '白狼王', faction: '狼人', count: 1 },
      { name: '骑士', faction: '好人', count: 1 }, { name: '丘比特', faction: '第三方', count: 1 },
    ],
  }
  const facts = boardFacts(beauty)
  assert.equal(facts.wolves, 4)
  assert.deepEqual(facts.claims, ['骑士', '丘比特'])
  assert.deepEqual(facts.specials, [{ name: '狼美人', camp: 'wolf' }, { name: '白狼王', camp: 'wolf' }, { name: '丘比特', camp: 'third' }])
  const note = decodeNote(newNoteSession({ sessionId: 's3', base: { boardMode: 'library', boardId: 9, boardName: '狼美骑士', playerCount: 12 }, board: beauty, now: NOW }))
  assert.deepEqual(note.specials, facts.specials, '记在笔记里，没网也看得到')
})

test('listCardsSendNewNotesToTheBoardAndOldOnesToTheTimeline', () => {
  const session = newNoteSession({ sessionId: 's1', base: { boardMode: 'custom', boardName: '周五局', playerCount: 12 }, board, now: NOW })
  const empty = noteCard(session)
  assert.deepEqual([empty.v2, empty.url, empty.countText, empty.label], [true, '/pages/sessions/board?id=s1', '记到第 1 天', '座位盘'])
  assert.equal(empty.preview, '还没标，点进去在座位上点一点。')

  const note = { ...decodeNote(session), days: 2, seats: { 9: { guess: 'wolf' }, 4: { guess: 'wolf' }, 3: { guess: 'god' } } }
  const marked = noteCard(encodeNote(note, NOW))
  assert.deepEqual([marked.countText, marked.label, marked.preview], ['记到第 2 天', '我的狼坑', '4、9 号'])
  const noWolves = noteCard(encodeNote({ ...decodeNote(session), seats: { 3: { guess: 'god' } } }, NOW))
  assert.equal(noWolves.preview, '标了 1 个座位')

  const old = { sessionId: 'o1', records: [{ id: 'r1', type: 'vote', round: 1, content: '3 投 5' }] }
  assert.deepEqual(noteCard(old), { v2: false, url: '/pages/sessions/detail?id=o1', countText: '1 条记录', label: '投票记录', preview: '3 投 5' })
  assert.equal(noteCard({ sessionId: 'o2', records: [] }).label, '旧版笔记')
})
