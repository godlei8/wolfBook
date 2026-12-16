import test from 'node:test'
import assert from 'node:assert/strict'
import { seatFace, seatFaces, seatLine } from '../src/utils/judge/seat-face.js'

const snapshot = { players: [
  { seatNo: 1, nickname: '月下孤狼', avatar: '/a1.png', alive: true },
  { seatNo: 2, nickname: '', avatar: '', alive: false },
] }

test('aSeatShowsItsPlayersAvatarAndNumber', () => {
  // 能用头像的地方都用头像 + 号码：没头像用昵称第一个字，没昵称用号码
  assert.deepEqual(seatFace(snapshot, 1), { seatNo: 1, avatar: '/a1.png', initial: '月', dead: false })
  assert.deepEqual(seatFace(snapshot, 2), { seatNo: 2, avatar: '', initial: '2', dead: true })
  assert.deepEqual(seatFace(snapshot, 9), { seatNo: 9, avatar: '', initial: '9', dead: false })
  assert.equal(seatFace(snapshot, 0), null)
  assert.deepEqual(seatFaces(snapshot, [2, 0, 1]).map((face) => face.seatNo), [2, 1])
  assert.deepEqual(seatFaces(snapshot, null), [])
})

test('aSentenceWithSeatNumbersShowsTheirAvatars', () => {
  // 带座位号的句子不只写数字：拆成文字和头像，头像自带号码，「号」字不再写
  const room = { players: [1, 2, 3, 4, 5].map((seatNo) => ({ seatNo, nickname: `P${seatNo}`, avatar: `/a${seatNo}.png`, alive: seatNo !== 4 })) }
  const shape = (text) => seatLine(room, text).map((part) => (part.face ? part.face.seatNo : part.text))
  assert.deepEqual(shape('1号自爆；1号发动技能，带走了4号'), [1, '自爆；', 1, '发动技能，带走了', 4])
  assert.deepEqual(shape('3、5 号平票，进入 PK'), [3, 5, '平票，进入 PK'])
  assert.deepEqual(shape('你投了 2 号'), ['你投了', 2])
  assert.deepEqual(shape('狼队平票：到点在 3、5 号里随机'), ['狼队平票：到点在', 3, 5, '里随机'])
  assert.deepEqual(shape('昨晚是平安夜'), ['昨晚是平安夜'])
  assert.deepEqual(shape('第 2 天，警长 1.5 票，30 秒'), ['第 2 天，警长 1.5 票，30 秒'], '不是座位号的数字不动')
  assert.deepEqual(shape('9 号不在这一局'), ['9 号不在这一局'], '没有这个座位就照原样写')
  assert.deepEqual(shape(''), [])
  assert.deepEqual(shape(null), [])
  const parts = seatLine(room, '1号带走了4号')
  assert.deepEqual(parts[2].face, { seatNo: 4, avatar: '/a4.png', initial: 'P', dead: true })
  assert.equal(new Set(parts.map((part) => part.key)).size, parts.length, '每一段的 key 不重复')
})
