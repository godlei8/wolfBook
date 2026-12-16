import test from 'node:test'
import assert from 'node:assert/strict'
import { createNote } from '../src/utils/notes/model.js'
import { guessOptions, roleIcons, roleToken, wolfPit } from '../src/utils/notes/board.js'

const fresh = (extra = {}) => createNote({
  sessionId: 's1', boardMode: 'custom', boardName: 'x', playerCount: 12, wolves: 4, now: '2026-11-16T12:00:00.000Z', ...extra,
})
const marked = (note, seats) => ({ ...note, seats })

test('wolfPitSumsUpTheSeatsMarkedAsWolves', () => {
  // 狼坑不用单独填：座位上标了几个狼，它自己汇总（笔记列表卡片上用）
  assert.deepEqual(wolfPit(fresh()), { seats: [], text: '点座位，标出你怀疑的人' })
  const three = { 9: { guess: 'wolf' }, 4: { guess: 'wolf' }, 5: { guess: 'wolf', out: 'exile', outDay: 1 } }
  assert.deepEqual(wolfPit(marked(fresh(), three)).seats, [{ no: 4, gone: false }, { no: 5, gone: true }, { no: 9, gone: false }])
  assert.equal(wolfPit(marked(fresh(), three)).text, '4 狼还差 1 个')
  const four = { ...three, 12: { guess: 'wolf' } }
  assert.equal(wolfPit(marked(fresh(), four)).text, '4 狼标齐了')
  assert.equal(wolfPit(marked(fresh(), { ...four, 1: { guess: 'wolf' } })).text, '标了 5 个，板子只有 4 狼')
  assert.equal(wolfPit(marked(fresh({ wolves: 0 }), { 2: { guess: 'wolf' } })).text, '标了 1 个', '自定义板子不知道有几狼')
})

test('aSpecialWolfCountsInTheWolfPit', () => {
  const note = fresh({ specials: [{ name: '狼美人', camp: 'wolf' }, { name: '丘比特', camp: 'third' }] })
  const seats = { 3: { guess: 'wolf' }, 7: { guess: '狼美人' }, 9: { guess: '丘比特' } }
  assert.deepEqual(wolfPit(marked(note, seats)).seats.map((s) => s.no), [3, 7], '标成狼美人的也在狼坑里，第三方不算')
})

test('guessOptionsAreWolfGoodGodThenTheBoardsSpecialRoles', () => {
  const note = fresh({ specials: [{ name: '狼美人', camp: 'wolf' }, { name: '狼王', camp: 'wolf' }, { name: '白狼王', camp: 'wolf' }, { name: '丘比特', camp: 'third' }] })
  const icons = { 狼美人: 'https://img/beauty.webp' }
  assert.deepEqual(guessOptions(note, icons), [
    { v: 'wolf', short: '狼', name: '狼', tone: 'wolf', icon: '' },
    { v: 'good', short: '好', name: '好人', tone: 'good', icon: '' },
    { v: 'god', short: '神', name: '神', tone: 'god', icon: '' },
    { v: '狼美人', short: '美', name: '狼美人', tone: 'wolf', icon: 'https://img/beauty.webp' },
    { v: '狼王', short: '王', name: '狼王', tone: 'wolf', icon: '' },
    { v: '白狼王', short: '白', name: '白狼王', tone: 'wolf', icon: '' },
    { v: '丘比特', short: '丘', name: '丘比特', tone: 'third', icon: '' },
  ])
  assert.deepEqual(guessOptions(fresh()).map((g) => g.short), ['狼', '好', '神'], '没有特殊角色就只有三个')
})

test('roleIconsAndTokensComeFromTheBoardsThumbnailsOrOneCharacter', () => {
  const board = { roles: [{ name: '预言家', portrait: 'https://img/seer.webp' }, { name: '平民', portrait: '' }, { name: '狼人' }] }
  assert.deepEqual(roleIcons(board), { 预言家: 'https://img/seer.webp' })
  assert.deepEqual(roleIcons(null), {})
  assert.deepEqual(roleToken('预言家', roleIcons(board)), { icon: 'https://img/seer.webp', char: '预' })
  assert.deepEqual(roleToken('平民', roleIcons(board)), { icon: '', char: '平' })
})
