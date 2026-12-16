<script setup>
// 出局待办：当事人看到技能询问 / 开枪选人 / 移交警徽（点两侧座位选人）；其他人只看到「等待出局玩家确认」，
// 法官多一行是谁、什么待办。别人的座位上看不出是谁在处理（stageLayout 只给当事人可点的座位）。
// 遗言公开：所有人看到谁在留遗言和倒计时，本人「结束遗言」、法官「跳过」。
import { computed, ref, watch } from 'vue'
import { countdown, phaseTitle } from '../../../utils/judge/room-view.js'
import { pendingPanel } from '../../../utils/judge/pending.js'
import { dayNews } from '../../../utils/judge/day.js'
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

const selection = ref(0)
const pendingKey = computed(() => {
  const item = props.snapshot.pending || props.snapshot.currentPending
  return item ? `${item.kind}-${item.seatNo}` : ''
})
watch(pendingKey, () => {
  selection.value = 0
})

const layout = computed(() => stageLayout(props.snapshot, 'pending', { selection: selection.value, stageHeight: props.stageHeight }))
const panel = computed(() => pendingPanel(props.snapshot, selection.value))
const news = computed(() => dayNews(props.snapshot))
const title = computed(() => phaseTitle(props.snapshot))
const clock = computed(() => countdown(props.snapshot.pending?.deadline || props.snapshot.phaseDeadline, props.now, props.snapshot.paused))
const picked = computed(() => (panel.value.needsTarget && panel.value.targets.includes(selection.value) ? selection.value : 0))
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
  if (!seat.tappable) return
  selection.value = selection.value === seat.seatNo ? 0 : seat.seatNo
}

function tapButton(button) {
  if (button.disabled || props.busy) return
  emit('act', { kind: 'skill', decision: button.decision, targetSeatNo: button.target || null })
}
</script>

<template>
  <view class="nt-game">
    <view class="nt-stage nt-stage--bleed">
      <!-- 场景图铺满整个牌桌（左右到屏幕边），座位和中间的内容浮在上面 -->
      <view class="nt-backdrop">
        <image class="nt-backdrop__img nt-backdrop__img--scene" src="/static/scenes/moon.webp" mode="aspectFill" webp />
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
          <block v-if="panel.kind === 'waiting'">
            <text class="nt-scene__icon">☾</text>
            <text class="nt-scene__title">{{ panel.title }}</text>
            <view v-if="panel.detail" class="nt-line nt-line--center nt-scene__text"><block v-for="part in line(panel.detail)" :key="part.key"><view v-if="part.face" class="nt-face"><view class="nt-token nt-face__token"><image v-if="part.face.avatar" class="nt-token__img" :src="part.face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ part.face.initial }}</view></view><text class="nt-face__no">{{ part.face.seatNo }}</text></view><text v-else class="nt-line__text">{{ part.text }}</text></block></view>
          </block>
          <block v-else>
            <text class="nt-scene__kicker">{{ panel.kind === 'last_words' ? '遗言' : '出局' }}</text>
            <!-- 遗言是公开的：中间放留遗言的人的头像（灰色，已出局） -->
            <block v-if="panel.kind === 'last_words'">
              <block v-for="face in faces([snapshot.currentPending && snapshot.currentPending.seatNo])" :key="face.seatNo">
                <view class="nt-token nt-token--dead nt-scene__avatar">
                  <image v-if="face.avatar" class="nt-token__img" :src="face.avatar" mode="aspectFill" />
                  <view v-else class="nt-token__text nt-scene__avatar-text">{{ face.initial }}</view>
                </view>
              </block>
            </block>
            <text class="nt-scene__title">{{ panel.title }}</text>
            <block v-if="panel.needsTarget">
              <block v-if="picked"><block v-for="face in faces([picked])" :key="face.seatNo"><view class="nt-face nt-face--xl" :class="{ 'nt-face--dead': face.dead }"><view class="nt-token nt-face__token"><image v-if="face.avatar" class="nt-token__img" :src="face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ face.initial }}</view></view><text class="nt-face__no">{{ face.seatNo }}</text></view></block></block>
              <text v-else class="nt-scene__big">?</text>
              <text class="nt-scene__text">{{ picked ? '已选' : '点两侧的座位选人' }}</text>
            </block>
          </block>
        </view>
      </view>
    </view>

    <view class="nt-game__head">
      <block v-for="heading in [title]" :key="heading"><text class="nt-game__title serif nt-anim-reveal">{{ heading }}</text></block>
      <text class="nt-game__clock" :class="{ 'nt-game__clock--warn': clock.warn }">{{ clock.text }}</text>
    </view>

    <view class="nt-gutter nt-game__area" :style="gameAreaStyle(bar)">
      <view class="nt-panel nt-game__panel">
        <!-- 「等待出局玩家确认」「X 号留遗言」这类主句在中间卡片和标题行里已经有了，面板只放今天的公开事件和按钮；到点会怎样不解释（用户给定） -->
        <block v-if="panel.kind === 'waiting'">
          <view v-if="news" class="nt-line jv-news"><block v-for="part in line(news)" :key="part.key"><view v-if="part.face" class="nt-face"><view class="nt-token nt-face__token"><image v-if="part.face.avatar" class="nt-token__img" :src="part.face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ part.face.initial }}</view></view><text class="nt-face__no">{{ part.face.seatNo }}</text></view><text v-else class="nt-line__text">{{ part.text }}</text></block></view>
        </block>
        <block v-else>
          <view v-if="news" class="nt-line jv-news"><block v-for="part in line(news)" :key="part.key"><view v-if="part.face" class="nt-face"><view class="nt-token nt-face__token"><image v-if="part.face.avatar" class="nt-token__img" :src="part.face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ part.face.initial }}</view></view><text class="nt-face__no">{{ part.face.seatNo }}</text></view><text v-else class="nt-line__text">{{ part.text }}</text></block></view>
          <view class="nt-game__buttons">
            <view hover-class="nt-btn--down" :hover-stay-time="70"
              v-for="button in panel.buttons"
              :key="button.decision"
              class="nt-btn nt-game__button"
              :class="[button.decision === 'use' ? 'nt-btn--gold' : 'nt-btn--ghost', { 'nt-btn--disabled': button.disabled || busy }]"
              @tap="tapButton(button)"
            >{{ button.label }}</view>
          </view>
        </block>
      </view>
    </view>
  </view>
</template>

<style scoped lang="scss">
/* 今天白天的公开事件（决斗、自爆、开枪、殉情），遗言和接着发言时还看得到 */
.jv-news {
  padding: 14rpx 20rpx;
  border-radius: 18rpx;
  background: var(--panel-sunk);
  font-size: 26rpx;
  line-height: 1.5;
  color: var(--text);
}
</style>
