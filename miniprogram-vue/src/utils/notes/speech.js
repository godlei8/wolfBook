// 法官房间里，笔记跟着房间走（纯函数，有单测）：现在谁在发言、房间走到了笔记圆桌的哪一步。只读全场都看得到的字段（零场外）。
const SPEECH_PHASES = ['day_speech', 'sheriff_speech']
const BEFORE_DAWN = ['night_action', 'sheriff_signup', 'sheriff_speech', 'sheriff_vote', 'sheriff_pk']

/** 房间里现在谁在说话：白天发言、警上发言（含 PK 发言）的当前发言人，或者正在留遗言的人。 */
export function roomSpeaker(snapshot) {
  if (!snapshot || snapshot.roomStatus !== 'playing') return 0
  if (snapshot.currentPhase === 'skill_pending') {
    return snapshot.currentPending?.kind === 'last_words' ? snapshot.currentPending.seatNo || 0 : 0
  }
  if (!SPEECH_PHASES.includes(snapshot.currentPhase)) return 0
  const order = snapshot.speech?.order || []
  return order[snapshot.speech?.index] || 0
}

/**
 * 房间现在对应笔记圆桌的哪一步：上警报名 / 警上发言 / 白天发言 / PK 发言 / 遗言 → 发言；警长投票 → 警长；天亮 → 昨夜；
 * 放逐投票 / 票型公布 → 投票；夜里 → 盘狼（night，夜里每一步 key 都不同）。出局技能、移交警徽这些返回 null，笔记不动。
 * beforeDawn：昨夜的死讯还没公布（夜里和警长竞选时）。
 */
export function roomStage(snapshot) {
  if (!snapshot || snapshot.roomStatus !== 'playing') return null
  const phase = snapshot.currentPhase
  const day = Number(snapshot.currentDay) || 1
  const base = { day, speaker: 0, night: false, beforeDawn: BEFORE_DAWN.includes(phase) }
  const at = (stage, label, extra = {}) => {
    const out = { ...base, stage, label, ...extra }
    return { ...out, key: `${day}:${phase}:${out.stage}:${out.speaker}:${extra.step ?? ''}` }
  }
  const speaker = roomSpeaker(snapshot)
  if (phase === 'night_action') return at('pan', '天黑', { night: true, step: snapshot.currentStep?.index ?? 0 })
  if (phase === 'sheriff_signup') return at('say', '上警报名')
  if (phase === 'sheriff_speech') return at('say', snapshot.speech?.pk ? '警长 PK 发言' : '警上发言', { speaker })
  if (phase === 'sheriff_vote' || phase === 'sheriff_pk') return at('el', '警长投票')
  if (phase === 'day_announce') return at('night', '天亮了')
  if (phase === 'day_speech') return at('say', snapshot.speech?.pk ? 'PK 发言' : '发言', { speaker })
  if (phase === 'exile_vote' || phase === 'vote_pk') return at('vote', '放逐投票')
  if (phase === 'vote_result') return at('vote', '票型公布')
  if (phase === 'skill_pending' && speaker) return at('say', '遗言', { speaker })
  return null
}
