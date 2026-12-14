import test from 'node:test'
import assert from 'node:assert/strict'
import { loginPrompt } from '../src/utils/login-prompt.js'

// 用户给定：用到要登录的功能时，弹一个窗说为什么要登录，「去登录」直接带到「我的」登录，不是一闪而过的提示。

test('eachFeatureSaysWhyItNeedsLogin', () => {
  assert.match(loginPrompt('assistant').content, /规则速查/)
  assert.match(loginPrompt('create_room').content, /建房/)
  assert.match(loginPrompt('join_room').content, /进房|入座/)
  assert.match(loginPrompt('join_room').content, /回到这个房间/, '登录完会自动回到房间，要说出来')
})

test('theDialogOffersGoToLoginOrNotNow', () => {
  const prompt = loginPrompt('assistant')
  assert.equal(prompt.title, '需要先登录')
  assert.equal(prompt.confirmText, '去登录')
  assert.equal(prompt.cancelText, '先不用')
})

test('anUnknownFeatureStillGetsAPlainReason', () => {
  const prompt = loginPrompt('something_new')
  assert.equal(prompt.confirmText, '去登录')
  assert.ok(prompt.content.length > 0)
})
