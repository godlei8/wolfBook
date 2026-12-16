// 对局笔记圆桌的排位（纯函数，有单测）：量出桌面的宽高（px），算每个座位、中间月亮和连线放在哪。
// 座位按号码顺时针围成一个椭圆，1 号在右上；房间里座位是头像，号码牌挂在下面，底下多留一点。

/**
 * @param {number} W 桌面宽（px）
 * @param {number} H 桌面高（px）
 * @param {number} count 人数
 * @param {{ room?: boolean }} options
 */
export function tableLayout(W, H, count, { room = false } = {}) {
  if (!(W > 0 && H > 0 && count > 0)) return null
  let T = H < 330 ? 44 : H < 390 ? 49 : 54
  // 人多时座位跟着变小：挨着的两位最近的那一对也不叠在一起
  let ring = ringOf(W, H, T, room)
  while (T > 20 && closest(ring, W / 2, count) < T) {
    T -= 1
    ring = ringOf(W, H, T, room)
  }
  const { rx, ry, cy } = ring
  const cx = W / 2
  const seats = place(ring, cx, count)
  const moon = Math.max(60, Math.min(132, 2 * ry - T - 44, 2 * rx - T - 70))
  return { seat: T, rx: round(rx), ry: round(ry), cx: round(cx), cy: round(cy), moon: round(moon), seats }
}

/** 从 a 号连到 b 号的一条线（从座位边上出发、到对方座位前停下，留出箭头的位置）；太近画不下时为 null。 */
export function lineBox(layout, a, b, thin = false) {
  const from = layout?.seats?.[a]
  const to = layout?.seats?.[b]
  if (!from || !to) return null
  const dx = to[0] - from[0]
  const dy = to[1] - from[1]
  const len = Math.hypot(dx, dy)
  const r = layout.seat / 2 + 2
  const width = len - r * 2 - 10
  if (!(width >= 4)) return null
  return {
    left: round(from[0] + (dx / len) * r),
    top: round(from[1] + (dy / len) * r - (thin ? 1 : 1.5)),
    width: round(width),
    angle: round(Math.atan2(dy, dx), 4),
  }
}

/** 正在发言的人：月亮上方那根指针转向他（弧度，0 是正上方）。 */
export function handAngle(layout, no) {
  const at = layout?.seats?.[no]
  if (!at) return 0
  return round(Math.atan2(at[0] - layout.cx, layout.cy - at[1]), 4)
}

function ringOf(W, H, T, room) {
  const top = T / 2 + 10
  const bot = T / 2 + (room ? 27 : 22)
  const ry = (H - top - bot) / 2
  return { ry, cy: top + ry, rx: Math.min(W / 2 - T / 2 - 18, ry * 1.25 + 20) }
}

function place({ rx, ry, cy }, cx, count) {
  const seats = {}
  for (let no = 1; no <= count; no += 1) {
    const a = (no / count) * Math.PI * 2
    seats[no] = [round(cx + rx * Math.sin(a)), round(cy - ry * Math.cos(a))]
  }
  return seats
}

// 挨着的两个座位中心最近的距离
function closest(ring, cx, count) {
  const seats = place(ring, cx, count)
  let min = Infinity
  for (let no = 1; no <= count; no += 1) {
    const [x1, y1] = seats[no]
    const [x2, y2] = seats[(no % count) + 1]
    min = Math.min(min, Math.hypot(x2 - x1, y2 - y1))
  }
  return min
}

function round(value, digits = 1) {
  const k = 10 ** digits
  return Math.round(value * k) / k
}
