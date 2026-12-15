<script setup lang="ts">
// 后台「玩家」页：谁来过、谁常来、来了做什么。活跃 = 打开过小程序（后端按请求记）或做过事（入座、建房、记笔记、问问、收藏）。
// 判断和格式都在 utils/players.ts，这里只管取数和画。
import { computed, onMounted, ref, watch } from 'vue'
import PageHeader from './ui/PageHeader.vue'
import PlayerDrawer from './players/PlayerDrawer.vue'
import { api } from '../services/api'
import type { PlayerOverview, PlayerRow } from '../types'
import { resolveMediaUrl } from '../utils/media'
import { go, route } from '../utils/route'
import {
  FILTERS,
  RANGES,
  TAG_LABELS,
  changeText,
  filterCounts,
  filterPlayers,
  formatWhen,
  funnelRows,
  heatLevel,
  niceMax,
  pageOf,
  percent,
  playerTags,
  sortPlayers,
  type PlayerFilter,
  type SortKey,
} from '../utils/players'

const PAGE_SIZE = 20
const FEATURE_COLORS: Record<string, string> = {
  seat: 'var(--gold)',
  host: 'var(--gold)',
  note: 'var(--camp-villager)',
  ask: 'var(--moon)',
  favorite: 'var(--camp-third)',
}
const FEATURE_UNITS: Record<string, string> = { seat: '局', host: '局', note: '份', ask: '问', favorite: '次' }
const AVATAR_COLORS = ['#f2b33d', '#5fe3e0', '#8fd0a6', '#f7a8cb', '#e9c46a', '#ff7468', '#b8adc9']
const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

const days = ref(7)
const overview = ref<PlayerOverview | null>(null)
const overviewError = ref('')
const players = ref<PlayerRow[]>([])
const today = ref('')
const listError = ref('')
const filter = ref<PlayerFilter>('all')
const keyword = ref('')
const sortKey = ref<SortKey>('lastActiveTime')
const sortDir = ref<'asc' | 'desc'>('desc')
const page = ref(1)
const opened = ref<string | null>(null)
const hover = ref<number | null>(null)

// 两个 tab：统计（#/players）和玩家名单（#/players/list），刷新不丢
const tab = computed(() => route.value.playersTab)
const rangeLabel = computed(() => RANGES.find((range) => range.days === days.value)?.label || `近 ${days.value} 天`)
const totals = computed(() => overview.value?.totals)

async function loadOverview() {
  overviewError.value = ''
  try {
    overview.value = await api.getPlayerOverview(days.value)
  } catch (error) {
    overviewError.value = error instanceof Error ? error.message : '统计没取到'
  }
}

async function loadPlayers() {
  listError.value = ''
  try {
    const result = await api.getPlayers()
    players.value = result.players
    today.value = result.today
  } catch (error) {
    listError.value = error instanceof Error ? error.message : '名单没取到'
  }
}

onMounted(() => {
  loadOverview()
  loadPlayers()
})
watch(days, loadOverview)
watch([filter, keyword], () => {
  page.value = 1
})

// ---------- 走势图 ----------
const CHART = { width: 1100, height: 240, left: 40, right: 12, top: 14, bottom: 28 }
const chart = computed(() => {
  const daily = overview.value?.daily || []
  const max = niceMax(Math.max(0, ...daily.map((day) => Math.max(day.active, day.newPlayers, day.games))))
  const plotW = CHART.width - CHART.left - CHART.right
  const plotH = CHART.height - CHART.top - CHART.bottom
  const step = daily.length ? plotW / daily.length : plotW
  const y = (value: number) => CHART.top + plotH - (plotH * value) / max
  const x = (index: number) => CHART.left + index * step + step / 2
  const line = (pick: (day: (typeof daily)[number]) => number) => daily.map((day, index) => `${x(index)},${y(pick(day))}`).join(' ')
  const labelEvery = daily.length > 45 ? 15 : 5
  return {
    max,
    step,
    plotH,
    grid: [0, 1, 2, 3, 4].map((g) => ({ y: y((max * g) / 4), label: (max * g) / 4 })),
    bars: daily.map((day, index) => ({
      x: CHART.left + index * step + step * 0.2,
      y: y(day.newPlayers),
      w: step * 0.6,
      h: CHART.top + plotH - y(day.newPlayers),
    })),
    active: line((day) => day.active),
    acted: line((day) => day.acted),
    games: line((day) => day.games),
    labels: daily
      .map((day, index) => ({ index, x: x(index), text: `${Number(day.date.slice(5, 7))}/${Number(day.date.slice(8, 10))}` }))
      .filter((label) => (daily.length - 1 - label.index) % labelEvery === 0),
    hits: daily.map((_, index) => ({ x: CHART.left + index * step, w: step })),
  }
})
const hovered = computed(() => {
  const daily = overview.value?.daily || []
  const index = hover.value ?? daily.length - 1
  const day = daily[index]
  if (!day) return null
  const week = WEEKDAYS[(new Date(`${day.date}T00:00:00`).getDay() + 6) % 7]
  return {
    day,
    label: `${Number(day.date.slice(5, 7))}月${Number(day.date.slice(8, 10))}日 周${week}`,
    left: ((CHART.left + index * chart.value.step + chart.value.step / 2) / CHART.width) * 100,
    flip: index > daily.length * 0.7,
  }
})

// ---------- 其余面板 ----------
const features = computed(() =>
  (overview.value?.features || []).map((feature) => ({
    ...feature,
    color: FEATURE_COLORS[feature.key],
    unit: FEATURE_UNITS[feature.key],
    width: percent(feature.users, totals.value?.active || 0),
  })),
)
const funnel = computed(() => funnelRows(overview.value?.funnel || []))
const topBoardMax = computed(() => Math.max(1, ...(overview.value?.games.topBoards || []).map((board) => board.games)))
const heatMax = computed(() => Math.max(0, ...(overview.value?.heat || []).flat()))
const heatDays = computed(() => overview.value?.daily.length || 30)

// ---------- 名单 ----------
const counts = computed(() => filterCounts(players.value, today.value))
const visible = computed(() =>
  sortPlayers(filterPlayers(players.value, filter.value, keyword.value, today.value), sortKey.value, sortDir.value),
)
const paged = computed(() => pageOf(visible.value, page.value, PAGE_SIZE))
const COLUMNS: { key: SortKey; label: string; num?: boolean }[] = [
  { key: 'createTime', label: '第一次来' },
  { key: 'lastActiveTime', label: '最近一次' },
  { key: 'played', label: '入座', num: true },
  { key: 'hosted', label: '开局', num: true },
  { key: 'notes', label: '笔记', num: true },
  { key: 'asks', label: '问问', num: true },
  { key: 'favorites', label: '收藏', num: true },
]

function sortBy(key: SortKey) {
  if (sortKey.value === key) {
    sortDir.value = sortDir.value === 'desc' ? 'asc' : 'desc'
  } else {
    sortKey.value = key
    sortDir.value = 'desc'
  }
}

function avatarColor(openid: string) {
  let hash = 0
  for (const char of openid) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}

function initial(row: PlayerRow) {
  return (row.nickname || '玩').slice(0, 1)
}
</script>

<template>
  <PageHeader
    eyebrow="TOWNSFOLK"
    title="玩家"
    description="谁来过夜镇、谁常来、来了都做什么。只算登录过的玩家；没登录的访客去微信公众平台「数据分析」看。"
  >
    <template v-if="tab === 'stats'" #actions>
      <div class="nt-seg pl-range" role="tablist" aria-label="时间范围">
        <button
          v-for="range in RANGES"
          :key="range.days"
          type="button"
          role="tab"
          :class="{ on: days === range.days }"
          :aria-selected="days === range.days"
          @click="days = range.days"
        >
          {{ range.label }}
        </button>
      </div>
    </template>
  </PageHeader>

  <div class="pl-tabs" role="tablist" aria-label="玩家页">
    <button type="button" role="tab" class="pl-tab" :class="{ on: tab === 'stats' }" :aria-selected="tab === 'stats'" @click="go('players')">统计</button>
    <button type="button" role="tab" class="pl-tab" :class="{ on: tab === 'list' }" :aria-selected="tab === 'list'" @click="go('players/list')">
      玩家名单<span class="pl-count">{{ players.length }}</span>
    </button>
  </div>

  <template v-if="tab === 'stats'">
  <p v-if="overviewError" class="pl-error">{{ overviewError }} <button class="nt-btn nt-btn--ghost nt-btn--small" type="button" @click="loadOverview">再试一次</button></p>

  <section class="pl-stats" aria-label="玩家数">
    <div class="pl-stat">
      <span class="pl-stat__label">玩家总数</span>
      <strong>{{ totals?.players ?? '--' }}</strong>
      <small v-if="totals">{{ rangeLabel }} <span class="up">+{{ totals.newInRange }}</span></small>
    </div>
    <div class="pl-stat">
      <span class="pl-stat__label">今天新来</span>
      <strong>{{ totals?.newToday ?? '--' }}</strong>
      <small v-if="totals">昨天 {{ totals.newYesterday }} · 上周同日 {{ totals.newSameDayLastWeek }}</small>
    </div>
    <div class="pl-stat" title="打开过小程序，或者入座、建房、记笔记、问问、收藏做过任意一件">
      <span class="pl-stat__label">{{ days === 1 ? '今天' : rangeLabel }}活跃</span>
      <strong>{{ totals?.active ?? '--' }}</strong>
      <small v-if="totals">
        做过事的 {{ totals.acted }} 人<template v-if="changeText(totals.active, totals.activePrev)"> · 比上一段
          <span :class="totals.active >= totals.activePrev ? 'up' : 'down'">{{ changeText(totals.active, totals.activePrev) }}</span></template>
      </small>
    </div>
    <div class="pl-stat">
      <span class="pl-stat__label">上过桌</span>
      <strong>{{ totals?.seatedEver ?? '--' }}</strong>
      <small v-if="totals">至少入座或开过一局 · 占 {{ percent(totals.seatedEver, totals.players) }}%</small>
    </div>
    <div class="pl-stat">
      <span class="pl-stat__label">新人第二周还来</span>
      <strong>{{ totals?.retentionCohort ? `${percent(totals.retentionReturned, totals.retentionCohort)}%` : '--' }}</strong>
      <small v-if="totals">{{ totals.retentionCohort ? `上上周新来的 ${totals.retentionCohort} 人里 ${totals.retentionReturned} 人` : '上上周没有新来的人' }}</small>
    </div>
  </section>

  <section class="nt-panel" aria-labelledby="pl-chart-title">
    <div class="pl-head">
      <h2 id="pl-chart-title" class="nt-h2">每天的新来和活跃</h2>
      <span class="pl-sub">近 {{ overview?.daily.length || 30 }} 天</span>
      <div class="pl-keys">
        <span><i style="background: var(--gold)"></i>新来</span>
        <span><i style="background: var(--moon)"></i>活跃</span>
        <span><i class="dash"></i>做过事</span>
        <span><i style="background: var(--camp-wolf)"></i>开局</span>
      </div>
    </div>
    <div class="pl-chart" @mouseleave="hover = null">
      <svg :viewBox="`0 0 ${CHART.width} ${CHART.height}`" role="img" aria-label="每天的新来、活跃和开局数">
        <g v-for="line in chart.grid" :key="line.label">
          <line :x1="CHART.left" :x2="CHART.width - CHART.right" :y1="line.y" :y2="line.y" class="pl-grid" :class="{ base: line.label === 0 }" />
          <text :x="CHART.left - 8" :y="line.y + 4" text-anchor="end" class="pl-axis">{{ line.label }}</text>
        </g>
        <rect v-for="(bar, index) in chart.bars" :key="`b${index}`" :x="bar.x" :y="bar.y" :width="bar.w" :height="bar.h" rx="3" class="pl-bar" :class="{ on: hover === index }" />
        <polyline :points="chart.acted" class="pl-line pl-line--acted" />
        <polyline :points="chart.active" class="pl-line pl-line--active" />
        <polyline :points="chart.games" class="pl-line pl-line--games" />
        <text v-for="label in chart.labels" :key="label.index" :x="label.x" :y="CHART.height - 8" text-anchor="middle" class="pl-axis">{{ label.text }}</text>
        <rect
          v-for="(hit, index) in chart.hits"
          :key="`h${index}`"
          :x="hit.x"
          :y="0"
          :width="hit.w"
          :height="CHART.height - CHART.bottom"
          class="pl-hit"
          @mouseenter="hover = index"
        />
      </svg>
      <div v-if="hovered" class="pl-tip" :class="{ flip: hovered.flip }" :style="{ left: `${hovered.left}%` }">
        <strong>{{ hovered.label }}</strong>
        <span>新来 {{ hovered.day.newPlayers }} · 活跃 {{ hovered.day.active }}</span>
        <span>做过事 {{ hovered.day.acted }} · 开局 {{ hovered.day.games }}</span>
      </div>
    </div>
  </section>

  <div class="pl-row pl-row--wide">
    <section class="nt-panel" aria-labelledby="pl-use-title">
      <div class="pl-head">
        <h2 id="pl-use-title" class="nt-h2">大家来做什么</h2>
        <span class="pl-sub">{{ rangeLabel }}，用过这个功能的人数</span>
      </div>
      <div v-for="feature in features" :key="feature.key" class="pl-use">
        <span>{{ feature.label }}</span>
        <span class="pl-track"><b :style="{ width: `${feature.width}%`, background: feature.color }"></b></span>
        <span class="pl-use__num"><strong>{{ feature.users }}</strong> 人 · {{ feature.count }} {{ feature.unit }}</span>
      </div>
      <p class="pl-note">「活跃」= 打开过小程序，或者入座、建房、记笔记、问问、收藏做过任意一件。打开时间从这一版上线起才开始记，之前的只能看做过的事。</p>
    </section>

    <section class="nt-panel" aria-labelledby="pl-funnel-title">
      <div class="pl-head">
        <h2 id="pl-funnel-title" class="nt-h2">新人走到哪一步</h2>
        <span class="pl-sub">{{ rangeLabel }}新来的 {{ funnel[0]?.users ?? 0 }} 人</span>
      </div>
      <div v-for="(step, index) in funnel" :key="step.key" class="pl-step">
        <span>{{ step.label }}</span>
        <span class="pl-step__track"><span class="pl-step__bar" :style="{ width: `${Math.max(step.width, 6)}%` }">{{ step.users }}</span></span>
        <span class="pl-step__rate"><strong>{{ step.rate }}%</strong>{{ index ? '上一步的' : '' }}</span>
      </div>
    </section>
  </div>

  <div class="pl-row">
    <section class="nt-panel" aria-labelledby="pl-games-title">
      <div class="pl-head">
        <h2 id="pl-games-title" class="nt-h2">对局</h2>
        <span class="pl-sub">{{ rangeLabel }}</span>
      </div>
      <div class="pl-mini">
        <div><span>开局</span><strong>{{ overview?.games.started ?? '--' }}</strong></div>
        <div>
          <span>打完</span>
          <strong>{{ overview?.games.finished ?? '--' }}<small v-if="overview?.games.started"> {{ percent(overview.games.finished, overview.games.started) }}%</small></strong>
        </div>
        <div><span>平均人数</span><strong>{{ overview?.games.started ? overview.games.avgPlayers : '--' }}</strong></div>
        <div><span>有法官 / 无法官</span><strong>{{ overview ? `${overview.games.withJudge} / ${overview.games.withoutJudge}` : '--' }}</strong></div>
      </div>
      <div v-for="(board, index) in overview?.games.topBoards || []" :key="board.name" class="pl-top">
        <span class="pl-top__rank">{{ index + 1 }}</span>
        <span class="pl-top__name">{{ board.name }}</span>
        <span class="pl-track pl-track--thin"><b :style="{ width: `${(board.games / topBoardMax) * 100}%`, background: 'var(--moon)' }"></b></span>
        <span class="pl-top__n">{{ board.games }} 局</span>
      </div>
      <p v-if="overview && !overview.games.topBoards.length" class="nt-empty">这段时间还没人开局。</p>
    </section>

    <section class="nt-panel" aria-labelledby="pl-heat-title">
      <div class="pl-head">
        <h2 id="pl-heat-title" class="nt-h2">大家什么时候开局</h2>
        <span class="pl-sub">近 {{ heatDays }} 天，按开局时间</span>
        <div class="pl-keys">少 <i v-for="level in 4" :key="level" class="pl-heat-key" :class="`lv${level}`"></i> 多</div>
      </div>
      <div class="pl-heat">
        <span></span>
        <span v-for="hour in 24" :key="hour" class="pl-heat__hr">{{ (hour - 1) % 3 === 0 ? hour - 1 : '' }}</span>
        <template v-for="(row, dayIndex) in overview?.heat || []" :key="dayIndex">
          <span class="pl-heat__day">周{{ WEEKDAYS[dayIndex] }}</span>
          <i
            v-for="(value, hour) in row"
            :key="hour"
            :class="`lv${heatLevel(value, heatMax)}`"
            :title="`周${WEEKDAYS[dayIndex]} ${hour} 点：${value} 局`"
          ></i>
        </template>
      </div>
    </section>
  </div>
  </template>

  <section v-else class="nt-panel" aria-label="玩家名单">
    <div class="pl-tools">
      <input v-model="keyword" class="nt-input pl-search" type="search" placeholder="搜昵称" aria-label="搜昵称" />
      <button
        v-for="item in FILTERS"
        :key="item.key"
        type="button"
        class="nt-chip"
        :class="{ 'nt-chip--on': filter === item.key }"
        @click="filter = item.key"
      >
        {{ item.label }} {{ counts[item.key] }}
      </button>
      <span class="pl-sub pl-tools__hint">点一行看这个人的经历</span>
    </div>
    <p v-if="listError" class="pl-error">{{ listError }} <button class="nt-btn nt-btn--ghost nt-btn--small" type="button" @click="loadPlayers">再试一次</button></p>
    <div class="pl-table-wrap">
      <table class="pl-table">
        <thead>
          <tr>
            <th>玩家</th>
            <th v-for="column in COLUMNS" :key="column.key" :class="{ num: column.num, sorted: sortKey === column.key }">
              <button type="button" @click="sortBy(column.key)">
                {{ column.label }}<span v-if="sortKey === column.key">{{ sortDir === 'desc' ? ' ↓' : ' ↑' }}</span>
              </button>
            </th>
            <th>常玩的板子</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in paged.items"
            :key="row.openid"
            tabindex="0"
            :class="{ on: opened === row.openid }"
            @click="opened = row.openid"
            @keydown.enter="opened = row.openid"
          >
            <td>
              <div class="pl-who">
                <img v-if="row.avatar" class="pl-ava" :src="resolveMediaUrl(row.avatar)" alt="" />
                <span v-else class="pl-ava" :style="{ background: avatarColor(row.openid) }">{{ initial(row) }}</span>
                <span class="pl-who__name">{{ row.nickname || '没起名的玩家' }}</span>
                <span v-for="tag in playerTags(row, today)" :key="tag" class="pl-tag" :class="`pl-tag--${tag}`">{{ TAG_LABELS[tag] }}</span>
              </div>
            </td>
            <td class="muted">{{ formatWhen(row.createTime, today) }}</td>
            <td>{{ formatWhen(row.lastActiveTime, today) }}</td>
            <td class="num">{{ row.played || '—' }}</td>
            <td class="num">{{ row.hosted || '—' }}</td>
            <td class="num">{{ row.notes || '—' }}</td>
            <td class="num">{{ row.asks || '—' }}</td>
            <td class="num">{{ row.favorites || '—' }}</td>
            <td class="muted">{{ row.topBoard || '—' }}</td>
          </tr>
        </tbody>
      </table>
      <p v-if="!listError && !visible.length" class="nt-empty">{{ players.length ? '没有对得上的玩家。' : '还没有人登录过。' }}</p>
    </div>
    <div class="pl-foot">
      <span>共 {{ visible.length }} 人，每页 {{ PAGE_SIZE }}</span>
      <span v-if="paged.pages > 1" class="pl-pager">
        <button type="button" class="nt-btn nt-btn--ghost nt-btn--small" :disabled="paged.page <= 1" @click="page = paged.page - 1">上一页</button>
        {{ paged.page }} / {{ paged.pages }}
        <button type="button" class="nt-btn nt-btn--ghost nt-btn--small" :disabled="paged.page >= paged.pages" @click="page = paged.page + 1">下一页</button>
      </span>
    </div>
  </section>

  <PlayerDrawer v-if="opened" :openid="opened" :today="today" @close="opened = null" />
</template>

<style scoped>
.pl-range button {
  flex: none;
}

.pl-tabs {
  display: flex;
  gap: 28px;
  border-bottom: 1px solid var(--panel-line);
}

.pl-tab {
  height: 48px;
  padding: 0 6px;
  border: 0;
  border-bottom: 3px solid transparent;
  background: transparent;
  color: var(--text-2);
  font: 700 16px var(--sans);
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

.pl-tab:hover,
.pl-tab.on {
  color: var(--text);
}

.pl-tab.on {
  border-bottom-color: var(--gold);
}

.pl-tab:focus-visible {
  outline: 2px solid var(--moon);
  outline-offset: 2px;
}

.pl-count {
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: 11px;
  background: var(--panel-raised);
  color: var(--text-2);
  font-size: 12px;
  font-weight: 900;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.pl-tools__hint {
  margin-left: auto;
}

.pl-error {
  margin: 0;
  padding: 12px 16px;
  border-radius: 14px;
  background: var(--danger-bg);
  color: #ffb1a9;
  display: flex;
  align-items: center;
  gap: 12px;
}

.pl-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 16px;
}

.pl-stat {
  padding: 18px 20px;
  border-radius: 20px;
  background: var(--panel);
  border: 2px solid var(--ink);
  box-shadow: 4px 4px 0 var(--ink);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pl-stat__label,
.pl-stat small {
  font-size: 13px;
  color: var(--text-3);
}

.pl-stat small {
  font-size: 12px;
}

.pl-stat strong {
  font: 900 34px var(--serif);
  line-height: 1.1;
}

.up {
  color: var(--camp-villager);
  font-weight: 700;
}

.down {
  color: var(--camp-wolf);
  font-weight: 700;
}

.pl-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 12px;
}

.pl-sub {
  color: var(--text-3);
  font-size: 12px;
}

.pl-keys {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 12px;
  color: var(--text-3);
}

.pl-keys span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.pl-keys i {
  width: 10px;
  height: 10px;
  border-radius: 3px;
  display: inline-block;
}

.pl-keys i.dash {
  height: 0;
  border-top: 2px dashed var(--moon);
  border-radius: 0;
}

.pl-chart {
  position: relative;
}

.pl-chart svg {
  display: block;
  width: 100%;
  height: auto;
}

.pl-grid {
  stroke: var(--panel-line);
  stroke-dasharray: 3 4;
}

.pl-grid.base {
  stroke-dasharray: none;
}

.pl-axis {
  fill: var(--text-3);
  font-size: 11px;
}

.pl-bar {
  fill: var(--gold);
}

.pl-bar.on {
  fill: #f6c86f;
}

.pl-line {
  fill: none;
  stroke-width: 2.5;
  stroke-linejoin: round;
}

.pl-line--active {
  stroke: var(--moon);
}

.pl-line--acted {
  stroke: var(--moon);
  stroke-width: 1.8;
  stroke-dasharray: 5 5;
  opacity: 0.7;
}

.pl-line--games {
  stroke: var(--camp-wolf);
}

.pl-hit {
  fill: transparent;
}

.pl-tip {
  position: absolute;
  top: 6px;
  transform: translateX(12px);
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--panel-raised);
  border: 2px solid var(--ink);
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
  color: var(--text-2);
  pointer-events: none;
  white-space: nowrap;
}

.pl-tip.flip {
  transform: translateX(calc(-100% - 12px));
}

.pl-tip strong {
  color: var(--text);
  font-size: 13px;
}

.pl-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(420px, 1fr));
  gap: 24px;
  align-items: start;
}

.pl-row--wide {
  grid-template-columns: repeat(auto-fit, minmax(460px, 1fr));
}

.pl-use {
  display: grid;
  grid-template-columns: 84px 1fr 120px;
  align-items: center;
  gap: 14px;
  font-size: 14px;
}

.pl-track {
  height: 14px;
  border-radius: 7px;
  background: var(--panel-raised);
  overflow: hidden;
}

.pl-track b {
  display: block;
  height: 100%;
  border-radius: 7px;
}

.pl-track--thin {
  height: 10px;
}

.pl-use__num {
  text-align: right;
  color: var(--text-2);
  font-size: 13px;
}

.pl-use__num strong {
  color: var(--text);
  font-size: 15px;
}

.pl-note {
  margin: 0;
  font-size: 12px;
  color: var(--text-3);
  line-height: 1.6;
  padding: 10px 14px;
  border-radius: 12px;
  background: var(--bar-bg);
  border: 1px dashed var(--line);
}

.pl-step {
  display: grid;
  grid-template-columns: 96px 1fr 76px;
  align-items: center;
  gap: 14px;
  font-size: 14px;
}

.pl-step__bar {
  min-width: 48px;
  height: 34px;
  border-radius: 10px;
  background: linear-gradient(90deg, rgba(242, 179, 61, 0.95), rgba(242, 179, 61, 0.55));
  border: 2px solid var(--ink);
  display: flex;
  align-items: center;
  padding-left: 12px;
  color: var(--ink);
  font-weight: 900;
}

.pl-step__rate {
  text-align: right;
  color: var(--text-3);
  font-size: 12px;
}

.pl-step__rate strong {
  display: block;
  color: var(--text);
  font-size: 15px;
}

.pl-mini {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}

.pl-mini div {
  padding: 12px 14px;
  border-radius: 14px;
  background: var(--panel-raised);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pl-mini span {
  font-size: 12px;
  color: var(--text-3);
}

.pl-mini strong {
  font: 900 22px var(--serif);
}

.pl-mini small {
  margin-left: 6px;
  font: 600 12px var(--sans);
  color: var(--text-3);
}

.pl-top {
  display: grid;
  grid-template-columns: 22px 120px 1fr 56px;
  align-items: center;
  gap: 12px;
  font-size: 14px;
}

.pl-top__rank {
  font: 900 15px var(--serif);
  color: var(--gold);
}

.pl-top__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pl-top__n {
  text-align: right;
  color: var(--text-2);
  font-size: 13px;
}

.pl-heat {
  display: grid;
  grid-template-columns: 36px repeat(24, 1fr);
  gap: 3px;
  font-size: 11px;
  color: var(--text-3);
}

.pl-heat i,
.pl-heat-key {
  height: 22px;
  border-radius: 4px;
  display: block;
  background: rgba(242, 179, 61, 0.06);
}

.pl-heat-key {
  width: 12px;
  height: 12px;
  border-radius: 3px;
}

.pl-heat__hr {
  text-align: center;
}

.pl-heat__day {
  line-height: 22px;
}

.lv1 {
  background: rgba(242, 179, 61, 0.28) !important;
}

.lv2 {
  background: rgba(242, 179, 61, 0.5) !important;
}

.lv3 {
  background: rgba(242, 179, 61, 0.75) !important;
}

.lv4 {
  background: var(--gold) !important;
}

.pl-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

.pl-search {
  flex: 0 1 280px;
  height: 38px;
}

.pl-table-wrap {
  overflow-x: auto;
}

.pl-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}

.pl-table th {
  text-align: left;
  font-weight: 600;
  color: var(--text-3);
  font-size: 12px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--panel-line);
  white-space: nowrap;
}

.pl-table th button {
  border: 0;
  background: none;
  padding: 0;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.pl-table th.sorted,
.pl-table th button:hover {
  color: var(--text);
}

.pl-table td {
  padding: 11px 12px;
  border-bottom: 1px solid var(--panel-line);
  white-space: nowrap;
}

.pl-table .num {
  text-align: right;
}

.pl-table tbody tr {
  cursor: pointer;
}

.pl-table tbody tr:hover td,
.pl-table tbody tr.on td {
  background: var(--panel-raised);
}

.pl-table tbody tr:focus-visible {
  outline: 2px solid var(--moon);
  outline-offset: -2px;
}

.muted {
  color: var(--text-3);
}

.pl-who {
  display: flex;
  align-items: center;
  gap: 10px;
}

.pl-who__name {
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pl-ava {
  width: 34px;
  height: 34px;
  flex: none;
  border-radius: 50%;
  border: 2px solid var(--ink);
  object-fit: cover;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 900;
  color: var(--ink);
}

.pl-tag {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 8px;
  font-weight: 700;
}

.pl-tag--new {
  background: var(--ok-bg);
  color: var(--camp-villager);
}

.pl-tag--host {
  background: var(--warn-bg);
  color: var(--gold);
}

.pl-tag--gone {
  background: var(--panel-raised);
  color: var(--text-3);
}

.pl-foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: var(--text-3);
  font-size: 12px;
}

.pl-pager {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}
</style>
