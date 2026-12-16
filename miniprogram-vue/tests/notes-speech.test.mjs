import test from 'node:test'
import assert from 'node:assert/strict'
import { roomSpeaker } from '../src/utils/notes/speech.js'
import { createNoteSaver } from '../src/utils/notes/saver.js'

test('roomSpeakerIsWhoeverIsTalkingNow', () => {
  const speech = { order: [2, 1, 12, 4, 3], index: 3 }
  assert.equal(roomSpeaker({ roomStatus: 'playing', currentPhase: 'day_speech', speech }), 4)
  assert.equal(roomSpeaker({ roomStatus: 'playing', currentPhase: 'sheriff_speech', speech }), 4)
  assert.equal(roomSpeaker({ roomStatus: 'playing', currentPhase: 'day_speech', speech: { order: [2], index: 1 } }), 0, '都说完了')
  assert.equal(roomSpeaker({ roomStatus: 'playing', currentPhase: 'exile_vote', speech }), 0, '投票时没人发言')
  assert.equal(roomSpeaker({ roomStatus: 'playing', currentPhase: 'skill_pending', currentPending: { kind: 'last_words', seatNo: 7 } }), 7, '留遗言也算')
  assert.equal(roomSpeaker({ roomStatus: 'playing', currentPhase: 'skill_pending', currentPending: null }), 0)
  assert.equal(roomSpeaker(null), 0)
})

test('theSaverWaitsForAPauseThenSavesOnce', async () => {
  // 每次改动先改画面；0.8 秒内没有新改动再整份保存一次；离开时把没存的存掉
  const saved = []
  const states = []
  let timerFn = null
  const saver = createNoteSaver({
    save: async (note) => { saved.push(note.n) },
    onState: (state) => states.push(state),
    setTimer: (fn) => { timerFn = fn; return 1 },
    clearTimer: () => { timerFn = null },
  })
  saver.touch({ n: 1 })
  saver.touch({ n: 2 })
  assert.deepEqual(saved, [], '还在等')
  await timerFn()
  assert.deepEqual(saved, [2], '只存最后一份')
  assert.deepEqual(states, ['saving', 'saved'])
  saver.touch({ n: 3 })
  await saver.flush()
  assert.deepEqual(saved, [2, 3], '离开时补存')
  await saver.flush()
  assert.deepEqual(saved, [2, 3], '没有新改动不重复存')
})

test('aFailedSaveIsRetriedOnTheNextFlush', async () => {
  const saved = []
  const states = []
  let fail = true
  const saver = createNoteSaver({
    save: async (note) => { if (fail) throw new Error('offline'); saved.push(note.n) },
    onState: (state) => states.push(state),
    setTimer: () => 1,
    clearTimer: () => {},
  })
  saver.touch({ n: 1 })
  await saver.flush()
  assert.deepEqual(states, ['saving', 'failed'])
  fail = false
  await saver.flush()
  assert.deepEqual(saved, [1])
  assert.equal(states[states.length - 1], 'saved')
})
