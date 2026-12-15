import test from 'node:test'
import assert from 'node:assert/strict'
import { versionLabel, watchForUpdate } from '../src/utils/app-update.js'

function fakeManager() {
  const manager = { applied: 0, ready: null }
  manager.onUpdateReady = (callback) => { manager.ready = callback }
  manager.applyUpdate = () => { manager.applied += 1 }
  return manager
}

test('新版本下载好后问一句，点重启才换', () => {
  const manager = fakeManager()
  const asked = []
  assert.equal(watchForUpdate({ getUpdateManager: () => manager }, (options) => asked.push(options)), true)
  assert.equal(asked.length, 0)
  manager.ready()
  assert.equal(asked.length, 1)
  assert.equal(asked[0].confirmText, '重启')
  asked[0].success({ confirm: false })
  assert.equal(manager.applied, 0)
  asked[0].success({ confirm: true })
  assert.equal(manager.applied, 1)
})

test('没有更新管理器（H5、旧基础库）就什么都不做', () => {
  assert.equal(watchForUpdate({}, () => {}), false)
  assert.equal(watchForUpdate(null, () => {}), false)
})

test('「我的」里显示的版本：线上版写版本号，开发版 / 体验版写名字', () => {
  assert.equal(versionLabel({ miniProgram: { envVersion: 'release', version: '2.0.9' } }), '版本 2.0.9')
  assert.equal(versionLabel({ miniProgram: { envVersion: 'trial', version: '' } }), '体验版')
  assert.equal(versionLabel({ miniProgram: { envVersion: 'develop', version: '' } }), '开发版')
  assert.equal(versionLabel(null), '')
})
