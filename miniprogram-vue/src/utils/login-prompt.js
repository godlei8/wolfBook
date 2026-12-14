// 用到要登录的功能时弹的那个窗：说清楚为什么要登录，「去登录」带到「我的」。纯函数，有单测（tests/login-prompt.test.mjs）。
const REASONS = {
  assistant: '登录后才能用规则速查，问过的会话会存在你的账号里。',
  create_room: '登录后才能建房当法官，房间会记在你的账号下。',
  join_room: '登录后才能进房入座，登录完会自动回到这个房间。',
}

export function loginPrompt(feature) {
  return {
    title: '需要先登录',
    content: REASONS[feature] || '这个功能要先登录才能用。',
    confirmText: '去登录',
    cancelText: '先不用',
  }
}
