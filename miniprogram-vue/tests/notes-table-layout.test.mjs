import test from 'node:test'
import assert from 'node:assert/strict'
import { handAngle, lineBox, tableLayout } from '../src/utils/notes/table-layout.js'

const inside = (layout, W, H) => Object.values(layout.seats).every(([x, y]) =>
  x - layout.seat / 2 >= 0 && x + layout.seat / 2 <= W && y - layout.seat / 2 >= 0 && y + layout.seat / 2 <= H)

test('twelveSeatsFitOnSmallAndLargePhones', () => {
  // 375×603（小屏去掉顶栏和底下按钮后的桌面）到 390×844
  for (const [W, H] of [[375, 300], [375, 360], [390, 420], [390, 520]]) {
    for (const room of [false, true]) {
      const layout = tableLayout(W, H, 12, { room })
      assert.ok(inside(layout, W, H), `${W}×${H} ${room ? '房间' : '面杀'} 座位都在桌面里`)
      assert.ok(layout.seat >= 42, '座位最小 42px，手指点得到')
      assert.ok(layout.moon >= 60 && layout.moon <= 132)
    }
  }
})

test('seatsGoClockwiseWithTwelveAtTheTop', () => {
  const layout = tableLayout(390, 420, 12)
  const [x12, y12] = layout.seats[12]
  const [x3] = layout.seats[3]
  const [x9] = layout.seats[9]
  assert.equal(x12, layout.cx, '最后一号在正上方')
  assert.ok(y12 < layout.cy)
  assert.ok(x3 > layout.cx && x9 < layout.cx, '3 号在右边、9 号在左边')
})

test('roomSeatsAreAsBigAsFaceToFaceNowThatNicknamesAreGone', () => {
  // 房间里座位下面不再写昵称，座位不用为它缩小
  for (const [W, H] of [[375, 300], [390, 420]]) {
    assert.equal(tableLayout(W, H, 12, { room: true }).seat, tableLayout(W, H, 12).seat)
  }
})

test('linesStartAtTheSeatEdgeAndPointTheRightWay', () => {
  const layout = tableLayout(390, 420, 12)
  const box = lineBox(layout, 9, 3)
  assert.ok(Math.abs(box.angle) < 0.01, '9 号连 3 号是朝右的一条横线')
  assert.ok(box.width > 100)
  assert.equal(lineBox(layout, 1, 1), null, '连自己画不出来')
  assert.equal(lineBox(layout, 1, 99), null)
  assert.ok(Math.abs(handAngle(layout, 3) - Math.PI / 2) < 0.01, '指针转向右边的 3 号')
  assert.equal(tableLayout(0, 400, 12), null, '还没量到大小时不排')
})

test('aBigTableShrinksTheSeatsSoNeighboursDoNotOverlap', () => {
  for (const count of [13, 15, 20]) {
    for (const [W, H] of [[375, 255], [390, 420]]) {
      const L = tableLayout(W, H, count)
      for (let no = 1; no <= count; no += 1) {
        const [x1, y1] = L.seats[no]
        const [x2, y2] = L.seats[(no % count) + 1]
        assert.ok(Math.hypot(x2 - x1, y2 - y1) >= L.seat, `${count} 人 ${W}×${H}：${no} 号和下一位挨着不叠`)
      }
      assert.ok(L.seat >= 20, `${count} 人座位还点得到`)
    }
  }
  assert.equal(tableLayout(375, 255, 12).seat, 44, '12 人不变')
})

