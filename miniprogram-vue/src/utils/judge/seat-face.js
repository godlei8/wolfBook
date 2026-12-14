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
