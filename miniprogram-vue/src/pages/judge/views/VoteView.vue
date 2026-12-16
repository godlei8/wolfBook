<script setup>
// 放逐投票 / PK 投票（点两侧的座位选人，进度只显示投了几人）和票型公布（座位上标票数，中间列出加权票数和投票人）。
// 到点或全员投完自动结算，票型公布停 10 秒自动继续；法官的「结算 / 继续」在房间页底部的操作栏。
import { computed, onUnmounted, ref, watch } from 'vue'
import { countdown, phaseTitle } from '../../../utils/judge/room-view.js'
import { voteResultPanel, votePanel } from '../../../utils/judge/day.js'
import { judgeVotePanel } from '../../../utils/judge/judge-desk.js'
import { gameAreaStyle, stageLayout } from '../../../utils/judge/stage.js'
import { useStageFit } from '../../../utils/judge/stage-fit.js'
import { seatFaces, seatLine } from '../../../utils/judge/seat-face.js'
import { enterDelay, tickValue, TICK_MS } from '../../../utils/motion.js'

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
watch(() => `${props.snapshot.currentDay}-${props.snapshot.currentPhase}`, () => {
  selection.value = 0
})

const result = computed(() => props.snapshot.currentPhase === 'vote_result')
const layout = computed(() => stageLayout(props.snapshot, result.value ? 'voteResult' : 'vote', { selection: selection.value, stageHeight: props.stageHeight }))
const panel = computed(() => votePanel(props.snapshot))
const outcome = computed(() => voteResultPanel(props.snapshot))
// 法官：实时票型（玩家只看到投了几个人）
const live = computed(() => judgeVotePanel(props.snapshot))
const title = computed(() => phaseTitle(props.snapshot))
const clock = computed(() => countdown(props.snapshot.phaseDeadline, props.now, props.snapshot.paused))
const info = computed(() => props.snapshot.dayInfo || {})
const picked = computed(() => (panel.value.canVote && panel.value.targets.includes(selection.value) ? selection.value : 0))
const verdict = computed(() => {
  const value = outcome.value
  if (value.revealedIdiot) return `${value.revealedIdiot} 号翻牌是白痴，免于出局`
  if (value.eliminatedSeat) return `${value.eliminatedSeat} 号被放逐`
  if (value.pkSeats.length) return `${value.pkSeats.join('、')} 号平票，进入 PK`
  return '没有人出局'
})
useStageFit(props, emit, () => layout.value.cardHeight)

// 座位头像（头像 + 号码），能用头像的地方不只写数字
function faces(seats) {
  return seatFaces(props.snapshot, seats)
}

// 带座位号的一句话拆成文字和头像（seat-face.js 的 seatLine），不只写数字
function line(text) {
  return seatLine(props.snapshot, text)
}

// 票型公布：明细里的票数从 0 跳到最终值（每次进票型公布放一遍）
const tickElapsed = ref(TICK_MS)
let tickTimer = null
let tickStart = 0
function stepTick() {
  tickElapsed.value = Date.now() - tickStart
  tickTimer = tickElapsed.value < TICK_MS ? setTimeout(stepTick, 40) : null
}
watch(() => (result.value ? `${props.snapshot.currentDay}-${outcome.value.tallies.length}` : ''), (key) => {
  clearTimeout(tickTimer)
  if (!key) return
  tickStart = Date.now()
  tickElapsed.value = 0
  tickTimer = setTimeout(stepTick, 40)
}, { immediate: true })
onUnmounted(() => clearTimeout(tickTimer))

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

function vote(targetSeatNo) {
  if (props.busy) return
  emit('act', { kind: 'vote', targetSeatNo })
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
          <block v-if="!result">
            <text class="nt-scene__kicker">{{ panel.stage === 'pk' ? 'PK 投票' : '放逐投票' }}</text>
            <text class="nt-scene__big">{{ info.votedCount || 0 }}/{{ info.voterCount || 0 }}</text>
            <text class="nt-scene__text">已投票</text>
            <view v-if="panel.canVote && picked" class="nt-scene__row"><text class="nt-scene__text">已选</text><block v-for="face in faces([picked])" :key="face.seatNo"><view class="nt-face" :class="{ 'nt-face--dead': face.dead }"><view class="nt-token nt-face__token"><image v-if="face.avatar" class="nt-token__img" :src="face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ face.initial }}</view></view><text class="nt-face__no">{{ face.seatNo }}</text></view></block></view>
            <text v-else-if="panel.canVote" class="nt-scene__text">点两侧的座位选人</text>
            <view v-else-if="panel.mine" class="nt-line nt-line--center nt-scene__text"><block v-for="part in line(panel.mine)" :key="part.key"><view v-if="part.face" class="nt-face"><view class="nt-token nt-face__token"><image v-if="part.face.avatar" class="nt-token__img" :src="part.face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ part.face.initial }}</view></view><text class="nt-face__no">{{ part.face.seatNo }}</text></view><text v-else class="nt-line__text">{{ part.text }}</text></block></view>
          </block>
          <block v-else>
            <text class="nt-scene__kicker">票型</text>
            <block v-for="face in faces([outcome.eliminatedSeat])" :key="face.seatNo">
              <view class="nt-token nt-token--dead nt-scene__avatar">
                <image v-if="face.avatar" class="nt-token__img" :src="face.avatar" mode="aspectFill" />
                <view v-else class="nt-token__text nt-scene__avatar-text">{{ face.initial }}</view>
              </view>
            </block>
            <!-- 被放逐的人上面已经有大头像，这一句照写；平票、白痴翻牌没有大头像，号码换成头像 -->
            <text v-if="outcome.eliminatedSeat" class="nt-scene__title">{{ verdict }}</text>
            <view v-else class="nt-line nt-line--center nt-scene__title"><block v-for="part in line(verdict)" :key="part.key"><view v-if="part.face" class="nt-face nt-face--lg"><view class="nt-token nt-face__token"><image v-if="part.face.avatar" class="nt-token__img" :src="part.face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ part.face.initial }}</view></view><text class="nt-face__no">{{ part.face.seatNo }}</text></view><text v-else class="nt-line__text">{{ part.text }}</text></block></view>
            <view v-if="outcome.martyrText" class="nt-line nt-line--center nt-scene__text"><block v-for="part in line(outcome.martyrText)" :key="part.key"><view v-if="part.face" class="nt-face"><view class="nt-token nt-face__token"><image v-if="part.face.avatar" class="nt-token__img" :src="part.face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ part.face.initial }}</view></view><text class="nt-face__no">{{ part.face.seatNo }}</text></view><text v-else class="nt-line__text">{{ part.text }}</text></block></view>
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
        <block v-if="!result && live">
          <text class="nt-game__lead">实时票型 · {{ panel.progress }}</text>
          <view v-for="row in live.rows" :key="row.seatNo" class="jd-tally">
            <view class="jd-tally__face"><block v-for="face in faces([row.seatNo])" :key="face.seatNo"><view class="nt-face" :class="{ 'nt-face--dead': face.dead }"><view class="nt-token nt-face__token"><image v-if="face.avatar" class="nt-token__img" :src="face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ face.initial }}</view></view><text class="nt-face__no">{{ face.seatNo }}</text></view></block></view>
            <view class="jd-tally__track"><view class="jd-tally__bar" :class="{ 'jd-tally__bar--top': row.top }" :style="{ width: `${row.pct}%` }" /></view>
            <text class="jd-tally__count" :class="{ 'jd-tally__label--top': row.top }">{{ row.count }}</text>
          </view>
          <text v-if="!live.rows.length" class="nt-game__hint">还没人投</text>
          <view v-if="live.waiting.length" class="jd-waiting">
            <text class="jd-waiting__label">还没投</text>
            <view class="nt-faces jd-waiting__seats"><block v-for="face in faces(live.waiting)" :key="face.seatNo"><view class="nt-face" :class="{ 'nt-face--dead': face.dead }"><view class="nt-token nt-face__token"><image v-if="face.avatar" class="nt-token__img" :src="face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ face.initial }}</view></view><text class="nt-face__no">{{ face.seatNo }}</text></view></block></view>
          </view>
        </block>
        <block v-else-if="!result">
          <!-- 阶段名、进度在中间卡片里；面板只放你投了谁和按钮 -->
          <view v-if="panel.mine" class="nt-line nt-game__hint"><block v-for="part in line(panel.mine)" :key="part.key"><view v-if="part.face" class="nt-face"><view class="nt-token nt-face__token"><image v-if="part.face.avatar" class="nt-token__img" :src="part.face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ part.face.initial }}</view></view><text class="nt-face__no">{{ part.face.seatNo }}</text></view><text v-else class="nt-line__text">{{ part.text }}</text></block></view>
          <text v-if="!panel.canVote" class="nt-game__hint">{{ panel.reason }}</text>
          <view v-if="panel.canVote" class="nt-game__buttons">
            <view hover-class="nt-btn--down" :hover-stay-time="70" class="nt-btn nt-btn--gold nt-game__button" :class="{ 'nt-btn--disabled': !picked || busy }" @tap="picked && vote(picked)">
              {{ picked ? `投给 ${picked} 号` : '先点一个座位' }}
            </view>
            <view hover-class="nt-btn--down" :hover-stay-time="70" class="nt-btn nt-btn--ghost nt-game__button" :class="{ 'nt-btn--disabled': busy }" @tap="vote(null)">弃票</view>
          </view>
        </block>
        <block v-else>
          <!-- 结论在中间卡片里，面板只放明细：每个被投的人一行（得票 / 投票人），再是弃票 -->
          <view class="jv-tallies">
            <view
              v-for="(tally, tallyIndex) in outcome.tallies"
              :key="tally.targetSeatNo"
              class="jv-tally nt-anim-enter"
              :style="{ animationDelay: enterDelay(tallyIndex) }"
            >
              <view class="jv-tally__target"><block v-for="face in faces([tally.targetSeatNo])" :key="face.seatNo"><view class="nt-face nt-face--lg" :class="{ 'nt-face--dead': face.dead }"><view class="nt-token nt-face__token"><image v-if="face.avatar" class="nt-token__img" :src="face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ face.initial }}</view></view><text class="nt-face__no">{{ face.seatNo }}</text></view></block></view>
              <text class="jv-tally__arrow">←</text>
              <view class="nt-faces jv-tally__voters"><block v-for="face in faces(tally.voterSeats)" :key="face.seatNo"><view class="nt-face" :class="{ 'nt-face--dead': face.dead }"><view class="nt-token nt-face__token"><image v-if="face.avatar" class="nt-token__img" :src="face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ face.initial }}</view></view><text class="nt-face__no">{{ face.seatNo }}</text></view></block></view>
              <text class="jv-tally__weight">{{ tickValue(tally.weight, tickElapsed) }} 票</text>
            </view>
            <view class="jv-tally jv-tally--abstain nt-anim-enter" :style="{ animationDelay: enterDelay(outcome.tallies.length) }">
              <text class="jv-tally__target">弃票</text>
              <view v-if="outcome.abstainSeats.length" class="nt-faces jv-tally__voters"><block v-for="face in faces(outcome.abstainSeats)" :key="face.seatNo"><view class="nt-face" :class="{ 'nt-face--dead': face.dead }"><view class="nt-token nt-face__token"><image v-if="face.avatar" class="nt-token__img" :src="face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ face.initial }}</view></view><text class="nt-face__no">{{ face.seatNo }}</text></view></block></view>
              <text v-else class="jv-tally__none">无</text>
            </view>
          </view>
        </block>
      </view>
    </view>
  </view>
</template>

<style scoped lang="scss">
.jd-tally {
  display: flex;
  align-items: center;
  gap: 16rpx;
  margin-top: 12rpx;
}

.jd-tally__label {
  width: 140rpx;
  color: var(--text-soft);
  font-size: 25rpx;
  font-weight: 700;
}

.jd-tally__label--top {
  color: var(--camp-wolf);
}

.jd-tally__track {
  flex: 1;
  height: 16rpx;
  border-radius: 999rpx;
  background: var(--panel-sunk);
  overflow: hidden;
}

.jd-tally__bar {
  height: 100%;
  background: var(--line-strong);
  transition: width 360ms cubic-bezier(0.22, 1, 0.36, 1);
}

.jd-tally__bar--top {
  background: var(--camp-wolf);
}

.jd-tally__count {
  width: 90rpx;
  text-align: right;
  color: var(--text-soft);
  font-size: 25rpx;
  font-weight: 700;
}

.jd-waiting {
  margin-top: auto;
  padding: 14rpx 20rpx;
  border-radius: 20rpx;
  background: rgba(242, 179, 61, 0.14);
  display: flex;
  align-items: center;
  gap: 14rpx;
}

.jd-waiting__label {
  flex-shrink: 0;
  color: var(--gold);
  font-size: 24rpx;
  font-weight: 700;
}

.jd-waiting__seats {
  flex: 1;
  min-width: 0;
  color: var(--text);
  font-size: 24rpx;
}

.jd-waiting__hint {
  flex-shrink: 0;
  color: var(--text-3);
  font-size: 22rpx;
}

.jv-tallies {
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}

/* 一行：被投的人 · 投票人（可折行）· 票数 */
.jv-tally {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 12rpx 20rpx;
  border-radius: 16rpx;
  background: var(--panel-raised);
  text-align: left;
}

.jv-tally__target {
  flex-shrink: 0;
  width: 80rpx;
  font-size: 24rpx;
  color: var(--text-3);
}

.jv-tally__arrow {
  flex-shrink: 0;
  font-size: 24rpx;
  color: var(--text-4);
}

.jv-tally__none {
  flex: 1;
  font-size: 24rpx;
  color: var(--text-3);
}

.jd-tally__face {
  width: 64rpx;
  flex-shrink: 0;
}

.jv-tally__voters {
  flex: 1;
  min-width: 0;
}

.jv-tally__weight {
  flex-shrink: 0;
  font-size: 24rpx;
  font-weight: 700;
  color: var(--text);
}

.jv-tally--abstain {
  background: none;
  padding-top: 0;
  padding-bottom: 0;
}

.jv-tally--abstain .jv-tally__target {
  font-family: inherit;
  font-size: 24rpx;
  font-weight: 400;
  color: var(--text-3);
}

.jv-next {
  margin-top: auto;
}
</style>
