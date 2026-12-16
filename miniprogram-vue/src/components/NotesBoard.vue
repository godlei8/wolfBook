<script setup>
// 对局笔记圆桌版：座位围成一圈，一天里的 警长 / 昨夜 / 发言 / 投票 / 盘狼 都在这张桌上记。
// 面杀页（pages/sessions/board.vue）和法官房间的笔记面板共用。判断全在 utils/notes/table.js（点一下之后笔记和画面变成什么）、
// table-layout.js（座位放哪）、recap.js（全部记录）的纯函数里，这里只画、只把点击交过去。
// 组件撑满父元素给的高度、自己不滚；座位位置按量出来的桌面大小（px）算，连线是旋转的 view。
import { computed, getCurrentInstance, nextTick, onMounted, ref, watch } from 'vue'
import { act, initialUi, onLiveChange, restoreMarks, tableView } from '../utils/notes/table.js'
import { handAngle, lineBox, tableLayout } from '../utils/notes/table-layout.js'
import { recapByDay, recapBySeat } from '../utils/notes/recap.js'

const props = defineProps({
  note: { type: Object, required: true },
  // 法官房间里：公开信息自动记、不能手改，跟着房间走到哪一步
  room: { type: Boolean, default: false },
  // 房间现在在哪一步（utils/notes/speech.js 的 roomStage），面杀时为 null
  live: { type: Object, default: null },
  me: { type: Number, default: 0 },
  names: { type: Object, default: () => ({}) },
  avatars: { type: Object, default: () => ({}) },
  // 板子里角色的缩略图 { 角色名: 地址 }（utils/notes/board.js 的 roleIcons），没有的写一个字
  icons: { type: Object, default: () => ({}) },
  // 板子里的特殊角色（list.js 的 boardFacts），早先建的笔记没记时用
  specials: { type: Array, default: () => [] },
  // 板子的背景图（没有就用封面），虚化后铺在桌子后面；没有就是夜色
  backdrop: { type: String, default: '' },
})
const emit = defineEmits(['change'])

const ctx = computed(() => ({
  room: props.room, live: props.live, me: props.me, names: props.names, avatars: props.avatars, icons: props.icons, specials: props.specials,
}))
// 点得快的时候父组件还没把新笔记传回来，先用自己手上最新的一份
const current = ref(props.note)
watch(() => props.note, (value) => { current.value = value })
const ui = ref(initialUi(props.note, ctx.value))

// 房间走了一步：画面跟过去（自己在忙时不动，底下出现「回到 N 号」）
let lastLive = props.live
watch(() => props.live && props.live.key, () => {
  ui.value = onLiveChange(current.value, ui.value, lastLive, props.live)
  if (props.live) lastLive = props.live
})

// 撤销：面杀退回上一份；房间里只退回自己标的，公开信息不动
const history = ref([])
let editing = false
function remember(entry) {
  history.value = [...history.value.slice(-49), entry]
}
function undo() {
  const list = history.value.slice()
  const prev = list.pop()
  if (!prev) return
  history.value = list
  editing = false
  const note = props.room ? restoreMarks(current.value, prev.note) : prev.note
  ui.value = { ...prev.ui, over: '', panel: '' }
  current.value = note
  emit('change', note)
}

function tap(a, v = '') {
  if (a === 'undo') {
    undo()
    return
  }
  const before = { note: current.value, ui: ui.value }
  const result = act(current.value, ui.value, a, v, ctx.value)
  if (a === 'write' || a === 'memo') {
    remember(before)
    editing = true
  } else if (a === 'cancel') {
    if (editing) history.value = history.value.slice(0, -1)
  } else if (result.changed && a !== 'input' && a !== 'save') {
    remember(before)
  }
  if (a === 'save' || a === 'cancel') editing = false
  ui.value = result.ui
  if (result.changed) {
    current.value = result.note
    emit('change', result.note)
  }
}
function onTap(event) {
  const data = event?.currentTarget?.dataset || {}
  if (data.a) tap(data.a, data.v === undefined || data.v === null ? '' : String(data.v))
}
function onInput(event) {
  tap('input', event?.detail?.value || '')
}

// 量桌面
const instance = getCurrentInstance()
const box = ref(null)
function measure(retry = 0) {
  uni.createSelectorQuery().in(instance.proxy).select('.nb-table').boundingClientRect((rect) => {
    if (rect && rect.width > 0 && rect.height > 0) box.value = { W: rect.width, H: rect.height }
    else if (retry < 10) setTimeout(() => measure(retry + 1), 60)
  }).exec()
}
onMounted(() => nextTick(() => measure()))
defineExpose({ measure })

const view = computed(() => tableView(current.value, ui.value, ctx.value))
// 面板中间是成列的记录（发言、票型）或者正在写字：从上往下铺满；否则放在正中
const fill = computed(() => {
  const t = view.value.tray
  return !!t.text || !!(t.list && t.list.some((item) => item.kind === 'row' || item.kind === 'bar'))
})
// 中间只有一两句提示、没有别的按钮：提示放进一块虚线框，就是之后记录出现的地方
const hollow = computed(() => {
  const t = view.value.tray
  return !fill.value && !t.chips.length && !t.brushes && !t.tools && !t.quote && !t.memo && !t.banner
})
const layout = computed(() => (box.value ? tableLayout(box.value.W, box.value.H, current.value.playerCount, { room: props.room }) : null))
const px = (value) => `${value}px`

const feltStyle = computed(() => {
  const L = layout.value
  return L ? { left: px(L.cx - L.rx), top: px(L.cy - L.ry), width: px(L.rx * 2), height: px(L.ry * 2) } : {}
})
const moonStyle = computed(() => {
  const L = layout.value
  return L ? { left: px(L.cx - L.moon / 2), top: px(L.cy - L.moon / 2), width: px(L.moon), height: px(L.moon) } : {}
})
const moonBigStyle = computed(() => {
  const L = layout.value
  return L && view.value.moon.compact ? { fontSize: px(Math.min(20, Math.round(L.moon * 0.152))) } : {}
})
const seats = computed(() => {
  const L = layout.value
  if (!L) return []
  const size = L.seat
  return view.value.seats.map((seat) => ({
    ...seat,
    // 用左上角定位、不用 transform：座位不自成一层，角标才能压在隔壁座位的昵称上面
    style: { left: px(L.seats[seat.no][0] - size / 2), top: px(L.seats[seat.no][1] - size / 2) },
    discStyle: { width: px(size), height: px(size) },
    numStyle: props.room ? {} : { fontSize: px(Math.round(size * 0.41)) },
  }))
})
const lines = computed(() => {
  const L = layout.value
  if (!L) return []
  return view.value.lines
    .map((line, index) => {
      const at = lineBox(L, line.from, line.to, line.thin)
      if (!at) return null
      return {
        key: `${line.from}-${line.to}-${index}`,
        tone: line.tone,
        fresh: line.fresh,
        thin: line.thin,
        style: { left: px(at.left), top: px(at.top), width: px(at.width), transform: `rotate(${(at.angle * 180) / Math.PI}deg)` },
      }
    })
    .filter(Boolean)
})
const handStyle = computed(() => {
  const L = layout.value
  const no = view.value.hand
  if (!L || !no) return null
  const reach = L.moon / 2 + 15
  return {
    left: px(L.cx - 9),
    top: px(L.cy - reach),
    transformOrigin: `9px ${reach}px`,
    transform: `rotate(${(handAngle(L, no) * 180) / Math.PI}deg)`,
  }
})

const recap = computed(() => {
  if (ui.value.over !== 'full') return []
  return ui.value.by === 'seat' ? recapBySeat(current.value) : recapByDay(current.value, { room: props.room })
})
</script>

<template>
  <view class="nb" :class="{ 'nb--room': room }">
    <view class="nb-segs">
      <view class="nb-day nt-press-dim" data-a="days" @tap="onTap">
        <text>{{ view.dayLabel }}</text>
        <view class="nb-day__caret" />
      </view>
      <view class="nb-seg">
        <view
          v-for="stage in view.stages"
          :key="stage.k"
          class="nb-seg__item"
          :class="{ 'nb-seg__item--on': stage.on }"
          data-a="stage"
          :data-v="stage.k"
          @tap="onTap"
        >{{ stage.label }}</view>
      </view>
    </view>

    <view class="nb-table">
      <view v-if="backdrop" class="nb-bg">
        <image class="nb-bg__img" :src="backdrop" mode="aspectFill" />
        <view class="nb-bg__veil" />
      </view>
      <block v-if="layout">
        <view class="nb-felt" :class="{ 'nb-felt--glass': backdrop }" :style="feltStyle" />
        <view
          v-for="line in lines"
          :key="line.key"
          class="nb-ln"
          :class="['nb-c--' + line.tone, line.thin ? 'nb-ln--thin' : '']"
          :style="line.style"
        >
          <view class="nb-ln__bar" :class="{ 'nb-ln__bar--new': line.fresh }" />
        </view>
        <view v-if="handStyle" class="nb-hand" :style="handStyle" />
        <view class="nb-moon" :style="moonStyle" data-a="moon" @tap="onTap">
          <text class="nb-moon__big" :class="{ 'nb-moon__big--s': view.moon.compact }" :style="moonBigStyle">{{ view.moon.big }}</text>
          <text v-if="view.moon.small" class="nb-moon__small">{{ view.moon.small }}</text>
        </view>
        <view
          v-for="seat in seats"
          :key="seat.no"
          class="nb-seat"
          :class="[seat.guess ? 'nb-seat--' + seat.guess : '', seat.gone ? 'nb-seat--gone' : '', seat.sel ? 'nb-seat--sel' : '', seat.target ? 'nb-seat--tgt' : '', seat.tally.length ? 'nb-seat--tal' : '']"
          :style="seat.style"
          data-a="seat"
          :data-v="seat.no"
          @tap="onTap"
        >
          <view class="nb-seat__d" :style="seat.discStyle">
            <block v-if="room">
              <image v-if="seat.avatar" class="nb-seat__ava" :src="seat.avatar" mode="aspectFill" />
              <text v-else class="nb-seat__ini">{{ seat.initial }}</text>
              <text class="nb-seat__pill">{{ seat.no }}<text v-if="seat.special" class="nb-seat__pg">{{ seat.guessShort }}</text></text>
            </block>
            <block v-else>
              <text class="nb-seat__n" :style="seat.numStyle">{{ seat.no }}</text>
              <text v-if="seat.guessShort" class="nb-seat__g">{{ seat.guessShort }}</text>
            </block>
          </view>
          <text v-if="seat.sheriff" class="nb-bdg nb-bdg--sh">警</text>
          <text v-if="seat.mark" class="nb-bdg nb-bdg--v" :class="['nb-c--' + seat.mark.tone, seat.mark.fresh ? 'nb-bdg--new' : '']">{{ seat.mark.text }}</text>
          <view v-if="seat.tally.length" class="nb-tally">
            <text v-for="t in seat.tally" :key="t.text" class="nb-tally__i" :class="'nb-c--' + t.tone">{{ t.text }}</text>
          </view>
          <text v-if="seat.gone" class="nb-bdg nb-bdg--x">{{ seat.outShort }}</text>
          <view v-if="seat.dot && !room" class="nb-dot" />
          <text v-if="seat.cap" class="nb-cap" :class="'nb-cap--' + seat.capTone">{{ seat.cap }}</text>
        </view>
      </block>
      <view class="nb-undo" :class="{ 'nb-undo--off': !history.length }" data-a="undo" @tap="onTap">撤销</view>
    </view>

    <view class="nb-tray">
      <view class="nb-hd">
        <text class="nb-hd__t serif">{{ view.tray.title }}</text>
        <text v-if="view.tray.sub" class="nb-hd__sub">{{ view.tray.sub }}</text>
        <view
          v-for="item in view.tray.links"
          :key="item.a"
          class="nb-lk"
          :data-a="item.a"
          :data-v="item.v"
          @tap="onTap"
        >{{ item.label }}</view>
        <view class="nb-sp" />
        <view v-if="view.tray.guesses" class="nb-gs">
          <text v-if="view.tray.guesses.length <= 3" class="nb-gs__em">我看他</text>
          <view
            v-for="item in view.tray.guesses"
            :key="item.v"
            class="nb-g"
            :class="['nb-c--' + item.tone, item.on ? 'nb-g--on' : '', view.tray.guesses.length > 4 ? 'nb-g--sm' : '']"
            data-a="guess"
            :data-v="item.v"
            @tap="onTap"
          >
            <image v-if="item.icon" class="nb-g__img" :src="item.icon" mode="aspectFill" />
            <text v-else>{{ item.short }}</text>
          </view>
        </view>
      </view>

      <!-- 标题和金色按钮之间：有成列的记录或在写字就从上往下铺满，只有一两行字和几个按钮就放在正中，不在中间留一大块空 -->
      <view class="nb-mid" :class="{ 'nb-mid--slot': hollow }">
        <view v-if="!fill && !hollow" class="nb-gap" />
        <textarea
          v-if="view.tray.text"
          class="nb-ta"
          :value="view.tray.text.value"
          :placeholder="view.tray.text.placeholder"
          placeholder-class="nb-ta__ph"
          :maxlength="view.tray.text.max"
          :fixed="room"
          :auto-focus="true"
          :focus="true"
          :show-confirm-bar="false"
          :cursor-spacing="120"
          @input="onInput"
        />

        <view v-if="view.tray.banner" class="nb-ban">
          <text>{{ view.tray.banner.text }}</text>
          <view class="nb-sp" />
          <view
            v-for="item in view.tray.banner.links"
            :key="item.a"
            class="nb-lk"
            :data-a="item.a"
            :data-v="item.v"
            @tap="onTap"
          >{{ item.label }}</view>
        </view>

        <view v-if="view.tray.brushes" class="nb-br" :class="{ 'nb-br--round': view.tray.round }">
          <view
            v-for="item in view.tray.brushes"
            :key="item.v"
            class="nb-br__item"
            :class="['nb-c--' + item.tone, item.on ? 'nb-br__item--on' : '']"
            :data-a="item.a"
            :data-v="item.v"
            @tap="onTap"
          >
            <image v-if="item.icon" class="nb-br__img" :src="item.icon" mode="aspectFill" />
            <view v-else class="nb-br__main">
              <text>{{ item.label }}</text>
            </view>
            <text v-if="item.small" class="nb-br__small">{{ item.small }}</text>
          </view>
        </view>

        <view v-if="view.tray.quote" class="nb-quote" data-a="write" @tap="onTap">{{ view.tray.quote }}</view>

        <view v-if="view.tray.memo" class="nb-chip nb-chip--memo" :class="{ 'nb-chip--none': view.tray.memo.empty }" data-a="memo" @tap="onTap">{{ view.tray.memo.text }}</view>

        <view v-if="view.tray.empty" class="nb-empty">{{ view.tray.empty }}</view>

        <view v-if="view.tray.list && !fill" class="nb-notes">
          <block v-for="item in view.tray.list" :key="item.key">
            <view v-if="item.kind === 'hint'" class="nb-hint">{{ item.text }}</view>
            <view v-else-if="item.kind === 'kv'" class="nb-kv">{{ item.text }}</view>
            <view v-else class="nb-empty">{{ item.text }}</view>
          </block>
        </view>

        <scroll-view v-else-if="view.tray.list" class="nb-list" scroll-y :show-scrollbar="false" :enhanced="true">
          <block v-for="item in view.tray.list" :key="item.key">
            <view v-if="item.kind === 'row'" class="nb-row" :data-a="item.a" :data-v="item.v" @tap="onTap">
              <text class="nb-no" :class="item.tone ? 'nb-no--' + item.tone : ''">{{ item.no }}</text>
              <view class="nb-row__body">
                <text v-for="word in item.words" :key="word.text" class="nb-w" :class="'nb-w--' + word.tone">{{ word.text }}</text>
                <text v-if="item.quote" class="nb-said">{{ item.quote }}</text>
              </view>
            </view>
            <view v-else-if="item.kind === 'bar'" class="nb-bar">
              <text class="nb-no" :class="item.tone ? 'nb-no--' + item.tone : ''">{{ item.no }}</text>
              <view class="nb-bar__body">
                <text class="nb-said">{{ item.voters }}</text>
                <view class="nb-bar__fill" :class="'nb-c--' + item.color" :style="{ width: item.pct + '%' }" />
              </view>
              <text class="nb-bar__n">{{ item.count }}</text>
            </view>
            <view v-else-if="item.kind === 'hint'" class="nb-hint">{{ item.text }}</view>
            <view v-else-if="item.kind === 'kv'" class="nb-kv">{{ item.text }}</view>
            <view v-else class="nb-empty">{{ item.text }}</view>
          </block>
        </scroll-view>

        <view v-if="view.tray.tools" class="nb-tools">
          <view
            v-for="item in view.tray.chips"
            :key="item.a + item.v"
            class="nb-tool"
            :class="[item.on ? 'nb-tool--on' : '', item.quiet ? 'nb-tool--quiet' : '']"
            hover-class="nt-press-dim"
            :data-a="item.a"
            :data-v="item.v"
            @tap="onTap"
          >
            <image v-if="item.icon" class="nb-tool__img" :src="item.icon" mode="aspectFill" />
            <text v-else-if="item.char" class="nb-tool__ch">{{ item.char }}</text>
            <text class="nb-tool__t">{{ item.label }}</text>
          </view>
        </view>

        <scroll-view v-else-if="view.tray.chips.length" class="nb-aux" scroll-x :show-scrollbar="false" :enhanced="true">
          <view class="nb-aux__row">
            <view
              v-for="item in view.tray.chips"
              :key="item.a + item.v + item.label"
              class="nb-chip"
              :class="[item.on ? 'nb-chip--on' : '', item.quiet ? 'nb-chip--quiet' : '']"
              hover-class="nt-press-dim"
              :data-a="item.a"
              :data-v="item.v"
              @tap="onTap"
            >
              <image v-if="item.icon" class="nb-chip__img" :src="item.icon" mode="aspectFill" />
              <text v-else-if="item.char" class="nb-chip__ch">{{ item.char }}</text>
              <text>{{ item.label }}</text>
            </view>
          </view>
        </scroll-view>

        <view v-if="!fill && !hollow" class="nb-gap" />
      </view>

      <view class="nb-ft">
        <view
          v-for="item in view.tray.foot"
          :key="item.a + item.v"
          class="nb-btn"
          :class="[item.gold ? 'nb-btn--go' : 'nb-btn--gh', view.tray.foot.length === 1 ? 'nb-btn--wide' : '']"
          hover-class="nt-btn--down"
          :data-a="item.a"
          :data-v="item.v"
          @tap="onTap"
        >{{ item.label }}</view>
      </view>
    </view>

    <block v-if="ui.over === 'days'">
      <view class="nb-veil nb-veil--clear" data-a="close" @tap="onTap" />
      <view class="nb-menu nt-anim-pop">
        <view
          v-for="item in view.days"
          :key="item.d"
          class="nb-menu__item"
          :class="{ 'nb-menu__item--on': item.on }"
          hover-class="nt-press-dim"
          data-a="goday"
          :data-v="item.d"
          @tap="onTap"
        >{{ item.label }}</view>
        <view v-if="view.canAddDay" class="nb-menu__item" hover-class="nt-press-dim" data-a="newday" @tap="onTap">进第 {{ view.nextDay }} 天</view>
      </view>
    </block>

    <block v-if="ui.over === 'full'">
      <view class="nb-veil" data-a="close" @tap="onTap" />
      <view class="nb-full nt-anim-rise">
        <view class="nb-full__hd">
          <view class="nb-two">
            <view class="nb-two__item" :class="{ 'nb-two__item--on': ui.by !== 'seat' }" data-a="by" data-v="day" @tap="onTap">按天</view>
            <view class="nb-two__item" :class="{ 'nb-two__item--on': ui.by === 'seat' }" data-a="by" data-v="seat" @tap="onTap">按人</view>
          </view>
          <view class="nb-sp" />
          <view class="nb-lk" data-a="close" @tap="onTap">收起</view>
        </view>
        <scroll-view class="nb-full__list" scroll-y :show-scrollbar="false" :enhanced="true">
          <block v-if="ui.by !== 'seat'">
            <view v-for="day in recap" :key="day.day" class="nb-rd">
              <view class="nb-rd__hd">
                <text class="nb-rd__t serif">{{ day.title }}</text>
                <text v-if="day.sheriff" class="nb-rd__badge">★ {{ day.sheriff }}</text>
              </view>
              <view class="nb-sec nb-sec--first">
                <text class="nb-sec__k">昨夜</text>
                <view class="nb-sec__v"><text :class="day.night.muted ? 'nb-sec__muted' : 'nb-sec__b'">{{ day.night.text }}</text></view>
              </view>
              <view v-if="day.election" class="nb-sec">
                <text class="nb-sec__k">警长</text>
                <view class="nb-sec__v">
                  <text class="nb-sec__b">{{ day.election.title }}</text>
                  <text v-if="day.election.up" class="nb-sec__sub">{{ day.election.up }}</text>
                  <view v-for="bar in day.election.bars" :key="'e' + bar.no" class="nb-vb">
                    <text class="nb-no nb-no--sm">{{ bar.no }}</text>
                    <view class="nb-vb__body">
                      <text class="nb-vb__who">{{ bar.voters }}</text>
                      <view class="nb-vb__track"><view class="nb-vb__fill" :class="{ 'nb-vb__fill--lead': bar.lead }" :style="{ width: bar.pct + '%' }" /></view>
                    </view>
                    <text class="nb-vb__n" :class="{ 'nb-vb__n--lead': bar.lead }">{{ bar.count }}</text>
                  </view>
                </view>
              </view>
              <view v-if="day.speeches.length" class="nb-sec">
                <text class="nb-sec__k">发言</text>
                <view class="nb-sec__v">
                  <view v-for="row in day.speeches" :key="'s' + row.no" class="nb-say">
                    <text class="nb-no nb-no--sm" :class="row.tone ? 'nb-no--' + row.tone : ''">{{ row.no }}</text>
                    <view class="nb-say__body">
                      <text v-for="word in row.words" :key="word.text" class="nb-w" :class="'nb-w--' + word.tone">{{ word.text }}</text>
                      <text v-if="row.quote" class="nb-said">{{ row.quote }}</text>
                    </view>
                  </view>
                </view>
              </view>
              <view v-if="day.outs" class="nb-sec">
                <text class="nb-sec__k">出局</text>
                <view class="nb-sec__v"><text class="nb-sec__b">{{ day.outs }}</text></view>
              </view>
              <view v-if="day.vote" class="nb-sec">
                <text class="nb-sec__k">放逐</text>
                <view class="nb-sec__v">
                  <text class="nb-sec__b">{{ day.vote.title }}</text>
                  <view v-for="bar in day.vote.bars" :key="'v' + bar.no" class="nb-vb">
                    <text class="nb-no nb-no--sm">{{ bar.no }}</text>
                    <view class="nb-vb__body">
                      <text class="nb-vb__who">{{ bar.voters }}</text>
                      <view class="nb-vb__track"><view class="nb-vb__fill" :class="{ 'nb-vb__fill--lead': bar.lead }" :style="{ width: bar.pct + '%' }" /></view>
                    </view>
                    <text class="nb-vb__n" :class="{ 'nb-vb__n--lead': bar.lead }">{{ bar.count }}</text>
                  </view>
                  <text v-if="day.vote.abstain" class="nb-sec__sub">{{ day.vote.abstain }}</text>
                </view>
              </view>
              <view v-if="day.judgment" class="nb-sec">
                <text class="nb-sec__k">判断</text>
                <view class="nb-sec__v"><text class="nb-sec__note">{{ day.judgment }}</text></view>
              </view>
            </view>
          </block>
          <block v-else>
            <view v-for="row in recap" :key="row.no" class="nb-ps" :class="{ 'nb-ps--gone': row.gone }">
              <text class="nb-no" :class="row.tone ? 'nb-no--' + row.tone : ''">{{ row.no }}</text>
              <view class="nb-ps__body">
                <view v-if="row.claim || row.out || row.sheriff" class="nb-ps__tags">
                  <text v-if="row.sheriff" class="nb-tag nb-tag--badge">★ 警长</text>
                  <text v-if="row.claim" class="nb-tag nb-tag--gold">{{ row.claim }}</text>
                  <text v-if="row.out" class="nb-tag nb-tag--out">{{ row.out }}</text>
                </view>
                <view v-for="(line, i) in row.lines" :key="i" class="nb-ps__line">
                  <text v-if="line.day" class="nb-ps__day">{{ line.day }}</text>
                  <text v-if="line.up" class="nb-ps__up">{{ line.up }}</text>
                  <text v-for="word in line.words" :key="word.text" class="nb-w" :class="'nb-w--' + word.tone">{{ word.text }}</text>
                  <text v-if="line.quote" class="nb-said">{{ line.quote }}</text>
                  <text v-if="line.vote" class="nb-ps__vote">{{ line.vote }}</text>
                </view>
                <view v-if="row.heard.length" class="nb-ps__heard">
                  <text v-for="h in row.heard" :key="h.k" class="nb-ps__h">{{ h.k }} <text class="nb-ps__hv">{{ h.v }}</text></text>
                </view>
                <text v-if="row.empty" class="nb-sec__muted">还没有记录</text>
              </view>
            </view>
          </block>
        </scroll-view>
      </view>
    </block>
  </view>
</template>

<style scoped lang="scss">
// 原型按 390 宽画，1px = 2rpx。颜色全用 App.vue 的变量；连线、标记的颜色用 nb-c--* 类给 --c。
.nb-c--wolf { --c: var(--camp-wolf); }
.nb-c--good { --c: var(--camp-villager); }
.nb-c--god { --c: var(--camp-god); }
.nb-c--gold { --c: var(--gold); }
.nb-c--moon { --c: var(--moon); }
.nb-c--lilac { --c: var(--camp-third); }
.nb-c--faint { --c: var(--text-3); }
.nb-c--third { --c: var(--camp-third); }
.nb-c--x { --c: var(--text-2); }

.nb {
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  color: var(--text);
  overflow: hidden;
}

.nb-segs {
  flex: none;
  display: flex;
  align-items: center;
  height: 96rpx;
  padding: 8rpx 28rpx 0;
}

.nb-day {
  flex: none;
  height: 80rpx;
  padding: 0 24rpx;
  margin-right: 20rpx;
  border-radius: 26rpx;
  background: var(--panel);
  font-size: 28rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  white-space: nowrap;
}

.nb-day__caret {
  width: 0;
  height: 0;
  margin-left: 12rpx;
  border: 8rpx solid transparent;
  border-top-color: var(--text-3);
  transform: translateY(4rpx);
}

.nb-seg {
  flex: 1;
  min-width: 0;
  display: flex;
}

.nb-seg__item {
  flex: 1;
  height: 88rpx;
  line-height: 88rpx;
  text-align: center;
  font-size: 29rpx;
  color: var(--text-3);
  position: relative;
  white-space: nowrap;
}

.nb-seg__item--on {
  color: var(--text);
  font-weight: 700;
}

.nb-seg__item--on::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: 8rpx;
  width: 36rpx;
  height: 6rpx;
  border-radius: 4rpx;
  background: var(--gold);
  transform: translateX(-50%);
}

/* 圆桌 */
.nb-table {
  flex: 1;
  min-height: 0;
  position: relative;
}

/* 板子背景图虚化铺在桌子后面，压暗、下沿融进操作区 */
.nb-bg {
  position: absolute;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  overflow: hidden;
  pointer-events: none;
}

.nb-bg__img {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
}

.nb-bg__veil {
  position: absolute;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.08) 80%, var(--bg) 100%);
}

.nb-felt {
  position: absolute;
  border-radius: 50%;
  background: radial-gradient(closest-side, var(--panel-raised) 0, var(--panel) 62%, var(--panel-sunk) 100%);
  border: 4rpx solid var(--ink);
  box-shadow: 0 10rpx 0 var(--ink);
  box-sizing: border-box;
}

/* 有背景图时桌面只是一层很淡的玻璃加一圈描边，后面的图看得清 */
.nb-felt--glass {
  background: radial-gradient(closest-side, rgba(20, 16, 34, 0.08) 0, rgba(20, 16, 34, 0.16) 80%, rgba(20, 16, 34, 0.24) 100%);
  border: 3rpx solid rgba(244, 236, 214, 0.35);
  box-shadow: 0 0 0 3rpx rgba(0, 0, 0, 0.35);
}

.nb-ln {
  position: absolute;
  height: 6rpx;
  transform-origin: 0 50%;
  pointer-events: none;
}

.nb-ln--thin {
  height: 4rpx;
}

.nb-ln__bar {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: 4rpx;
  background: var(--c);
  transform-origin: 0 50%;
}

.nb-ln__bar::after {
  content: '';
  position: absolute;
  right: -16rpx;
  top: 50%;
  width: 0;
  height: 0;
  border-top: 12rpx solid transparent;
  border-bottom: 12rpx solid transparent;
  border-left: 20rpx solid var(--c);
  transform: translateY(-50%);
}

.nb-ln__bar--new {
  animation: nb-grow 220ms ease-out both;
}

@keyframes nb-grow {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}

.nb-hand {
  position: absolute;
  width: 0;
  height: 0;
  border-left: 9px solid transparent;
  border-right: 9px solid transparent;
  border-bottom: 13px solid var(--moon);
  pointer-events: none;
}

.nb-moon {
  position: absolute;
  border-radius: 50%;
  color: var(--ink);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  background:
    radial-gradient(circle at 22% 28%, rgba(190, 165, 110, 0.36) 0 8%, transparent 9%),
    radial-gradient(circle at 78% 20%, rgba(190, 165, 110, 0.28) 0 5%, transparent 6%),
    radial-gradient(circle at 72% 84%, rgba(190, 165, 110, 0.34) 0 10%, transparent 11%),
    radial-gradient(circle at 40% 35%, #fbf3df, #eadcb6);
  border: 4rpx solid var(--ink);
  box-shadow: 0 0 88rpx rgba(242, 179, 61, 0.28);
  box-sizing: border-box;
}

.nb-moon__big {
  font-family: var(--serif);
  font-weight: 900;
  font-size: 60rpx;
  line-height: 1.1;
}

.nb-moon__big--s {
  font-size: 40rpx;
  line-height: 1.25;
}

.nb-moon__small {
  font-size: 26rpx;
  line-height: 1.35;
  margin-top: 8rpx;
  color: #4a3d22;
  max-width: 88%;
  font-weight: 500;
}

.nb-seat {
  /* 不设 transform / z-index：每个座位不自成一层，角标（z-index 3）才盖得住后画的隔壁昵称 */
  position: absolute;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.nb-seat__d {
  position: relative;
  border-radius: 50%;
  /* 筹码：上亮下暗，里面一圈细边 */
  background: radial-gradient(circle at 50% 28%, var(--panel-raised) 0, var(--panel) 58%, var(--panel-sunk) 100%);
  border: 4rpx solid var(--ink);
  box-shadow: inset 0 0 0 5rpx var(--line-strong), 4rpx 6rpx 0 var(--ink);
  color: var(--text);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  transition: transform 120ms ease-out;
}

.nb-seat__n {
  font-family: var(--serif);
  font-weight: 900;
  line-height: 1;
  text-shadow: 0 2rpx 0 var(--ink);
}

.nb-seat__g {
  font-size: 24rpx;
  line-height: 1.1;
  font-weight: 700;
  margin-top: 2rpx;
}

.nb-seat--wolf .nb-seat__d { background: var(--camp-wolf); color: var(--ink); }
.nb-seat--good .nb-seat__d { background: var(--camp-villager); color: var(--ink); }
.nb-seat--god .nb-seat__d { background: var(--camp-god); color: var(--ink); }
.nb-seat--third .nb-seat__d { background: var(--camp-third); color: var(--ink); }
.nb-seat--wolf .nb-seat__d,
.nb-seat--good .nb-seat__d,
.nb-seat--god .nb-seat__d,
.nb-seat--third .nb-seat__d { box-shadow: inset 0 0 0 5rpx rgba(0, 0, 0, 0.16), 4rpx 6rpx 0 var(--ink); }
.nb-seat--wolf .nb-seat__n,
.nb-seat--good .nb-seat__n,
.nb-seat--god .nb-seat__n,
.nb-seat--third .nb-seat__n { text-shadow: none; }
.nb-seat--gone .nb-seat__d { opacity: 0.42; box-shadow: none; }
.nb-seat--sel .nb-seat__d { opacity: 1; transform: scale(1.12); box-shadow: inset 0 0 0 5rpx var(--line-strong), 0 0 0 6rpx var(--moon); }
.nb-seat--tgt .nb-seat__d { opacity: 1; transform: scale(1.12); box-shadow: inset 0 0 0 5rpx var(--line-strong), 0 0 0 6rpx var(--gold); }

.nb-seat__ava {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  border-radius: 50%;
}

.nb-seat__ini {
  font-size: 34rpx;
  font-weight: 700;
  color: var(--text);
}

.nb-seat__pill {
  position: absolute;
  left: 50%;
  bottom: -18rpx;
  transform: translateX(-50%);
  min-width: 52rpx;
  height: 42rpx;
  border-radius: 22rpx;
  border: 4rpx solid var(--ink);
  background: var(--line-strong);
  font-size: 28rpx;
  line-height: 34rpx;
  text-align: center;
  padding: 0 8rpx;
  color: var(--text);
  font-family: var(--serif);
  font-weight: 900;
  box-sizing: border-box;
}

.nb--room .nb-seat--wolf .nb-seat__d { background: var(--line-strong); border: 8rpx solid var(--camp-wolf); }
.nb--room .nb-seat--good .nb-seat__d { background: var(--line-strong); border: 8rpx solid var(--camp-villager); }
.nb--room .nb-seat--god .nb-seat__d { background: var(--line-strong); border: 8rpx solid var(--camp-god); }
.nb--room .nb-seat--third .nb-seat__d { background: var(--line-strong); border: 8rpx solid var(--camp-third); }
.nb--room .nb-seat--wolf .nb-seat__pill { background: var(--camp-wolf); color: var(--ink); }
.nb--room .nb-seat--good .nb-seat__pill { background: var(--camp-villager); color: var(--ink); }
.nb--room .nb-seat--god .nb-seat__pill { background: var(--camp-god); color: var(--ink); }
.nb--room .nb-seat--third .nb-seat__pill { background: var(--camp-third); color: var(--ink); }
.nb-seat__pg { margin-left: 4rpx; font-weight: 800; }

.nb-cap {
  position: absolute;
  top: calc(100% + 8rpx);
  font-size: 24rpx;
  line-height: 28rpx;
  white-space: nowrap;
  font-weight: 600;
  /* 背景图不虚化了，字下面垫一块深色小底，压在亮处也看得清 */
  padding: 2rpx 10rpx;
  border-radius: 999rpx;
  background: rgba(14, 12, 24, 0.72);
}

.nb--room .nb-cap { top: calc(100% + 16rpx); }
.nb-cap--claim { color: var(--gold); }
.nb-cap--me { color: var(--moon); }
.nb-cap--standoff { color: var(--camp-wolf); }

.nb-bdg {
  position: absolute;
  min-width: 44rpx;
  height: 44rpx;
  padding: 0 8rpx;
  border-radius: 22rpx;
  border: 4rpx solid var(--ink);
  font-size: 24rpx;
  line-height: 36rpx;
  font-weight: 800;
  text-align: center;
  color: var(--ink);
  z-index: 3;
  white-space: nowrap;
  box-sizing: border-box;
}

.nb-bdg--v { right: -18rpx; top: -14rpx; background: var(--c); }
/* 被踩 / 被保的次数：一枚小牌压在座位顶上正中，左红右绿，边上的座位也不会出屏 */
.nb-tally {
  position: absolute;
  left: 50%;
  top: -22rpx;
  transform: translateX(-50%);
  display: flex;
  border: 4rpx solid var(--ink);
  border-radius: 22rpx;
  overflow: hidden;
  z-index: 3;
}
.nb-tally__i {
  height: 36rpx;
  line-height: 36rpx;
  padding: 0 10rpx;
  font-size: 22rpx;
  font-weight: 800;
  color: var(--ink);
  background: var(--c);
  white-space: nowrap;
}
.nb-bdg--new { animation: nb-pop 200ms ease-out both; }
.nb-bdg--sh { left: -18rpx; top: -14rpx; background: var(--gold); }
.nb--room .nb-bdg--sh { left: -30rpx; top: 28rpx; }
.nb-seat--tal .nb-bdg--sh { left: -30rpx; top: 28rpx; }
.nb-bdg--x { right: -18rpx; bottom: -8rpx; background: var(--line-strong); color: var(--text); }

@keyframes nb-pop {
  from { transform: scale(0.2); }
  70% { transform: scale(1.2); }
  to { transform: scale(1); }
}

.nb-dot {
  /* 这天发过言：座位左下角一个小白点，不压在下面那行身份字上 */
  position: absolute;
  left: 2rpx;
  bottom: 2rpx;
  width: 16rpx;
  height: 16rpx;
  border-radius: 50%;
  background: var(--text);
  border: 4rpx solid var(--ink);
}

.nb-undo {
  position: absolute;
  right: 24rpx;
  bottom: 8rpx;
  min-width: 96rpx;
  height: 88rpx;
  line-height: 88rpx;
  text-align: center;
  font-size: 28rpx;
  color: var(--text-2);
  z-index: 3;
}

.nb-undo--off { opacity: 0.35; }

/* 底部操作区：高度固定，换步骤时桌子不跳 */
.nb-tray {
  flex: none;
  height: calc(480rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
  background: var(--panel);
  border-top: 4rpx solid var(--ink);
  border-radius: 48rpx 48rpx 0 0;
  padding: 24rpx 32rpx calc(28rpx + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 16rpx;
  position: relative;
  z-index: 4;
}

.nb-hd {
  flex: none;
  display: flex;
  align-items: center;
  min-height: 80rpx;
}

.nb-hd__t {
  font-size: 38rpx;
  font-weight: 900;
  line-height: 1.2;
  white-space: nowrap;
  margin-right: 16rpx;
}

.nb-hd__sub { font-size: 26rpx; color: var(--text-3); white-space: nowrap; margin-right: 8rpx; }
.nb-sp { flex: 1; }

.nb-lk {
  color: var(--moon);
  font-size: 28rpx;
  min-height: 80rpx;
  line-height: 80rpx;
  padding: 0 12rpx;
  white-space: nowrap;
}

.nb-gs { display: flex; align-items: center; }
.nb-gs__em { font-size: 26rpx; color: var(--text-3); margin-right: 8rpx; white-space: nowrap; }

.nb-g {
  width: 80rpx;
  height: 80rpx;
  line-height: 72rpx;
  margin-left: 12rpx;
  text-align: center;
  border-radius: 50%;
  border: 4rpx solid var(--c);
  color: var(--c);
  font-weight: 800;
  font-size: 30rpx;
  box-sizing: border-box;
}

.nb-g--on { background: var(--c); color: var(--ink); border-color: var(--ink); }
.nb-g--sm { width: 68rpx; height: 68rpx; line-height: 60rpx; margin-left: 8rpx; font-size: 26rpx; }
.nb-g__img { width: 100%; height: 100%; border-radius: 50%; display: block; }
.nb-g--on .nb-g__img { opacity: 0.85; }

.nb-br { flex: none; display: flex; gap: 16rpx; height: 88rpx; }

.nb-br__item {
  flex: 1;
  min-width: 0;
  border-radius: 32rpx;
  background: var(--panel-raised);
  color: var(--c);
  font-weight: 800;
  font-size: 34rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  line-height: 1.25;
  border: 4rpx solid transparent;
  box-sizing: border-box;
}

.nb-br__small {
  font-size: 26rpx;
  font-weight: 600;
  max-width: 96%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nb-br__item--on { background: var(--c); color: var(--ink); border-color: var(--ink); }
.nb-br__main { display: flex; align-items: center; max-width: 100%; }

/* 盘狼的颜色：一排圆圈，圈里一个字 */
.nb-br--round { justify-content: space-between; align-items: center; gap: 0; }
.nb-br--round .nb-br__item {
  flex: none;
  width: 88rpx;
  height: 88rpx;
  border-radius: 50%;
  background: transparent;
  border: 5rpx solid var(--c);
  font-size: 38rpx;
}
.nb-br--round .nb-br__item--on { background: var(--c); color: var(--ink); border-color: var(--ink); box-shadow: 4rpx 5rpx 0 var(--ink); }
.nb-br__img { width: 100%; height: 100%; border-radius: 50%; display: block; }
.nb-br--round .nb-br__item { overflow: hidden; }
/* 放图的圆圈选中时外面多一圈颜色，图不被盖住 */
.nb-br--round .nb-br__item--on .nb-br__img { border: 5rpx solid var(--c); box-sizing: border-box; }

.nb-tools { flex: none; display: flex; gap: 16rpx; height: 72rpx; }

/* 写的那句：单独一行，点一下接着改 */
.nb-quote {
  flex: none;
  height: 52rpx;
  line-height: 52rpx;
  padding: 0 20rpx;
  border-radius: 16rpx;
  border-left: 6rpx solid var(--moon);
  background: var(--panel-raised);
  font-size: 26rpx;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nb-tool {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 28rpx;
  border: 3rpx solid var(--line-strong);
  color: var(--text-2);
  font-size: 28rpx;
  font-weight: 600;
  box-sizing: border-box;
  padding: 0 16rpx;
}

.nb-tool__t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nb-tool--on { border-color: var(--text); color: var(--text); background: var(--panel-raised); font-weight: 700; }
.nb-tool--quiet { flex: none; width: 88rpx; padding: 0; border-color: transparent; color: var(--text-3); }

.nb-tool__img,
.nb-tool__ch {
  flex: none;
  width: 44rpx;
  height: 44rpx;
  border-radius: 50%;
  margin-right: 10rpx;
}

.nb-tool__ch {
  line-height: 44rpx;
  text-align: center;
  font-size: 24rpx;
  font-weight: 800;
  background: var(--line-strong);
  color: var(--text);
}

.nb-aux { flex: none; height: 84rpx; white-space: nowrap; }
.nb-aux__row { display: flex; height: 84rpx; }

/* #ifdef H5 */
.nb-aux ::-webkit-scrollbar,
.nb-list ::-webkit-scrollbar,
.nb-full__list ::-webkit-scrollbar {
  display: none;
}
/* #endif */

.nb-chip {
  flex: none;
  display: inline-flex;
  align-items: center;
  height: 84rpx;
  padding: 0 28rpx;
  margin-right: 14rpx;
  border-radius: 42rpx;
  background: var(--panel-raised);
  font-size: 28rpx;
  white-space: nowrap;
  max-width: 276rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  box-sizing: border-box;
}

.nb-chip--on { background: var(--text); color: var(--ink); font-weight: 700; }
.nb-chip__img,
.nb-chip__ch {
  flex: none;
  width: 52rpx;
  height: 52rpx;
  border-radius: 50%;
  margin: 0 12rpx 0 -14rpx;
}
.nb-chip__ch {
  line-height: 52rpx;
  text-align: center;
  font-size: 26rpx;
  font-weight: 800;
  background: var(--line-strong);
  color: var(--text);
}
.nb-chip--quiet { background: transparent; color: var(--text-3); min-width: 80rpx; padding: 0 8rpx; justify-content: center; }
.nb-chip--memo { flex: none; max-width: none; width: 100%; display: block; line-height: 84rpx; margin-right: 0; }
.nb-chip--none { color: var(--text-3); }

.nb-ft { flex: none; display: flex; gap: 20rpx; margin-top: auto; }

.nb-btn {
  height: 84rpx;
  line-height: 76rpx;
  border-radius: 30rpx;
  font-weight: 700;
  font-size: 32rpx;
  padding: 0 32rpx;
  white-space: nowrap;
  text-align: center;
  box-sizing: border-box;
}
.nb-btn--go { flex: 1; background: var(--gold); color: var(--ink); border: 4rpx solid var(--ink); box-shadow: 6rpx 6rpx 0 var(--ink); }
.nb-btn--gh { background: var(--panel-raised); border: 4rpx solid transparent; }
.nb-btn--wide { flex: 1; }

.nb-mid {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}
/* 上下两块空白平分剩下的地方；放不下时缩成 0，从上往下排 */
.nb-gap { flex: 1 1 0; min-height: 0; margin: -8rpx 0; }
.nb-notes { flex: none; }
.nb-mid--slot .nb-notes,
.nb-mid--slot .nb-empty {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  text-align: center;
  border: 3rpx dashed var(--line-strong);
  border-radius: 28rpx;
  padding: 0 32rpx;
}
.nb-mid--slot .nb-notes .nb-empty { flex: none; border: 0; padding: 0; }

.nb-list { flex: 1; min-height: 0; font-size: 29rpx; }

.nb-row {
  display: flex;
  padding: 16rpx 0;
  line-height: 1.6;
  align-items: flex-start;
  border-bottom: 2rpx solid var(--line);
}

.nb-row__body { flex: 1; min-width: 0; margin-left: 20rpx; }
.nb-row__body--col { display: flex; flex-direction: column; }

.nb-no {
  flex: none;
  width: 52rpx;
  height: 52rpx;
  border-radius: 50%;
  background: var(--line-strong);
  font-family: var(--serif);
  font-weight: 900;
  font-size: 28rpx;
  line-height: 52rpx;
  text-align: center;
}

.nb-no--wolf { background: var(--camp-wolf); color: var(--ink); }
.nb-no--good { background: var(--camp-villager); color: var(--ink); }
.nb-no--god { background: var(--camp-god); color: var(--ink); }

.nb-w { font-weight: 700; margin-right: 20rpx; }
.nb-w--wolf { color: var(--camp-wolf); }
.nb-w--good { color: var(--camp-villager); }
.nb-w--gold { color: var(--gold); }
.nb-w--idle { color: var(--text-3); }
.nb-w--faint { color: var(--text-3); }
.nb-said {
  /* 写的那句：在踩 / 保下面单独一行，淡底、左边一道月光色，和下面操作区那条一样 */
  display: block;
  margin-top: 8rpx;
  padding: 4rpx 16rpx;
  border-radius: 12rpx;
  border-left: 6rpx solid var(--moon);
  background: var(--panel-raised);
  color: var(--text);
  font-size: 26rpx;
  line-height: 1.5;
}

.nb-bar { display: flex; align-items: center; font-size: 28rpx; padding: 10rpx 0; }
.nb-bar__body { flex: 1; min-width: 0; line-height: 1.4; display: flex; flex-direction: column; margin: 0 20rpx; }
.nb-bar__fill { height: 12rpx; border-radius: 6rpx; background: var(--c); margin-top: 6rpx; }
.nb-bar__n { font-weight: 700; white-space: nowrap; }

.nb-empty { font-size: 29rpx; color: var(--text-2); line-height: 1.65; }
.nb-hint { color: var(--camp-wolf); font-size: 27rpx; padding: 0 0 8rpx 72rpx; }
.nb-kv { font-size: 29rpx; line-height: 1.6; padding: 10rpx 0; color: var(--text-2); }
.nb-kv__b { color: var(--text); font-weight: 700; }

.nb-ban {
  flex: none;
  display: flex;
  align-items: center;
  background: rgba(242, 179, 61, 0.16);
  border-radius: 28rpx;
  padding: 0 12rpx 0 28rpx;
  font-size: 28rpx;
  height: 88rpx;
}

.nb-ta {
  width: 100%;
  flex: 1;
  min-height: 0;
  height: auto;
  box-sizing: border-box;
  border-radius: 28rpx;
  border: 2rpx solid var(--line);
  background: var(--bg);
  color: var(--text);
  font-size: 32rpx;
  line-height: 1.6;
  padding: 20rpx 28rpx;
}

.nb-ta__ph { color: var(--text-4); }

.nb-veil {
  position: absolute;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 8;
  background: var(--scrim);
}

.nb-veil--clear { background: transparent; }

.nb-menu {
  position: absolute;
  left: 28rpx;
  top: 96rpx;
  z-index: 9;
  min-width: 300rpx;
  max-height: 60%;
  overflow-y: auto;
  background: var(--panel-raised);
  border: 4rpx solid var(--ink);
  border-radius: 32rpx;
  box-shadow: 8rpx 8rpx 0 var(--ink);
}

.nb-menu__item {
  height: 92rpx;
  line-height: 92rpx;
  padding: 0 36rpx;
  font-size: 30rpx;
  border-bottom: 2rpx solid var(--line);
}

.nb-menu__item--on { color: var(--gold); font-weight: 700; }

.nb-full {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  top: 0;
  z-index: 9;
  background: var(--panel);
  border-radius: 48rpx 48rpx 0 0;
  border-top: 4rpx solid var(--ink);
  padding: 28rpx 32rpx 0;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
}

.nb-full__hd { flex: none; display: flex; align-items: center; }
.nb-full__list { flex: 1; min-height: 0; margin-top: 12rpx; padding-bottom: env(safe-area-inset-bottom); }

/* 全部记录 · 按天：一天一张卡，左边一列小标签（昨夜 / 警长 / 发言 / 放逐 / 判断），右边是内容 */
.nb-rd {
  background: var(--panel-raised);
  border-radius: 32rpx;
  padding: 24rpx 28rpx 12rpx;
  margin-top: 20rpx;
}
.nb-rd__hd { display: flex; align-items: center; margin-bottom: 8rpx; }
.nb-rd__t { font-size: 34rpx; font-weight: 900; line-height: 1.3; flex: 1; }
.nb-rd__badge {
  font-size: 24rpx;
  font-weight: 700;
  color: var(--gold);
  border: 2rpx solid var(--gold);
  border-radius: 999rpx;
  padding: 2rpx 18rpx;
  white-space: nowrap;
}
.nb-sec { display: flex; align-items: flex-start; padding: 14rpx 0; border-top: 2rpx solid var(--line); }
.nb-sec--first { border-top: 0; }
.nb-sec__k { flex: none; width: 76rpx; font-size: 24rpx; color: var(--text-3); line-height: 44rpx; letter-spacing: 2rpx; }
.nb-sec__v { flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: 28rpx; line-height: 44rpx; }
.nb-sec__b { font-weight: 700; color: var(--text); }
.nb-sec__sub { font-size: 25rpx; color: var(--text-3); line-height: 1.6; }
.nb-sec__muted { color: var(--text-3); }
.nb-sec__note { color: var(--text-2); }

.nb-no--sm { width: 44rpx; height: 44rpx; line-height: 44rpx; font-size: 24rpx; }

/* 票条：底下一道浅轨道，当选 / 被放逐的那条金色 */
.nb-vb { display: flex; align-items: center; padding: 8rpx 0; }
.nb-vb__body { flex: 1; min-width: 0; display: flex; flex-direction: column; margin: 0 16rpx; }
.nb-vb__who { font-size: 24rpx; color: var(--text-2); line-height: 1.4; }
.nb-vb__track { height: 10rpx; border-radius: 5rpx; background: var(--line); margin-top: 6rpx; overflow: hidden; }
.nb-vb__fill { height: 100%; border-radius: 5rpx; background: var(--text-3); }
.nb-vb__fill--lead { background: var(--gold); }
.nb-vb__n { flex: none; width: 72rpx; text-align: right; font-size: 26rpx; color: var(--text-2); white-space: nowrap; }
.nb-vb__n--lead { color: var(--gold); font-weight: 700; }

.nb-say { display: flex; align-items: flex-start; padding: 6rpx 0; }
.nb-say__body { flex: 1; min-width: 0; margin-left: 16rpx; }

/* 全部记录 · 按人：跳的身份和怎么出局的是两枚小牌，每天一行，最后一行是别人怎么对他 */
.nb-ps { display: flex; align-items: flex-start; padding: 22rpx 0; border-bottom: 2rpx solid var(--line); }
.nb-ps__body { flex: 1; min-width: 0; margin-left: 20rpx; display: flex; flex-direction: column; font-size: 28rpx; line-height: 1.6; }
.nb-ps--gone .nb-no { opacity: 0.45; }
.nb-ps__tags { display: flex; flex-wrap: wrap; margin-bottom: 6rpx; }
.nb-tag { font-size: 24rpx; font-weight: 700; border-radius: 999rpx; padding: 2rpx 18rpx; margin-right: 12rpx; line-height: 40rpx; }
.nb-tag--gold { background: var(--gold); color: var(--ink); }
.nb-tag--out { background: var(--line-strong); color: var(--text-2); }
.nb-tag--badge { color: var(--gold); border: 2rpx solid var(--gold); line-height: 36rpx; }
.nb-ps__line { padding: 2rpx 0; }
.nb-ps__day { font-size: 24rpx; color: var(--text-3); margin-right: 16rpx; }
.nb-ps__up { font-size: 24rpx; color: var(--moon); border: 2rpx solid var(--moon); border-radius: 999rpx; padding: 0 12rpx; margin-right: 16rpx; }
.nb-ps__vote { color: var(--text-2); }
.nb-ps__heard { margin-top: 6rpx; font-size: 24rpx; color: var(--text-3); }
.nb-ps__h { margin-right: 28rpx; }
.nb-ps__hv { color: var(--text-2); font-weight: 700; }

.nb-two { display: flex; background: var(--bg); border-radius: 26rpx; padding: 6rpx; }
.nb-two__item { height: 80rpx; line-height: 80rpx; padding: 0 32rpx; border-radius: 22rpx; font-size: 28rpx; color: var(--text-3); }
.nb-two__item--on { background: var(--text); color: var(--ink); font-weight: 700; }
</style>
