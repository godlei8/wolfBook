<script setup>
// 夜晚：所有人同一张牌桌（两侧座位、居中当前角色立绘、标题和倒计时），
// 这一步的持有者在立绘下是操作面板；其他人同一位置是同样大小的「天黑请闭眼」面板，画面结构不变（零场外）。
// 不振动、不弹「轮到你」、不出声；提交成功也不弹提示，只更新面板。
// 牌桌（座位、样式）和其他阶段共用 utils/judge/stage.js 与 App.vue 的 nt-stage / nt-seat / nt-game 类，
// 座位标记那段模板每个视图各写一份（自定义组件里不再嵌组件）。
import { computed, ref, watch } from 'vue'
import { countdown, phaseTitle } from '../../../utils/judge/room-view.js'
import { isStepHolder, nightArt, nightPanel } from '../../../utils/judge/night-panel.js'
import { tonightRows } from '../../../utils/judge/judge-bar.js'
import { judgeNightAlert } from '../../../utils/judge/judge-desk.js'
import { gameAreaStyle, stageLayout } from '../../../utils/judge/stage.js'
import { useStageFit } from '../../../utils/judge/stage-fit.js'
import { seatFaces, seatLine } from '../../../utils/judge/seat-face.js'

const props = defineProps({
  snapshot: { type: Object, required: true },
  board: { type: Object, default: null },
  now: { type: Number, required: true },
  busy: { type: Boolean, default: false },
  // 房间页记住的牌桌高度（rpx）和底部有没有固定操作栏
  stageHeight: { type: Number, default: 0 },
  bar: { type: Boolean, default: false },
})
const emit = defineEmits(['act', 'fit'])

const selection = ref(0)
const stepKey = computed(() => `${props.snapshot.currentDay}-${props.snapshot.currentStep?.index ?? -1}`)
watch(stepKey, () => {
  selection.value = 0
})

const layout = computed(() => stageLayout(props.snapshot, 'night', { selection: selection.value, stageHeight: props.stageHeight }))
const holder = computed(() => isStepHolder(props.snapshot))
const panel = computed(() => nightPanel(props.snapshot, selection.value))
const title = computed(() => phaseTitle(props.snapshot))
const clock = computed(() => countdown(props.snapshot.phaseDeadline, props.now, props.snapshot.paused))
const art = computed(() => nightArt(props.snapshot, props.board))
// 法官的「今晚」汇总（法官手机不在零场外的约束里，大家都知道谁是法官）
const rows = computed(() => tonightRows(props.snapshot, props.board))
const alert = computed(() => judgeNightAlert(props.snapshot))
// 面板主角那块已经说清楚的（今晚用了哪瓶药、查验结果、守了谁）不再重复底下那行「已…」
const showDone = computed(() => {
  const current = panel.value
  if (!current?.done) return false
  if (current.kind === 'witch') return !current.potions.some((potion) => potion.state === 'tonight')
  if (current.kind === 'seer' || current.kind === 'psychic') return !current.check
  if (current.kind === 'guard' || current.kind === 'charm') return false
  return true
})

// 药瓶图（static/potions，原创 SVG）：还有药是满瓶，用掉了是空瓶
function potionImage(potion) {
  const empty = potion.state === 'tonight' || potion.state === 'empty'
  return `/static/potions/${potion.key}${empty ? '-empty' : ''}.svg`
}

function faces(seats) {
  return seatFaces(props.snapshot, seats)
}

// 带座位号的一句话拆成文字和头像（seat-face.js 的 seatLine），不只写数字
function line(text) {
  return seatLine(props.snapshot, text)
}

function playerOf(seatNo) {
  return (props.snapshot.players || []).find((player) => player.seatNo === seatNo) || null
}
function avatarOf(seatNo) {
  return playerOf(seatNo)?.avatar || ''
}
function initialOf(seatNo) {
  return (playerOf(seatNo)?.nickname || String(seatNo)).slice(0, 1)
}
useStageFit(props, emit, () => layout.value.cardHeight)

function seatClass(seat) {
  return { 'nt-seat--dim': seat.dim && !seat.dead, 'nt-seat--gone': seat.dim && seat.dead, 'nt-seat--on': seat.selected, 'nt-seat--speaking': seat.speaking, 'nt-seat--out': seat.out, 'nt-seat--target': seat.target }
}

function tapSeat(seat) {
  if (props.snapshot.judgeViewer) {
    emit('act', { kind: 'judgeSeat', seatNo: seat.seatNo })
    return
  }
  if (!holder.value || !seat.tappable) return
  selection.value = selection.value === seat.seatNo ? 0 : seat.seatNo
}

function tapButton(button) {
  if (button.disabled || props.busy) return
  if (button.action === 'reselect') selection.value = 0
  emit('act', { kind: 'night', actionType: button.action, targetSeatNo: button.target || null })
}

function buttonClass(button) {
  const ghost = button.tone !== 'gold' && ['none', 'confirm', 'reselect'].includes(button.action)
  return [ghost ? 'nt-btn--ghost' : 'nt-btn--gold', { 'nt-btn--disabled': button.disabled || props.busy }]
}
</script>

<template>
  <view class="nt-game">
    <view class="nt-stage" :class="{ 'nt-stage--bleed': art }">
      <!-- 有立绘时铺满整个牌桌（左右到屏幕边），座位浮在上面；所有人同一张图（零场外） -->
      <view v-if="art" class="nt-backdrop">
        <image class="nt-backdrop__img" :src="art" mode="widthFix" webp />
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
          <view v-if="seat.mate" class="nt-seat__mate" />
          <text v-if="seat.tag" class="nt-seat__tag" :class="seat.tagKind ? `nt-seat__tag--${seat.tagKind}` : ''">{{ seat.tag }}</text>
          <text v-if="seat.count" class="nt-seat__count" :class="`nt-seat__count--${seat.countKind}`">{{ seat.count }}</text>
          <text v-if="seat.sheriff" class="nt-seat__sheriff">★</text>
        </view>
      </view>

      <view v-if="art" class="nt-stage__center" :style="{ height: `${layout.cardHeight}rpx` }" />
      <view v-else class="nt-stage__center nt-card" :style="{ height: `${layout.cardHeight}rpx` }">
        <view class="nt-card__back">
          <view class="nt-card__line" />
          <text class="nt-card__moon">☾</text>
        </view>
      </view>
    </view>

    <view class="nt-game__head">
      <block v-for="heading in [title]" :key="heading"><text class="nt-game__title serif nt-anim-reveal">{{ heading }}</text></block>
      <text class="nt-game__clock" :class="{ 'nt-game__clock--warn': clock.warn }">{{ clock.text }}</text>
      <text class="nt-game__step">{{ snapshot.currentStep ? `${snapshot.currentStep.index + 1} / ${snapshot.currentStep.total}` : '' }}</text>
    </view>

    <view class="nt-gutter nt-game__area" :style="gameAreaStyle(bar)">
      <view v-if="snapshot.judgeViewer" class="nt-panel nt-game__panel jn-tonight">
        <text class="jn-panel__label">今晚</text>
        <view v-for="row in rows" :key="row.role" class="jn-tonight__row">
          <text class="jn-tonight__role">{{ row.role }}</text>
          <view class="nt-faces jn-tonight__faces">
            <block v-for="face in faces(row.seats)" :key="face.seatNo">
              <view class="nt-face" :class="{ 'nt-face--dead': face.dead }"><view class="nt-token nt-face__token"><image v-if="face.avatar" class="nt-token__img" :src="face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ face.initial }}</view></view><text class="nt-face__no">{{ face.seatNo }}</text></view>
            </block>
          </view>
          <view class="nt-line jn-tonight__state"><block v-for="part in line(row.state)" :key="part.key"><view v-if="part.face" class="nt-face"><view class="nt-token nt-face__token"><image v-if="part.face.avatar" class="nt-token__img" :src="part.face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ part.face.initial }}</view></view><text class="nt-face__no">{{ part.face.seatNo }}</text></view><text v-else class="nt-line__text">{{ part.text }}</text></block></view>
        </view>
        <view v-if="alert" class="nt-line jd-alert"><block v-for="part in line(alert)" :key="part.key"><view v-if="part.face" class="nt-face"><view class="nt-token nt-face__token"><image v-if="part.face.avatar" class="nt-token__img" :src="part.face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ part.face.initial }}</view></view><text class="nt-face__no">{{ part.face.seatNo }}</text></view><text v-else class="nt-line__text">{{ part.text }}</text></block></view>
      </view>
      <view v-else-if="panel" class="nt-panel nt-game__panel jn-panel">
        <!-- 每个角色一块：上面一行小字说这是什么，下面是主角（座位头像 + 号码 + 印章，或者一句话），再是角色自己的东西；按钮贴底 -->
        <block v-if="panel.kind === 'wolf'">
          <text class="jn-kicker">今晚刀口</text>
          <view v-if="panel.knife.seat" class="jn-subject">
            <view class="nt-token jn-subject__token">
              <image v-if="avatarOf(panel.knife.seat)" class="nt-token__img" :src="avatarOf(panel.knife.seat)" mode="aspectFill" />
              <view v-else class="nt-token__text jn-subject__initial">{{ initialOf(panel.knife.seat) }}</view>
            </view>
            <text class="jn-subject__seat serif">{{ panel.knife.seat }} 号</text>
            <text class="jn-stamp jn-stamp--wolf serif">{{ panel.knife.count }} 票</text>
          </view>
          <text v-else class="jn-prompt serif">{{ panel.knife.text }}</text>
          <!-- 每只狼一枚小牌：狼的头像 → 刀的人的头像；确定了的小牌描金边 -->
          <view class="jn-mates">
            <view v-for="row in panel.rows" :key="row.seatNo" class="jn-mate" :class="[`jn-mate--${row.state}`, { 'jn-mate--me': row.me }]">
              <block v-for="face in faces([row.seatNo])" :key="face.seatNo">
                <view class="nt-face" :class="{ 'nt-face--dead': face.dead }"><view class="nt-token nt-face__token"><image v-if="face.avatar" class="nt-token__img" :src="face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ face.initial }}</view></view><text class="nt-face__no">{{ face.seatNo }}</text></view>
              </block>
              <text class="jn-mate__arrow">→</text>
              <block v-if="row.targetSeatNo">
                <block v-for="face in faces([row.targetSeatNo])" :key="face.seatNo">
                  <view class="nt-face" :class="{ 'nt-face--dead': face.dead }"><view class="nt-token nt-face__token"><image v-if="face.avatar" class="nt-token__img" :src="face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ face.initial }}</view></view><text class="nt-face__no">{{ face.seatNo }}</text></view>
                </block>
              </block>
              <text v-else class="jn-mate__target">{{ row.state === 'waiting' ? '?' : '空刀' }}</text>
            </view>
          </view>
        </block>
        <block v-else-if="panel.kind === 'witch'">
          <text class="jn-kicker">今晚刀口</text>
          <view v-if="panel.knife.state === 'seat'" class="jn-subject">
            <view class="nt-token jn-subject__token">
              <image v-if="avatarOf(panel.knife.seat)" class="nt-token__img" :src="avatarOf(panel.knife.seat)" mode="aspectFill" />
              <view v-else class="nt-token__text jn-subject__initial">{{ initialOf(panel.knife.seat) }}</view>
            </view>
            <text class="jn-subject__seat serif">{{ panel.knife.seat }} 号</text>
            <text class="jn-stamp jn-stamp--wolf serif">被刀</text>
          </view>
          <text v-else-if="panel.knife.state === 'peace'" class="jn-prompt jn-prompt--calm serif">今晚平安</text>
          <text v-else class="jn-prompt jn-prompt--muted">解药已用完，不再告知刀口</text>
          <view class="jn-vials">
            <view v-for="potion in panel.potions" :key="potion.key" class="jn-vial" :class="[`jn-vial--${potion.key}`, `jn-vial--${potion.state}`]">
              <image class="jn-vial__img" :src="potionImage(potion)" mode="aspectFit" />
              <view class="jn-vial__text">
                <text class="jn-vial__name serif">{{ potion.name }}</text>
                <view class="nt-line jn-vial__note"><block v-for="part in line(potion.note)" :key="part.key"><view v-if="part.face" class="nt-face"><view class="nt-token nt-face__token"><image v-if="part.face.avatar" class="nt-token__img" :src="part.face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ part.face.initial }}</view></view><text class="nt-face__no">{{ part.face.seatNo }}</text></view><text v-else class="nt-line__text">{{ part.text }}</text></block></view>
              </view>
            </view>
          </view>
        </block>
        <block v-else-if="panel.kind === 'seer' || panel.kind === 'psychic'">
          <text class="jn-kicker">{{ panel.check ? '查验结果' : '今晚查验' }}</text>
          <!-- 查验结果放在面板正中：大头像，下面号码 + 印章 -->
          <view v-if="panel.check" class="jn-result">
            <view class="nt-token jn-result__token">
              <image v-if="avatarOf(panel.check.seat)" class="nt-token__img" :src="avatarOf(panel.check.seat)" mode="aspectFill" />
              <view v-else class="nt-token__text jn-result__initial">{{ initialOf(panel.check.seat) }}</view>
            </view>
            <view class="jn-result__line">
              <text class="jn-subject__seat serif">{{ panel.check.seat }} 号</text>
              <text class="jn-stamp jn-stamp--big serif" :class="`jn-stamp--${panel.check.tone}`">{{ panel.check.verdict }}</text>
            </view>
          </view>
          <block v-else>
            <text class="jn-prompt serif">选一名玩家查验</text>
          </block>
        </block>
        <block v-else-if="panel.kind === 'guard' || panel.kind === 'charm'">
          <text class="jn-kicker">{{ panel.kind === 'guard' ? '今晚守护' : '今晚魅惑' }}</text>
          <view v-if="panel.target" class="jn-result">
            <view class="nt-token jn-result__token">
              <image v-if="avatarOf(panel.target)" class="nt-token__img" :src="avatarOf(panel.target)" mode="aspectFill" />
              <view v-else class="nt-token__text jn-result__initial">{{ initialOf(panel.target) }}</view>
            </view>
            <view class="jn-result__line">
              <text class="jn-subject__seat serif">{{ panel.target }} 号</text>
              <text class="jn-stamp jn-stamp--big serif" :class="panel.kind === 'guard' ? 'jn-stamp--moon' : 'jn-stamp--charm'">{{ panel.kind === 'guard' ? '守护' : '魅惑' }}</text>
            </view>
          </view>
          <text v-else-if="panel.done" class="jn-prompt jn-prompt--muted serif">{{ panel.done }}</text>
          <block v-else>
            <text class="jn-prompt serif">{{ panel.kind === 'guard' ? '选一名玩家守护' : '选一名玩家魅惑' }}</text>
          </block>
          <view v-if="panel.lastSeat" class="jn-last">
            <text class="jn-last__label">昨晚</text>
            <block v-for="face in faces([panel.lastSeat])" :key="face.seatNo">
              <view class="nt-face" :class="{ 'nt-face--dead': face.dead }"><view class="nt-token nt-face__token"><image v-if="face.avatar" class="nt-token__img" :src="face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ face.initial }}</view></view><text class="nt-face__no">{{ face.seatNo }}</text></view>
            </block>
          </view>
        </block>
        <block v-else-if="panel.kind === 'hunter' && panel.shootText">
          <text class="jn-kicker">今晚</text>
          <view class="jn-status" :class="panel.canShoot ? 'jn-status--ok' : 'jn-status--wolf'">
            <view class="jn-status__dot" />
            <text class="jn-status__text serif">{{ panel.canShoot ? '能开枪' : '不能开枪' }}</text>
          </view>
        </block>
        <block v-else-if="panel.kind === 'mech_wolf'">
          <text class="jn-kicker">机械狼</text>
          <view class="jn-facts">
            <view v-if="panel.armedText" class="jn-fact">
              <text class="jn-fact__label">刀</text>
              <text class="jn-fact__value jn-fact__value--wolf">{{ panel.armedText }}</text>
            </view>
            <view class="jn-fact">
              <text class="jn-fact__label">学习</text>
              <view class="nt-line jn-fact__value"><block v-for="part in line(panel.learnedText)" :key="part.key"><view v-if="part.face" class="nt-face"><view class="nt-token nt-face__token"><image v-if="part.face.avatar" class="nt-token__img" :src="part.face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ part.face.initial }}</view></view><text class="nt-face__no">{{ part.face.seatNo }}</text></view><text v-else class="nt-line__text">{{ part.text }}</text></block></view>
            </view>
            <view v-if="panel.result" class="jn-fact">
              <text class="jn-fact__label">身份</text>
              <view class="nt-line jn-fact__value"><block v-for="part in line(panel.result)" :key="part.key"><view v-if="part.face" class="nt-face"><view class="nt-token nt-face__token"><image v-if="part.face.avatar" class="nt-token__img" :src="part.face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ part.face.initial }}</view></view><text class="nt-face__no">{{ part.face.seatNo }}</text></view><text v-else class="nt-line__text">{{ part.text }}</text></block></view>
            </view>
          </view>
        </block>
        <block v-else>
          <text class="jn-kicker">今晚</text>
          <text class="jn-prompt serif">{{ snapshot.currentStep ? snapshot.currentStep.line : '' }}</text>
        </block>
        <view v-if="showDone" class="nt-line jn-panel__done"><block v-for="part in line(`✓ ${panel.done}`)" :key="part.key"><view v-if="part.face" class="nt-face"><view class="nt-token nt-face__token"><image v-if="part.face.avatar" class="nt-token__img" :src="part.face.avatar" mode="aspectFill" /><view v-else class="nt-token__text">{{ part.face.initial }}</view></view><text class="nt-face__no">{{ part.face.seatNo }}</text></view><text v-else class="nt-line__text">{{ part.text }}</text></block></view>
        <view class="jn-buttons">
          <view hover-class="nt-btn--down" :hover-stay-time="70"
            v-for="button in panel.buttons"
            :key="button.action"
            class="nt-btn nt-btn--small jn-button"
            :class="buttonClass(button)"
            @tap="tapButton(button)"
          >{{ button.label }}</view>
        </view>
      </view>
      <view v-else class="nt-panel nt-game__panel jn-rest">
        <text class="jn-rest__moon">☾</text>
        <text class="jn-rest__text">天黑请闭眼</text>
      </view>
    </view>
  </view>
</template>

<style scoped lang="scss">
.jd-alert {
  margin-top: 12rpx;
  padding: 14rpx 20rpx;
  border-radius: 20rpx;
  background: rgba(242, 179, 61, 0.14);
  color: var(--gold);
  font-size: 24rpx;
  line-height: 1.5;
}

.jn-tonight {
  gap: 10rpx;
}

.jn-tonight__row {
  display: flex;
  align-items: center;
  gap: 16rpx;
}

.jn-tonight__role {
  width: 96rpx;
  flex-shrink: 0;
  font-size: 26rpx;
  font-weight: 700;
  color: var(--text);
}

.jn-tonight__faces {
  width: 200rpx;
  flex-shrink: 0;
  /* 四只狼排成一行（再多才折行），不然最后一个角色被挤出面板 */
  gap: 10rpx 4rpx;
}

.jn-tonight__state {
  flex: 1;
  font-size: 24rpx;
  line-height: 1.5;
  color: var(--text-soft);
}

.jn-rest {
  align-items: center;
  justify-content: center;
}

.jn-rest__moon {
  font-size: 56rpx;
  color: var(--gold);
  opacity: 0.6;
}

.jn-rest__text {
  font-size: 26rpx;
  color: var(--text-3);
  letter-spacing: 4rpx;
}

.jn-panel__label {
  flex-shrink: 0;
  font-size: 24rpx;
  color: var(--text-3);
}

/* —— 夜间面板：小字标签 → 主角 → 角色自己的东西 → 按钮 —— */
.jn-panel {
  gap: 14rpx;
}

.jn-kicker {
  font-size: 22rpx;
  letter-spacing: 6rpx;
  color: var(--text-3);
}

/* 主角：座位头像 + 号码 + 印章 */
.jn-subject {
  display: flex;
  align-items: center;
  gap: 20rpx;
}

.jn-subject__token {
  width: 68rpx;
  height: 68rpx;
}

.jn-subject__initial {
  width: 68rpx;
  height: 68rpx;
  font-size: 30rpx;
}

.jn-subject__seat {
  font-size: 42rpx;
  font-weight: 900;
  line-height: 1;
  color: var(--text);
}

/* 印章：描边方框、略微歪一点，像盖上去的 */
.jn-stamp {
  margin-left: 4rpx;
  padding: 6rpx 18rpx;
  border: 4rpx solid currentColor;
  border-radius: 12rpx;
  font-size: 32rpx;
  font-weight: 900;
  line-height: 1.1;
  letter-spacing: 2rpx;
  transform: rotate(-6deg);
}

.jn-stamp--wolf {
  color: var(--camp-wolf);
  background: rgba(255, 116, 104, 0.1);
}

.jn-stamp--ok {
  color: var(--camp-villager);
  background: rgba(143, 208, 166, 0.1);
}

.jn-stamp--role {
  color: var(--gold);
  background: rgba(242, 179, 61, 0.1);
}

.jn-stamp--moon {
  color: var(--moon);
  background: rgba(95, 227, 224, 0.1);
}

.jn-stamp--charm {
  color: var(--camp-third);
  background: rgba(247, 168, 203, 0.1);
}

/* 没有主角时的一句话 */
.jn-prompt {
  font-size: 34rpx;
  font-weight: 700;
  line-height: 1.35;
  color: var(--text);
}

.jn-prompt--calm {
  color: var(--moon);
}

.jn-prompt--muted {
  font-size: 28rpx;
  color: var(--text-3);
}

.jn-tip {
  font-size: 24rpx;
  line-height: 1.5;
  color: var(--text-3);
}

/* 狼队：每只狼一枚小牌「头像 → 头像」，确定了描金边 */
.jn-mates {
  display: flex;
  flex-wrap: wrap;
  gap: 10rpx;
}

.jn-mate {
  display: flex;
  align-items: center;
  gap: 4rpx;
  padding: 6rpx 14rpx 6rpx 6rpx;
  border-radius: 999rpx;
  border: 2rpx solid var(--panel-line);
  background: var(--panel-sunk);
}

.jn-mate .nt-face {
  width: 36rpx;
  height: 36rpx;
}

/* 自己那枚底色亮一点 */
.jn-mate--me {
  background: var(--panel-raised);
}

.jn-mate--confirmed {
  border-color: var(--gold);
}

.jn-mate--waiting {
  opacity: 0.6;
}

.jn-mate__arrow {
  margin: 0 2rpx 0 10rpx;
  font-size: 22rpx;
  color: var(--text-4);
}

.jn-mate__target {
  font-size: 22rpx;
  font-weight: 700;
  color: var(--text-3);
}

/* 结果放在面板正中：大头像，下面号码 + 印章（查验、守护、魅惑） */
.jn-result {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18rpx;
}

.jn-result__token {
  width: 132rpx;
  height: 132rpx;
}

.jn-result__initial {
  font-size: 52rpx;
}

.jn-result__line {
  display: flex;
  align-items: center;
  gap: 20rpx;
}

.jn-stamp--big {
  font-size: 36rpx;
  padding: 8rpx 22rpx;
}

/* 女巫的两瓶药：瓶子里有药就有颜色，用掉了是空瓶 */
.jn-vials {
  display: flex;
  gap: 16rpx;
}

.jn-vial {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 20rpx;
  padding: 18rpx 20rpx;
  border-radius: 22rpx;
  border: 2rpx solid var(--panel-line);
  background: var(--panel-sunk);
  --potion: var(--camp-villager);
}

.jn-vial--poison {
  --potion: #b48cff;
}

.jn-vial--ready {
  border-color: var(--potion);
}

.jn-vial--locked,
.jn-vial--empty {
  opacity: 0.5;
}

.jn-vial__img {
  flex-shrink: 0;
  width: 64rpx;
  height: 84rpx;
}

.jn-vial__text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}

.jn-vial__name {
  font-size: 30rpx;
  font-weight: 900;
  color: var(--text);
}

.jn-vial__note {
  font-size: 22rpx;
  color: var(--text-3);
}

.jn-vial--ready .jn-vial__note,
.jn-vial--tonight .jn-vial__note {
  color: var(--potion);
}

/* 守卫 / 狼美人：昨晚是谁 */
.jn-last {
  display: flex;
  align-items: center;
  gap: 14rpx;
  padding: 14rpx 20rpx;
  border-radius: 18rpx;
  background: var(--panel-sunk);
}

.jn-last__label {
  font-size: 22rpx;
  color: var(--text-4);
}

.jn-last__seat {
  font-size: 28rpx;
  font-weight: 700;
  color: var(--text);
}

.jn-last__note {
  font-size: 22rpx;
  color: var(--text-3);
}

/* 猎人：能不能开枪 */
.jn-status {
  display: flex;
  align-items: center;
  gap: 16rpx;
  color: var(--camp-villager);
}

.jn-status--wolf {
  color: var(--camp-wolf);
}

.jn-status__dot {
  width: 20rpx;
  height: 20rpx;
  border-radius: 50%;
  background: currentColor;
  box-shadow: 0 0 16rpx currentColor;
}

.jn-status__text {
  font-size: 40rpx;
  font-weight: 900;
}

/* 机械狼：几条状态，一行一条 */
.jn-facts {
  display: flex;
  flex-direction: column;
}

.jn-fact {
  display: flex;
  align-items: baseline;
  gap: 20rpx;
  padding: 12rpx 0;
  border-bottom: 2rpx solid var(--panel-line);
}

.jn-fact__label {
  width: 56rpx;
  flex-shrink: 0;
  font-size: 22rpx;
  color: var(--text-3);
}

.jn-fact__value {
  font-size: 26rpx;
  font-weight: 700;
  color: var(--text);
}

.jn-fact__value--wolf {
  color: var(--camp-wolf);
}

.jn-panel__done {
  font-size: 24rpx;
  color: var(--moon);
}

.jn-buttons {
  margin-top: auto;
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx 16rpx;
}

/* 一般两三个按钮一行；机械狼最多六个，三个一行 */
.jn-button {
  flex: 1 1 28%;
}
</style>
