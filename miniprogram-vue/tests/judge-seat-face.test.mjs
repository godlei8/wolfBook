import test from 'node:test'
import assert from 'node:assert/strict'
import { seatFace, seatFaces } from '../src/utils/judge/seat-face.js'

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
