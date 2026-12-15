<script setup lang="ts">
// 「玩家」页右侧滑出的单人经历：几个数、常拿到的身份、好人 / 狼人胜率、最近做过的事。
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { api } from '../../services/api'
import type { PlayerDetail } from '../../types'
import { resolveMediaUrl } from '../../utils/media'
import { TAG_LABELS, formatWhen, playerTags, resultLabel, winRate } from '../../utils/players'

const props = defineProps<{ openid: string; today: string }>()
const emit = defineEmits<{ close: [] }>()

const detail = ref<PlayerDetail | null>(null)
const error = ref('')

const KIND_COLORS: Record<string, string> = {
  seat: 'var(--gold)',
  host: 'var(--camp-god)',
  note: 'var(--camp-villager)',
  ask: 'var(--moon)',
  favorite: 'var(--camp-third)',
  join: 'var(--text-3)',
}

async function load() {
  detail.value = null
  error.value = ''
  try {
    detail.value = await api.getPlayerDetail(props.openid)
  } catch (err) {
    error.value = err instanceof Error ? err.message : '没取到这个人的经历'
  }
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => {
  load()
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
watch(() => props.openid, load)

function resultClass(result: string | null) {
  if (result === 'win') return 'win'
  if (result === 'lose') return 'lose'
  return ''
}
</script>

<template>
  <div class="pd-scrim" @click="emit('close')"></div>
  <aside class="pd" role="dialog" aria-label="玩家经历">
    <button class="pd-close nt-iconbtn" type="button" aria-label="关闭" @click="emit('close')">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
    </button>

    <p v-if="error" class="pd-error">{{ error }}</p>
    <p v-else-if="!detail" class="nt-empty">正在翻这个人的记录…</p>

    <template v-else>
      <header class="pd-head">
        <img v-if="detail.player.avatar" class="pd-ava" :src="resolveMediaUrl(detail.player.avatar)" alt="" />
        <span v-else class="pd-ava">{{ (detail.player.nickname || '玩').slice(0, 1) }}</span>
        <div class="pd-who">
          <h3>
            {{ detail.player.nickname || '没起名的玩家' }}
            <span v-for="tag in playerTags(detail.player, today)" :key="tag" class="pd-tag">{{ TAG_LABELS[tag] }}</span>
          </h3>
          <small>{{ formatWhen(detail.player.createTime, today) }}第一次来 · 来过 {{ detail.activeDays }} 天</small>
          <small>最近一次 {{ formatWhen(detail.player.lastActiveTime, today) }}<template v-if="detail.player.lastOpenTime"> · 最近打开 {{ formatWhen(detail.player.lastOpenTime, today) }}</template></small>
        </div>
      </header>

      <div class="pd-grid">
        <div><span>入座</span><strong>{{ detail.player.played }}</strong></div>
        <div><span>开局</span><strong>{{ detail.player.hosted }}</strong></div>
        <div><span>笔记</span><strong>{{ detail.player.notes }}</strong></div>
        <div><span>问问</span><strong>{{ detail.player.asks }}</strong></div>
      </div>

      <section v-if="detail.roles.length">
        <h4>常拿到的身份</h4>
        <div class="pd-roles">
          <span v-for="role in detail.roles" :key="role.role">{{ role.role }}<b>{{ role.count }}</b></span>
        </div>
      </section>

      <section v-if="detail.good.wins + detail.good.losses + detail.wolf.wins + detail.wolf.losses">
        <h4>打完的局里</h4>
        <div class="pd-camp">
          <template v-for="camp in [{ name: '好人', record: detail.good, color: 'var(--camp-villager)' }, { name: '狼人', record: detail.wolf, color: 'var(--camp-wolf)' }]" :key="camp.name">
            <div v-if="camp.record.wins + camp.record.losses">
              <span>{{ camp.name }}</span>
              <i><b :style="{ width: `${winRate(camp.record)}%`, background: camp.color }"></b></i>
              <span class="muted">{{ camp.record.wins }} 胜 {{ camp.record.losses }} 负 · {{ winRate(camp.record) }}%</span>
            </div>
          </template>
        </div>
      </section>

      <section class="pd-tl-wrap">
        <h4>最近在做什么</h4>
        <div class="pd-tl">
          <div v-for="(item, index) in detail.timeline" :key="index" class="pd-tl__row">
            <span class="pd-tl__time">{{ formatWhen(item.time, today) }}</span>
            <span class="pd-tl__dot"><i :style="{ background: KIND_COLORS[item.kind] }"></i></span>
            <div class="pd-tl__body">
              <strong>{{ item.title }}</strong>
              <span v-if="item.detail || item.result">
                {{ item.detail }}<template v-if="item.detail && resultLabel(item.result)"> · </template>
                <span :class="resultClass(item.result)">{{ resultLabel(item.result) }}</span>
              </span>
            </div>
          </div>
        </div>
      </section>
    </template>
  </aside>
</template>

<style scoped>
.pd-scrim {
  position: fixed;
  inset: 0;
  z-index: 40;
  background: rgba(7, 6, 10, 0.66);
}

.pd {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 41;
  width: min(460px, 100vw);
  padding: 26px 26px 30px;
  background: var(--bar-bg);
  border-left: 3px solid var(--ink);
  box-shadow: -6px 0 0 var(--ink);
  display: flex;
  flex-direction: column;
  gap: 18px;
  overflow-y: auto;
  animation: pd-in 0.18s ease-out;
}

@keyframes pd-in {
  from {
    transform: translateX(24px);
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .pd {
    animation: none;
  }
}

.pd-close {
  position: absolute;
  top: 20px;
  right: 20px;
}

.pd-error {
  color: #ffb1a9;
}

.pd-head {
  display: flex;
  gap: 14px;
  align-items: center;
  padding-right: 44px;
}

.pd-ava {
  width: 56px;
  height: 56px;
  flex: none;
  border-radius: 50%;
  border: 2px solid var(--ink);
  background: var(--gold);
  color: var(--ink);
  object-fit: cover;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font: 900 22px var(--serif);
}

.pd-who {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.pd-who h3 {
  margin: 0;
  font: 900 22px var(--serif);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.pd-who small {
  color: var(--text-3);
  font-size: 12px;
}

.pd-tag {
  font: 700 11px var(--sans);
  padding: 2px 8px;
  border-radius: 8px;
  background: var(--warn-bg);
  color: var(--gold);
}

.pd-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
}

.pd-grid div {
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--panel);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.pd-grid span {
  font-size: 11px;
  color: var(--text-3);
}

.pd-grid strong {
  font: 900 20px var(--serif);
}

section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

h4 {
  margin: 0;
  font: 900 15px var(--serif);
}

.pd-roles {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.pd-roles span {
  padding: 5px 10px;
  border-radius: 10px;
  background: var(--panel);
  border: 1px solid var(--panel-line);
  font-size: 13px;
}

.pd-roles b {
  color: var(--gold);
  margin-left: 4px;
}

.pd-camp {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pd-camp div {
  display: grid;
  grid-template-columns: 40px 1fr 132px;
  gap: 10px;
  align-items: center;
  font-size: 13px;
}

.pd-camp i {
  height: 10px;
  border-radius: 5px;
  background: var(--panel-raised);
  overflow: hidden;
  display: block;
}

.pd-camp b {
  display: block;
  height: 100%;
  border-radius: 5px;
}

.muted {
  color: var(--text-3);
}

.pd-tl__row {
  display: grid;
  grid-template-columns: 82px 14px 1fr;
  gap: 10px;
  font-size: 13px;
}

.pd-tl__time {
  color: var(--text-3);
  font-size: 12px;
  padding-top: 2px;
  text-align: right;
}

.pd-tl__dot {
  position: relative;
}

.pd-tl__dot::before {
  content: '';
  position: absolute;
  left: 6px;
  top: 0;
  bottom: 0;
  width: 2px;
  background: var(--panel-line);
}

.pd-tl__dot i {
  position: absolute;
  left: 1px;
  top: 5px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px solid var(--ink);
}

.pd-tl__body {
  padding-bottom: 14px;
  min-width: 0;
}

.pd-tl__body strong {
  display: block;
  word-break: break-all;
}

.pd-tl__body > span {
  color: var(--text-3);
  font-size: 12px;
}

.win {
  color: var(--camp-villager);
  font-weight: 700;
}

.lose {
  color: var(--camp-wolf);
  font-weight: 700;
}
</style>
