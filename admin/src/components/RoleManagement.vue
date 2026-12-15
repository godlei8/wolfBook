<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import PageHeader from './ui/PageHeader.vue'
import RoleEditor from './roles/RoleEditor.vue'
import { api } from '../services/api'
import type { Board, Role, WorldEvent } from '../types'
import { CAMP_META, CAMP_ORDER, type CampKey, MECHANIC_LABELS, campOf, roleAccent } from '../utils/board'
import { resolveMediaUrl } from '../utils/media'
import { checkRole, eventRoleIds } from '../utils/roleCompleteness'
import { clampPage, gridColumns, gridPageSize, paginate } from '../utils/pagination'

const emit = defineEmits<{ changed: [] }>()

// 卡片网格（.grid：minmax(200px, 1fr)、间距 18）一页放满三行，不会没铺满就翻页
const CARD_MIN = 200
const CARD_GAP = 18
const PAGE_ROWS = 3
const filtersEl = ref<HTMLElement | null>(null)
const columns = ref(4)
const page = ref(1)
const pageSize = computed(() => gridPageSize(columns.value, PAGE_ROWS))
let resizeObserver: ResizeObserver | null = null

const loading = ref(false)
const roles = ref<Role[]>([])
const boards = ref<Board[]>([])
const campFilter = ref<CampKey | 'ALL'>('ALL')
const onlyMissingArt = ref(false)
const onlyIncomplete = ref(false)
const worldEvents = ref<WorldEvent[]>([])
// 双向关系提示：打开对方的编辑弹窗时，预先加一行指向这个角色的关系
const prefillRelationTo = ref<number | null>(null)
const keyword = ref('')
// 新建和编辑都在弹窗里：editingId 为 0 表示新建，null 表示没打开
const editingId = ref<number | null>(null)

const counts = computed(() => {
  const result: Record<CampKey, number> = { god: 0, villager: 0, wolf: 0, third: 0 }
  roles.value.forEach((role) => {
    result[campOf(role)] += 1
  })
  return result
})
const missingArt = computed(() => roles.value.filter((role) => !role.fullIllustration).length)
const rolesById = computed(() => new Map(roles.value.map((role) => [role.id, role])))
const castIds = computed(() => eventRoleIds(worldEvents.value))
const completeness = computed(() => new Map(roles.value.map((role) => [role.id, checkRole(role, rolesById.value, castIds.value)])))
const incompleteCount = computed(() => [...completeness.value.values()].filter((item) => !item.complete).length)

function missingOf(role: Role) {
  return completeness.value.get(role.id)?.missing || []
}
const editing = computed(() => (editingId.value ? roles.value.find((role) => role.id === editingId.value) || null : null))
const dialogOpen = computed({
  get: () => editingId.value !== null,
  set: (open: boolean) => {
    if (!open) editingId.value = null
  },
})

const filtered = computed(() => {
  const text = keyword.value.trim()
  return roles.value.filter((role) => {
    if (campFilter.value !== 'ALL' && campOf(role) !== campFilter.value) return false
    if (onlyMissingArt.value && role.fullIllustration) return false
    if (onlyIncomplete.value && completeness.value.get(role.id)?.complete) return false
    if (text && !`${role.name}${role.alias || ''}`.includes(text)) return false
    return true
  })
})

const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)))
const paged = computed(() => paginate(filtered.value, page.value, pageSize.value))

watch([keyword, campFilter, onlyMissingArt, onlyIncomplete], () => {
  page.value = 1
})

watch([() => filtered.value.length, pageSize], ([total, size]) => {
  page.value = clampPage(page.value, size, total)
})

function cardImage(role: Role) {
  return resolveMediaUrl(role.fullIllustration)
}

async function load() {
  loading.value = true
  try {
    const [roleData, boardData, world] = await Promise.all([
      api.getRoles(),
      api.getBoards(),
      // 世界观只用来判断「在编年史里出场」，拿不到也不影响图鉴
      api.getWorld().catch(() => null),
    ])
    roles.value = roleData
    boards.value = boardData
    worldEvents.value = world?.events || []
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '角色加载失败')
  } finally {
    loading.value = false
  }
}

async function onSaved(saved: Role) {
  editingId.value = null
  prefillRelationTo.value = null
  await load()
  emit('changed')
  await askReverseRelations(saved)
}

/** 保存后检查：关系里写到的人，有谁还没写回这个角色；有就问要不要去补第一个。 */
async function askReverseRelations(saved: Role) {
  const pending = (saved.relations || [])
    .map((relation) => rolesById.value.get(relation.roleId))
    .filter((other): other is Role => Boolean(other && !(other.relations || []).some((relation) => relation.roleId === saved.id)))
  if (!pending.length) return
  const names = pending.map((other) => `「${other.name}」`).join('、')
  try {
    await ElMessageBox.confirm(`${names} 还没写和「${saved.name}」的关系，现在去补「${pending[0].name}」吗？`, '补上双向关系', {
      confirmButtonText: `去补「${pending[0].name}」`,
      cancelButtonText: '以后再说',
    })
  } catch {
    return
  }
  prefillRelationTo.value = saved.id
  editingId.value = pending[0].id
}

function openRole(id: number) {
  prefillRelationTo.value = null
  editingId.value = id
}

async function onRemoved() {
  editingId.value = null
  await load()
  emit('changed')
}

onMounted(() => {
  load()
  // 筛选栏和网格一样宽，量它；后台标签页不渲染时 ResizeObserver 不回调，所以先量一次
  const el = filtersEl.value
  if (!el) return
  const measure = () => {
    columns.value = gridColumns(el.clientWidth, CARD_MIN, CARD_GAP)
  }
  measure()
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(measure)
    resizeObserver.observe(el)
  }
})

onBeforeUnmount(() => resizeObserver?.disconnect())
</script>

<template>
  <PageHeader eyebrow="ROLES" title="角色图鉴">
    <template #description>
      {{ roles.length }} 个角色，{{ roles.length - missingArt }} 个有立绘。真名、身世和人物关系会展示在小程序的角色详情里。
    </template>
    <template #actions>
      <button class="nt-btn nt-btn--gold" type="button" @click="openRole(0)">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        新建角色
      </button>
    </template>
  </PageHeader>

  <section ref="filtersEl" class="filters" aria-label="筛选">
    <button type="button" class="nt-chip" :class="{ 'nt-chip--on': campFilter === 'ALL' }" @click="campFilter = 'ALL'">全部 {{ roles.length }}</button>
    <button v-for="camp in CAMP_ORDER" :key="camp" type="button" class="nt-chip" :class="{ 'nt-chip--on': campFilter === camp }" @click="campFilter = camp">
      <span class="nt-dot" :style="{ background: CAMP_META[camp].color }"></span>{{ CAMP_META[camp].label }} {{ counts[camp] }}
    </button>
    <span class="nt-divider"></span>
    <button type="button" class="nt-chip" :class="{ 'nt-chip--on': onlyMissingArt }" :aria-pressed="onlyMissingArt" @click="onlyMissingArt = !onlyMissingArt">只看缺立绘 {{ missingArt }}</button>
    <button type="button" class="nt-chip" :class="{ 'nt-chip--on': onlyIncomplete }" :aria-pressed="onlyIncomplete" @click="onlyIncomplete = !onlyIncomplete">只看设定不完整 {{ incompleteCount }}</button>
    <label class="search">
      <span class="nt-sr-only">搜索角色</span>
      <input v-model="keyword" type="search" class="nt-input" placeholder="搜角色名" />
    </label>
  </section>

  <div class="layout">
    <section class="grid" aria-label="角色">
      <p v-if="loading && !roles.length" class="nt-empty">正在翻图鉴…</p>
      <p v-else-if="!filtered.length" class="nt-empty">没有符合条件的角色</p>
      <button
        v-for="role in paged"
        :key="role.id"
        type="button"
        class="rc"
        :class="{ 'rc--on': editingId === role.id }"
        @click="openRole(role.id)"
      >
        <span class="rc__art" :class="{ 'nt-cardback': !cardImage(role) }">
          <span v-if="missingOf(role).length" class="rc__gap" :title="`缺：${missingOf(role).map((item) => item.label).join('、')}`">缺 {{ missingOf(role).length }} 项</span>
          <img v-if="cardImage(role)" :src="cardImage(role)" alt="" loading="lazy" />
          <span v-else class="rc__missing">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /></svg>
            待上传立绘
          </span>
        </span>
        <span class="rc__foot" :style="{ borderTopColor: roleAccent(role) }">
          <strong class="rc__name">{{ role.name }}</strong>
          <em class="rc__alias" :class="{ 'rc__alias--none': !role.alias }" :title="role.alias || ''">{{ role.alias || '还没有真名' }}</em>
          <span class="rc__tags">
            <i class="rc__tag" :style="{ color: CAMP_META[campOf(role)].color, borderColor: CAMP_META[campOf(role)].color }">{{ CAMP_META[campOf(role)].label }}</i>
            <i class="rc__tag" :class="{ 'rc__tag--none': !role.mechanic }">{{ role.mechanic ? MECHANIC_LABELS[role.mechanic] || role.mechanic : '未设机制' }}</i>
          </span>
        </span>
      </button>
    </section>
  </div>

  <footer v-if="filtered.length" class="pager">
    <span>共 {{ filtered.length }} 个角色，显示 {{ (page - 1) * pageSize + 1 }}–{{ Math.min(page * pageSize, filtered.length) }}</span>
    <div v-if="pageCount > 1" class="pager__btns">
      <button v-for="n in pageCount" :key="n" type="button" class="nt-chip" :class="{ 'nt-chip--on': n === page }" :aria-current="n === page ? 'page' : undefined" @click="page = n">{{ n }}</button>
    </div>
  </footer>

  <el-dialog
    v-model="dialogOpen"
    :title="editingId ? `编辑「${editing?.name || ''}」` : '新建角色'"
    width="min(1000px, 94vw)"
    top="4vh"
    destroy-on-close
    append-to-body
  >
    <RoleEditor
      v-if="dialogOpen"
      :key="`${editingId ?? 'none'}-${prefillRelationTo ?? ''}`"
      :role="editing"
      :boards="boards"
      :roles="roles"
      :world-events="worldEvents"
      :prefill-relation-to="prefillRelationTo"
      @saved="onSaved"
      @removed="onRemoved"
      @close="editingId = null"
    />
  </el-dialog>
</template>

<style scoped>
.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.search {
  margin-left: auto;
  width: 200px;
}

.search .nt-input {
  height: 36px;
  border-radius: 999px;
}

.layout {
  display: flex;
  flex-wrap: wrap;
  gap: 28px;
  align-items: flex-start;
}

.grid {
  flex: 999 1 480px;
  min-width: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 18px;
}

.grid .nt-empty {
  grid-column: 1 / -1;
  margin: 0;
}

.rc {
  padding: 0;
  border-radius: 18px;
  border: 2px solid var(--ink);
  box-shadow: 4px 4px 0 var(--ink);
  background: var(--panel);
  color: var(--text);
  text-align: left;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  cursor: pointer;
  transition: transform 0.1s ease;
}

.rc:hover {
  transform: translateY(-2px);
}

.rc--on {
  border: 3px solid var(--moon);
  box-shadow: 5px 5px 0 var(--ink);
}

.rc__art {
  position: relative;
  aspect-ratio: 3 / 4;
  overflow: hidden;
}

.rc__art img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% 10%;
}

.rc__missing {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--text-3);
  font-size: 12px;
}

.rc__name {
  font: 900 18px var(--serif);
  line-height: 1.25;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 真名常常很长（「奥菲莉亚·……」），最多两行，鼠标停上去看全 */
.rc__alias {
  font-style: normal;
  font-size: 13px;
  line-height: 1.45;
  color: var(--text-2);
  min-height: calc(13px * 1.45 * 2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-all;
}

.rc__alias--none {
  color: var(--text-3);
}

.rc__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.rc__tag {
  font-style: normal;
  font-size: 12px;
  font-weight: 700;
  line-height: 20px;
  padding: 0 8px;
  border-radius: 10px;
  border: 1px solid var(--panel-line);
  color: var(--text-2);
  white-space: nowrap;
}

.rc__tag--none {
  border-style: dashed;
  color: var(--text-3);
}

.rc__gap {
  position: absolute;
  top: 8px;
  left: 8px;
  z-index: 2;
  height: 24px;
  padding: 0 9px;
  border-radius: 12px;
  border: 2px solid var(--ink);
  background: var(--gold);
  color: var(--ink);
  font-size: 12px;
  font-weight: 900;
  display: inline-flex;
  align-items: center;
}

.rc__foot {
  flex: 1;
  min-width: 0;
  padding: 12px 14px 14px;
  border-top: 4px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 6px;
}


.pager {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: var(--text-3);
  font-size: 14px;
}

.pager__btns {
  display: flex;
  gap: 8px;
}
</style>
