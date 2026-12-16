import test from 'node:test'
import assert from 'node:assert/strict'
import { MAX_LINEUP, lineupBoard, lineupGroups, lineupTotal, stepRole } from '../src/utils/notes/lineup.js'
import { boardFacts, newNoteSession } from '../src/utils/notes/list.js'
import { decodeNote, encodeNote } from '../src/utils/notes/model.js'

// 图鉴里的角色（接口 /api/roles 的样子）
const gallery = [
  { id: 1, name: '预言家', faction: '好人', roleType: '神职', portrait: 'https://img/seer.webp' },
  { id: 6, name: '狼人', faction: '狼人', roleType: '狼人', portrait: 'https://img/wolf.webp' },
  { id: 7, name: '狼美人', faction: '狼人', roleType: '功能狼', portrait: 'https://img/beauty.webp' },
  { id: 9, name: '平民', faction: '好人', roleType: '平民', portrait: '' },
  { id: 5, name: '骑士', faction: '好人', roleType: '神职', portrait: 'https://img/knight.webp' },
  { id: 30, name: '丘比特', faction: '第三方', roleType: '第三方', portrait: '' },
]

test('theGalleryIsGroupedWolvesGodsVillagersThenThirdParty', () => {
  const groups = lineupGroups(gallery, { 7: 1, 9: 4 })
  assert.deepEqual(groups.map((g) => [g.title, g.roles.map((r) => r.name)]), [
    ['狼人', ['狼人', '狼美人']], ['神职', ['预言家', '骑士']], ['平民', ['平民']], ['第三方', ['丘比特']],
  ])
  const beauty = groups[0].roles[1]
  assert.deepEqual([beauty.count, beauty.icon, beauty.char], [1, 'https://img/beauty.webp', '狼'])
  assert.deepEqual([groups[2].roles[0].count, groups[2].roles[0].icon, groups[2].roles[0].char], [4, '', '平'], '没缩略图写一个字')
  assert.deepEqual(groups[0].count, 1, '每组选了几个')
})

test('tappingAddsOneAndTheMinusTakesOneAwayUpToFifteenPlayers', () => {
  let counts = {}
  for (let i = 0; i < 20; i += 1) counts = stepRole(counts, 9, 1)
  assert.equal(counts[9], 15, '最多 15 人')
  assert.equal(stepRole(counts, 6, 1), counts, '满了再点不加')
  counts = stepRole(counts, 9, -1)
  counts = stepRole(stepRole(counts, 6, 1), 6, -1)
  assert.equal(counts[6], undefined, '减到 0 就拿掉')
  assert.equal(lineupTotal(stepRole(counts, 6, -1)), 14, '不会减成负数')
  assert.equal(MAX_LINEUP, 15)
})

test('aPickedLineupBecomesTheNotesWolvesClaimsSpecialsAndIcons', () => {
  const counts = { 6: 3, 7: 1, 1: 1, 5: 1, 9: 4 }
  const board = lineupBoard(gallery, counts)
  assert.equal(lineupTotal(counts), 10)
  assert.deepEqual(boardFacts(board), {
    wolves: 4, claims: ['预言家', '平民', '骑士'], specials: [{ name: '狼美人', camp: 'wolf' }],
  })
  const note = decodeNote(encodeNote(decodeNote(newNoteSession({
    sessionId: 'c1', base: { boardMode: 'custom', boardName: '我的狼美局', playerCount: lineupTotal(counts), me: 4 }, board, now: 'N',
  })), 'N'))
  assert.equal(note.playerCount, 10)
  assert.equal(note.me, 4, '新建时选的我坐几号记进笔记')
  assert.deepEqual(note.icons, { 预言家: 'https://img/seer.webp', 狼人: 'https://img/wolf.webp', 狼美人: 'https://img/beauty.webp', 骑士: 'https://img/knight.webp' },
    '自定义板子没有板子 id，缩略图记在笔记里')
})

test('olderNotesWithUpToTwentySeatsStillOpen', () => {
  const note = decodeNote(newNoteSession({ sessionId: 'c2', base: { boardMode: 'custom', boardName: '大局', playerCount: 20 }, board: null, now: 'N' }))
  assert.equal(note.playerCount, 20)
})
