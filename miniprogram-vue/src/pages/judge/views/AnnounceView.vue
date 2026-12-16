<script setup>
// 天亮公布死讯；有警长时警长本人选发言顺序（警左 / 警右，有人出局再加死左 / 死右）。
// 有警长时警长限时选发言顺序（没选系统随机），到点系统自动开始发言；没警长停 5 秒；警上自爆那天自动天黑。
// 法官的「开始发言」在房间页底部的操作栏。
import { computed } from 'vue'
import { countdown, phaseTitle } from '../../../utils/judge/room-view.js'
import { announcePanel } from '../../../utils/judge/sheriff.js'
import { gameAreaStyle, stageLayout } from '../../../utils/judge/stage.js'
import { useStageFit } from '../../../utils/judge/stage-fit.js'
import { seatFaces, seatLine } from '../../../utils/judge/seat-face.js'

const props = defineProps({
  snapshot: { type: Object, required: true },
  busy: { type: Boolean, default: false },
  now: { type: Number, default: () => Date.now() },
  // 房间页记住的牌桌高度（rpx）和底部有没有固定操作栏
  stageHeight: { type: Number, default: 0 },
  bar: { type: Boolean, default: false },
})
const emit = defineEmits(['act', 'fit'])

const layout = computed(() => stageLayout(props.snapshot, 'announce', { stageHeight: props.stageHeight }))
const panel = computed(() => announcePanel(props.snapshot, props.now))
const title = computed(() => phaseTitle(props.snapshot))
// 到点开始发言 / 天黑：只放倒计时，不写一句话解释
const clock = computed(() => countdown(props.snapshot.phaseDeadline, props.now, props.snapshot.paused))
const deadPlayers = computed(() => (props.snapshot.players || []).filter((player) => panel.value.deaths.includes(player.seatNo)))
useStageFit(props, emit, () => layout.value.cardHeight)

// 座位头像（头像 + 号码），能用头像的地方不只写数字
function faces(seats) {
  return seatFaces(props.snapshot, seats)
}

// 带座位号的一句话拆成文字和头像（seat-face.js 的 seatLine），不只写数字
function line(text) {
  return seatLine(props.snapshot, text)
}

function seatClass(seat) {
  return { 'nt-seat--dim': seat.dim && !seat.dead, 'nt-seat--gone': seat.dim && seat.dead, 'nt-seat--on': seat.selected, 'nt-seat--speaking': seat.speaking, 'nt-seat--out': seat.out, 'nt-seat--target': seat.target }
}

function tapSeat(seat) {
  if (props.snapshot.judgeViewer) {
    emit('act', { kind: 'judgeSeat', seatNo: seat.seatNo })
    return
  }
}

function choose(option) {
  if (props.busy) return
  emit('act', { kind: 'sheriff', payload: { speechOrder: option.value } })
}
</script>

<template>
  <view class="nt-game">
    <view class="nt-stage nt-stage--bleed">
      <!-- 场景图铺满整个牌桌（左右到屏幕边），座位和中间的内容浮在上面 -->
      <view class="nt-backdrop">
        <image class="nt-backdrop__img nt-backdrop__img--scene" src="/static/scenes/square.webp" mode="aspectFill" webp />
        <view class="nt-backdrop__shade" />
      </view>
      <view v-for="side in layout.sides" :key="side.key" class="nt-stage__col" :class="`nt-stage__col--${side.key}`" :style="{ gap: `${layout.gap}rpx` }">
        <view
          v-for="seat in side.seats"
          :key="seat.seatNo"
          class="nt-seat"
          :class="seatClass(seat)"
          :style="{ width: `${layout.size}rpx`, height: `${layout.size}rpx` }"
          @tap="tapSeat(seat)"
        >
          <view class="nt-token nt-seat__token" :class="{ 'nt-token--dead': seat.dead }">
            <image v-if="seat.avatar" class="nt-token__img" :src="seat.avatar" mode="aspectFill" />
            <view v-else class="nt-token__text nt-seat__text">{{ seat.initial }}</view>
          </view>
          <text class="nt-seat__no">{{ seat.seatNo }}</text>
          <text v-if="seat.fate" class="nt-seat__fate">{{ seat.fate }}</text>
          <text v-if="seat.role" class="nt-seat__role" :style="{ backgroundColor: seat.roleColor }">{{ seat.role }}</text>
          <text v-if="seat.tag" class="nt-seat__tag" :class="seat.tagKind ? `nt-seat__tag--${seat.tagKind}` : ''">{{ seat.tag }}</text>
          <text v-if="seat.count" class="nt-seat__count" :class="`nt-seat__count--${seat.countKind}`">{{ seat.count }}</text>
          <text v-if="seat.sheriff" class="nt-seat__sheriff">★</text>
        </view>
      </view>

      <view class="nt-stage__center" :style="{ height: `${layout.cardHeight}rpx` }">
        <view class="nt-scene__body">
          <text class="nt-scene__icon">☀</text>
          <text class="nt-scene__title">{{ panel.headline }}</text>
          <view v-if="deadPlayers.length" class="ja-dead">
            <view v-for="player in deadPlayers" :key="player.seatNo" class="ja-dead__item">
              <view class="nt-token nt-token--dead ja-token">
                <image v-if="player.avatar" class="nt-token__img" :src="player.avatar" mode="aspectFill" />
                <view v-else class="nt-token__text">{{ (player.nickname || '').slice(0, 1) }}</view>
              </view>
              <text class="ja-dead__name">{{ player.seatNo }} 号</text>
            </view>
          </view>
        </view>
      </view>
    </view>

    <view class="nt-game__head">
      <block v-for="heading in [title]" :key="heading"><text class="nt-game__title serif nt-anim-reveal">{{ heading }}</text></block>
      <text v-if="snapshot.phaseDeadline" class="nt-game__clock" :class="{ 'nt-game__clock--warn': clock.warn }">{{ clock.text }}</text>
    </view>

    <view class="nt-gutter nt-game__area" :style="gameAreaStyle(bar)">
      <view class="nt-panel nt-game__panel">
        <!-- 「天亮了」在标题行、昨夜出局的人在中间（头像）；面板分行写警长和发言方向，不放后端那句原话 -->
        <view v-if="panel.sheriffSeat" class="ja-row">
          <text class="ja-row__label">警长</text>
          <block v-for="face in faces([panel.sheriffSeat])" :key="face.seatNo"><view class="nt-face nt-face--lg" :class="{ 'nt-face--dead': face.dead }"><view class="nt-token nt-face__token"><image v-if="face.avatar" class="nt-token__img" :src="face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ face.initial }}</view></view><text class="nt-face__no">{{ face.seatNo }}</text></view></block>
        </view>
        <view v-if="panel.sheriffSeat && !snapshot.nightNext" class="ja-row">
          <text class="ja-row__label">发言</text>
          <text v-if="panel.orderLabel" class="ja-row__value serif">{{ panel.orderLabel }}</text>
          <text v-else class="ja-row__wait">{{ panel.chosenOrderText }}</text>
        </view>
        <view v-if="panel.canChooseOrder" class="ja-order">
          <view hover-class="nt-btn--down" :hover-stay-time="70"
            v-for="option in panel.orderOptions"
            :key="option.value"
            class="nt-btn ja-order__button"
            :class="[panel.chosenOrder === option.value ? 'nt-btn--gold' : 'nt-btn--ghost', { 'nt-btn--disabled': busy }]"
            @tap="choose(option)"
          >{{ option.label }}</view>
        </view>
        <view v-if="panel.note" class="nt-line nt-game__hint"><block v-for="part in line(panel.note)" :key="part.key"><view v-if="part.face" class="nt-face"><view class="nt-token nt-face__token"><image v-if="part.face.avatar" class="nt-token__img" :src="part.face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ part.face.initial }}</view></view><text class="nt-face__no">{{ part.face.seatNo }}</text></view><text v-else class="nt-line__text">{{ part.text }}</text></block></view>
      </view>
    </view>
  </view>
</template>

<style scoped lang="scss">
.ja-dead {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 24rpx;
}

.ja-dead__item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
}

.ja-token {
  width: 96rpx;
  height: 96rpx;
}

.ja-dead__name {
  font-size: 24rpx;
  color: var(--text-2);
}

.ja-next {
  margin-top: auto;
  color: var(--moon);
}

.ja-order {
  margin-top: 16rpx;
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
}

.ja-order__button {
  width: calc(50% - 8rpx);
  box-sizing: border-box;
}
.ja-row {
  display: flex;
  align-items: center;
  gap: 24rpx;
  min-height: 64rpx;
}

.ja-row__label {
  width: 72rpx;
  flex-shrink: 0;
  font-size: 24rpx;
  color: var(--text-3);
}

.ja-row__value {
  font-size: 44rpx;
  font-weight: 900;
  color: var(--gold);
}

.ja-row__wait {
  font-size: 24rpx;
  line-height: 1.5;
  color: var(--text-2);
}
</style>
