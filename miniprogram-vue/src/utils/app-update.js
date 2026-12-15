// 发了新版本后让手机马上用上：微信默认冷启动时才在后台下载新版本、下一次冷启动才换，
// 所以下载好就问一句，点「重启」立刻换。wxApi 传 wx（测试里传假的），ask 是弹窗函数。
export function watchForUpdate(wxApi, ask) {
  const manager = wxApi && typeof wxApi.getUpdateManager === 'function' ? wxApi.getUpdateManager() : null
  if (!manager) return false
  manager.onUpdateReady(() => {
    ask({
      title: '新版本已准备好',
      content: '重启后就是新版本。',
      confirmText: '重启',
      cancelText: '稍后',
      success: (res) => {
        if (res && res.confirm) manager.applyUpdate()
      },
    })
  })
  return true
}

const ENV_NAMES = { develop: '开发版', trial: '体验版' }

// 「我的 → 关于与致谢」里显示的版本（wx.getAccountInfoSync() 的结果）：线上版有版本号，开发版 / 体验版没有，写名字
export function versionLabel(accountInfo) {
  const mp = accountInfo && accountInfo.miniProgram
  if (!mp) return ''
  if (mp.version) return `版本 ${mp.version}`
  return ENV_NAMES[mp.envVersion] || ''
}
