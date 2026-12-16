<script setup>
// 白天发言：中间是当前发言人，两侧座位亮出发言的人；下面只提示警左 / 警右（不列整个顺序）和这一位的倒计时（到点只提示，不强制换人），
// 发言者本人有「结束发言」，到点自动换下一位。法官的「跳过发言」在房间页底部的操作栏。
import { computed } from 'vue'
import { countdown, phaseTitle } from '../../../utils/judge/room-view.js'
import { dayNews, speechPanel } from '../../../utils/judge/day.js'
import { judgeRecap } from '../../../utils/judge/judge-desk.js'
import { gameAreaStyle, stageLayout } from '../../../utils/judge/stage.js'
import { useStageFit } from '../../../utils/judge/stage-fit.js'
import { seatFaces, seatLine } from '../../../utils/judge/seat-face.js'

const props = defineProps({
  snapshot: { type: Object, required: true },
  now: { type: Number, required: true },
  busy: { type: Boolean, default: false },
  // 房间页记住的牌桌高度（rpx）和底部有没有固定操作栏
  stageHeight: { type: Number, default: 0 },
  bar: { type: Boolean, default: false },
})
const emit = defineEmits(['act', 'fit'])
// 法官：昨晚发生了什么（只有法官看得到）
const recap = computed(() => judgeRecap(props.snapshot))

const layout = computed(() => stageLayout(props.snapshot, 'speech', { stageHeight: props.stageHeight }))
const panel = computed(() => speechPanel(props.snapshot))
const news = computed(() => dayNews(props.snapshot))
const title = computed(() => phaseTitle(props.snapshot))
const clock = computed(() => countdown(props.snapshot.phaseDeadline, props.now, props.snapshot.paused))
const speaker = computed(() => (props.snapshot.players || []).find((player) => player.seatNo && player.seatNo === panel.value.speakerSeat) || null)
const overtime = computed(() => Boolean(props.snapshot.phaseDeadline) && clock.value.seconds === 0 && !props.snapshot.paused)
const nextSeat = computed(() => panel.value.nextSeat)
// 下一个就轮到我：底下那句用金色
const soon = computed(() => Boolean(nextSeat.value) && nextSeat.value === props.snapshot.selfPlayer?.seatNo)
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

function endSpeech() {
  if (props.busy) return
  emit('act', { kind: 'advance', payload: { action: 'next_speaker' } })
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
          <block v-if="speaker">
            <text class="nt-scene__kicker">正在发言</text>
            <view class="nt-token nt-scene__avatar">
              <image v-if="speaker.avatar" class="nt-token__img" :src="speaker.avatar" mode="aspectFill" />
              <view v-else class="nt-token__text nt-scene__avatar-text">{{ (speaker.nickname || '').slice(0, 1) }}</view>
            </view>
            <text class="nt-scene__title">{{ speaker.seatNo }} 号</text>
            <text class="nt-scene__text">{{ speaker.nickname }}</text>
            <text v-if="overtime" class="js-over">时间到了，请尽快结束</text>
            <view v-else-if="nextSeat" class="nt-scene__row"><text class="nt-scene__text">下一位</text><block v-for="face in faces([nextSeat])" :key="face.seatNo"><view class="nt-face" :class="{ 'nt-face--dead': face.dead }"><view class="nt-token nt-face__token"><image v-if="face.avatar" class="nt-token__img" :src="face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ face.initial }}</view></view><text class="nt-face__no">{{ face.seatNo }}</text></view></block></view>
          </block>
          <block v-else>
            <text class="nt-scene__icon">☀</text>
            <text class="nt-scene__title">等待开始发言</text>
          </block>
        </view>
      </view>
    </view>

    <view class="nt-game__head">
      <block v-for="heading in [title]" :key="heading"><text class="nt-game__title serif nt-anim-reveal">{{ heading }}</text></block>
      <text class="nt-game__clock" :class="{ 'nt-game__clock--warn': clock.seconds <= panel.warnAt && clock.text !== '暂停' }">{{ clock.text }}</text>
    </view>

    <view class="nt-gutter nt-game__area" :style="gameAreaStyle(bar)">
      <view class="nt-panel nt-game__panel">
        <view v-if="panel.directionText" class="js-direction">
          <text class="nt-game__label">发言</text>
          <view class="nt-line js-direction__text serif"><block v-for="part in line(panel.directionText)" :key="part.key"><view v-if="part.face" class="nt-face nt-face--lg"><view class="nt-token nt-face__token"><image v-if="part.face.avatar" class="nt-token__img" :src="part.face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ part.face.initial }}</view></view><text class="nt-face__no">{{ part.face.seatNo }}</text></view><text v-else class="nt-line__text">{{ part.text }}</text></block></view>
        </view>
        <view v-if="news" class="nt-line jv-news"><block v-for="part in line(news)" :key="part.key"><view v-if="part.face" class="nt-face"><view class="nt-token nt-face__token"><image v-if="part.face.avatar" class="nt-token__img" :src="part.face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ part.face.initial }}</view></view><text class="nt-face__no">{{ part.face.seatNo }}</text></view><text v-else class="nt-line__text">{{ part.text }}</text></block></view>
        <view v-if="recap" class="jd-recap">
          <text class="jd-recap__label">昨晚（只有你知道）</text>
          <view class="nt-line jd-recap__text"><block v-for="part in line(recap)" :key="part.key"><view v-if="part.face" class="nt-face"><view class="nt-token nt-face__token"><image v-if="part.face.avatar" class="nt-token__img" :src="part.face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ part.face.initial }}</view></view><text class="nt-face__no">{{ part.face.seatNo }}</text></view><text v-else class="nt-line__text">{{ part.text }}</text></block></view>
        </view>
        <!-- 面板底部：发言的人是「结束发言」，其他玩家是自己还要等几位，法官是操作提示 -->
        <view v-if="panel.isSpeaker" class="nt-game__buttons">
          <view hover-class="nt-btn--down" :hover-stay-time="70" class="nt-btn nt-btn--gold nt-game__button" :class="{ 'nt-btn--disabled': busy }" @tap="endSpeech">结束发言</view>
        </view>
        <text v-else-if="panel.waitText" class="js-wait" :class="{ 'js-wait--soon': soon }">{{ panel.waitText }}</text>
        <text v-if="snapshot.judgeViewer" class="jd-hint">座位左上角是发言顺序 · 点座位可以点杀</text>
      </view>
    </view>
  </view>
</template>

<style scoped lang="scss">
/* 今天白天的公开事件（决斗、自爆、开枪、殉情），遗言和接着发言时还看得到 */
.jv-news {
  margin-top: 14rpx;
  padding: 14rpx 20rpx;
  border-radius: 18rpx;
  background: var(--panel-sunk);
  font-size: 26rpx;
  line-height: 1.5;
  color: var(--text);
}
.jd-recap {
  margin-top: 16rpx;
  padding: 18rpx 22rpx;
  border-radius: 22rpx;
  background: var(--panel-sunk);
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.jd-recap__label {
  color: var(--text-4);
  font-size: 22rpx;
}

.jd-recap__text {
  color: var(--text-soft);
  font-size: 25rpx;
  line-height: 1.6;
}

.jd-hint {
  margin-top: auto;
  padding-top: 12rpx;
  color: var(--text-4);
  font-size: 22rpx;
}

.js-over {
  font-size: 26rpx;
  font-weight: 700;
  color: var(--camp-wolf);
}

/* 还没轮到的玩家：贴在面板底部一句，和发言的人的「结束发言」在同一个位置 */
.js-wait {
  margin-top: auto;
  padding: 20rpx 24rpx;
  border-radius: 18rpx;
  background: var(--panel-sunk);
  font-size: 28rpx;
  line-height: 1.4;
  text-align: center;
  color: var(--text-2);
}

.js-wait--soon {
  font-weight: 700;
  color: var(--gold);
}

.js-direction {
  display: flex;
  align-items: baseline;
  gap: 20rpx;
}

.js-direction__text {
  font-size: 44rpx;
  font-weight: 700;
  color: var(--gold);
}
</style>
