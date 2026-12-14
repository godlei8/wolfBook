import test from 'node:test'
import assert from 'node:assert/strict'
import { createImageFade, enterDelay, tickValue, TICK_MS } from '../src/utils/motion.js'

// 票型公布时票数从 0 跳到最终值（所有手机同一条曲线）。警长 1.5 票，所以按半票一档走。

test('theTickerStartsAtZeroAndLandsExactlyOnTheCount', () => {
  assert.equal(tickValue(3, 0), 0)
  assert.equal(tickValue(3, TICK_MS), 3)
  assert.equal(tickValue(3, TICK_MS * 5), 3, '过了时长停在最终值')
  assert.equal(tickValue(4.5, TICK_MS), 4.5, '带警长半票也落在准数上')
})

test('theTickerClimbsInHalfVoteStepsAndNeverGoesBack', () => {
  let last = 0
  for (let ms = 0; ms <= TICK_MS; ms += 20) {
    const value = tickValue(5.5, ms)
    assert.equal(value * 2, Math.round(value * 2), `${ms}ms 时 ${value} 不是半票的整数倍`)
    assert.ok(value >= last, '只往上走')
    assert.ok(value <= 5.5)
    last = value
  }
})

test('zeroOrBadCountsJustShowTheValue', () => {
  assert.equal(tickValue(0, 100), 0)
  assert.equal(tickValue(undefined, 100), 0)
  assert.equal(tickValue(2, -5), 0)
})

test('listItemsEnterOneAfterAnotherButTheTailDoesNotWait', () => {
  assert.equal(enterDelay(0), '0ms')
  assert.equal(enterDelay(1), '50ms')
  assert.equal(enterDelay(50), enterDelay(8), '长列表后面的不再越等越久')
})

test('anImageFadesInOnceItHasLoadedOrFailed', () => {
  const fade = createImageFade()
  assert.equal(Boolean(fade.loaded['a.png']), false)
  fade.mark('a.png')
  assert.equal(fade.loaded['a.png'], true)
  fade.mark('')
  assert.deepEqual(Object.keys(fade.loaded), ['a.png'], '空地址不记')
})
