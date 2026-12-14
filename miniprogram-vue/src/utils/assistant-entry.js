import storage from '../services/storage'
import { askLogin } from './auth'

/**
 * 打开规则速查（问问）。原型里没有悬浮球，入口是首页搜索框的「问问」和各详情页的问题条。
 * question 会预填到输入框并直接发出去。
 */
export function openAssistant(scene = 'general', pageContext = {}, question = '') {
  if (!storage.getAuthToken()) {
    askLogin('assistant')
    return
  }
  const context = encodeURIComponent(JSON.stringify(pageContext || {}))
  const ask = question ? `&question=${encodeURIComponent(question)}` : ''
  uni.navigateTo({ url: `/pages/assistant/chat?scene=${encodeURIComponent(scene)}&context=${context}${ask}` })
}
