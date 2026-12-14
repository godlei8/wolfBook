import storage from '../services/storage'
import { showModal } from './dialog.js'
import { loginPrompt } from './login-prompt.js'

const USER_TAB_URL = '/pages/user/index'

export function getAuthToken() {
  return storage.getAuthToken() || ''
}

export function hasAuthToken() {
  return !!getAuthToken()
}

export function goToUserTab(delay = 0) {
  const open = () => {
    uni.switchTab({ url: USER_TAB_URL })
  }

  if (delay > 0) {
    setTimeout(open, delay)
    return
  }

  open()
}

// 用到要登录的功能时弹窗说明为什么要登录，「去登录」带到「我的」。页面里要放 NtDialogHost。
export function askLogin(feature, { onCancel } = {}) {
  showModal({
    ...loginPrompt(feature),
    success: (res) => {
      if (res.confirm) goToUserTab()
      else onCancel?.()
    },
  })
}

export function requireAuth(options = {}) {
  const {
    title = '请先登录',
    redirect = false,
    delay = 0,
  } = options

  if (hasAuthToken()) {
    return true
  }

  if (title) {
    uni.showToast({ title, icon: 'none' })
  }

  if (redirect) {
    goToUserTab(delay)
  }

  return false
}
