// 座位的头像（纯函数，有单测）：牌桌下面的面板、中间卡片里能用头像的地方都用头像 + 号码，不只写数字。
// 只用快照里全场都有的公开字段（头像、昵称、是否出局）。

/** 一个座位的头像：{ seatNo, avatar, initial, dead }；没头像时 initial 是昵称第一个字，没昵称用号码。 */
export function seatFace(snapshot, seatNo) {
  if (!seatNo) return null
  const player = (snapshot?.players || []).find((item) => item?.seatNo === seatNo) || null
  return {
    seatNo,
    avatar: player?.avatar || '',
    initial: (player?.nickname || String(seatNo)).slice(0, 1),
    dead: player?.alive === false,
  }
}

/** 一串座位的头像，跳过空的。 */
export function seatFaces(snapshot, seats) {
  return (seats || []).map((seat) => seatFace(snapshot, seat)).filter(Boolean)
}

const SEATS_IN_TEXT = /(\d+(?:\s*、\s*\d+)*)\s*号/g

/**
 * 一句带座位号的话拆成文字和头像，画面上不只写数字：「1号发动技能，带走了4号」→ [1 号头像]「发动技能，带走了」[4 号头像]。
 * 头像自带号码，「号」字不再写；「3、5 号」是两个头像。不是这一局座位的数字（天数、票数、秒数）照原样留在文字里。
 * 返回 [{ key, text } | { key, face }]，所有板子、所有阶段的句子都走这一个函数。
 */
export function seatLine(snapshot, text) {
  const source = typeof text === 'string' ? text : ''
  const seats = new Set((snapshot?.players || []).map((player) => player?.seatNo).filter(Boolean))
  const parts = []
  const say = (piece) => {
    const clean = piece.trim()
    if (!clean) return
    const last = parts[parts.length - 1]
    if (last && last.text !== undefined) last.text += clean
    else parts.push({ key: `t${parts.length}`, text: clean })
  }
  let from = 0
  for (const match of source.matchAll(SEATS_IN_TEXT)) {
    const numbers = match[1].split('、').map((item) => Number(item.trim()))
    if (!numbers.every((seat) => seats.has(seat))) continue
    say(source.slice(from, match.index))
    for (const seat of numbers) parts.push({ key: `s${parts.length}`, face: seatFace(snapshot, seat) })
    from = match.index + match[0].length
  }
  say(source.slice(from))
  return parts
}
