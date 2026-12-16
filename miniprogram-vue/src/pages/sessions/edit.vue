<script setup>
import { computed, ref, watch } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import NavBar from '../../components/NavBar.vue'
import PickSheet from '../../components/PickSheet.vue'
import api from '../../services/api'
import userData from '../../services/user-data'
import { isNoteV2 } from '../../utils/notes/model.js'
import { newNoteSession } from '../../utils/notes/list.js'
import { MAX_LINEUP, lineupBoard, lineupGroups, lineupTotal, stepRole } from '../../utils/notes/lineup.js'
import { createImageFade } from '../../utils/motion.js'

// 立绘加载完再淡入
const fade = createImageFade()

const sessionId = ref('')
const sessionMode = ref('library')
const boards = ref([])
const boardsLoading = ref(false)
const boardLoadError = ref('')
const selectedBoardIndex = ref(-1)
const selectedBoardId = ref(0)

const customBoardName = ref('')
const customPlayerCount = ref(12)
const saving = ref(false)

// 自定义板子：从图鉴里点角色组阵容（utils/notes/lineup.js），人数就是阵容加起来；不选角色也能直接填人数
const galleryRoles = ref([])
const galleryError = ref('')
const lineup = ref({})
const lineupCount = computed(() => lineupTotal(lineup.value))
const lineupView = computed(() => lineupGroups(galleryRoles.value, lineup.value))

async function loadGallery() {
  if (galleryRoles.value.length) return
  galleryError.value = ''
  try {
    galleryRoles.value = await api.getRoles()
  } catch (error) {
    galleryError.value = '图鉴没加载出来，点这里重试'
  }
}

// 我坐几号（新建时必选，笔记里不能改；桌上自己的座位下面写「我」）
const mySeat = ref(0)
const seatCount = computed(() => {
  if (sessionMode.value === 'library') return selectedBoard.value?.playerCount || 0
  return lineupCount.value || customPlayerCount.value || 0
})
const seatChoices = computed(() => Array.from({ length: seatCount.value }, (_, i) => i + 1))

function pickMySeat(no) {
  mySeat.value = no
}

function addRole(id) {
  const next = stepRole(lineup.value, id, 1)
  if (next === lineup.value) uni.showToast({ title: `最多 ${MAX_LINEUP} 人`, icon: 'none' })
  lineup.value = next
}

function removeRole(id) {
  lineup.value = stepRole(lineup.value, id, -1)
}

function makeId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`
}

const selectedBoard = computed(() => {
  if (selectedBoardIndex.value < 0 || selectedBoardIndex.value >= boards.value.length) {
    return null
  }
  return boards.value[selectedBoardIndex.value]
})

// 人数变少了，选过的号不在了就清掉
watch(seatCount, (count) => {
  if (mySeat.value > count) mySeat.value = 0
})

const selectedBoardLabel = computed(() => {
  if (boardsLoading.value) {
    return '正在加载板子库...'
  }
  if (selectedBoard.value) {
    return selectedBoard.value.pickerLabel
  }
  if (boardLoadError.value) {
    return '板子库加载失败，请改用自定义或重试'
  }
  if (!boards.value.length) {
    return '暂无可选板子'
  }
  return '点击选择小程序内置板子'
})

const customBoardPreviewName = computed(() => customBoardName.value.trim() || '未命名自定义板子')
const customPlayerLabel = computed(() => (customPlayerCount.value > 0 ? `${customPlayerCount.value} 人局` : '待填写人数'))

function setSessionMode(mode) {
  if (mode === 'custom' && selectedBoard.value) {
    if (!customBoardName.value.trim()) {
      customBoardName.value = selectedBoard.value.name
    }
    customPlayerCount.value = selectedBoard.value.playerCount
    // 从选好的板子切过来：阵容先照着它摆好，再改
    if (!lineupCount.value && !sessionId.value) {
      lineup.value = Object.fromEntries((selectedBoard.value.roles || []).filter((role) => role.roleId).map((role) => [role.roleId, role.count || 1]))
    }
  }
  sessionMode.value = mode
  if (mode === 'custom' && !sessionId.value) loadGallery()
}

// 选板子用夜镇样式的底部面板（components/PickSheet.vue），不用系统的白色滚轮
const pickerOpen = ref(false)
const boardOptions = computed(() => boards.value.map((item) => ({
  key: item.id,
  label: item.name,
  meta: `${item.playerCount} 人${item.difficulty ? ` · ${item.difficulty}` : ''}`,
})))

function openPicker() {
  if (boards.value.length) pickerOpen.value = true
}

function chooseBoard(id) {
  selectedBoardIndex.value = boards.value.findIndex((item) => item.id === id)
  selectedBoardId.value = id
  pickerOpen.value = false
}

function handleCustomBoardNameInput(event) {
  customBoardName.value = event.detail?.value || ''
}

function stepPlayerCount(delta) {
  customPlayerCount.value = Math.min(MAX_LINEUP, Math.max(1, (customPlayerCount.value || 0) + delta))
}

function handleCustomPlayerCountInput(event) {
  const digits = String(event.detail?.value || '').replace(/[^\d]/g, '')
  if (!digits) {
    customPlayerCount.value = 0
    return
  }
  customPlayerCount.value = Math.min(MAX_LINEUP, Math.max(1, Number(digits)))
}

async function loadBoardOptions() {
  boardsLoading.value = true
  boardLoadError.value = ''
  try {
    const data = await api.getBoards({ page: 1, size: 100 })
    boards.value = (data.list || []).map((item) => ({
      ...item,
      pickerLabel: `${item.name} · ${item.playerCount}人${item.difficulty ? ` · ${item.difficulty}` : ''}`,
    }))
    if (selectedBoardId.value) {
      const index = boards.value.findIndex((item) => item.id === selectedBoardId.value)
      selectedBoardIndex.value = index
    }
  } catch (error) {
    boards.value = []
    boardLoadError.value = '板子库加载失败'
    uni.showToast({ title: '板子库加载失败，可使用自定义板子', icon: 'none' })
  } finally {
    boardsLoading.value = false
  }
}

function hydrateSession(session) {
  sessionId.value = session.sessionId
  if (session.boardMode === 'library' && session.boardId) {
    const index = boards.value.findIndex((item) => item.id === session.boardId)
    if (index >= 0) {
      sessionMode.value = 'library'
      selectedBoardIndex.value = index
      selectedBoardId.value = session.boardId
      customBoardName.value = session.boardName || ''
      customPlayerCount.value = session.playerCount || 12
      return
    }
  }

  sessionMode.value = 'custom'
  customBoardName.value = session.boardName || ''
  customPlayerCount.value = session.playerCount || 12
  selectedBoardIndex.value = -1
  selectedBoardId.value = 0
}

function buildSessionPayload() {
  if (sessionMode.value === 'library') {
    if (!selectedBoard.value) {
      uni.showToast({ title: '请选择小程序中的板子', icon: 'none' })
      return null
    }
    return {
      boardMode: 'library',
      boardId: selectedBoard.value.id,
      boardName: selectedBoard.value.name,
      playerCount: selectedBoard.value.playerCount,
      me: mySeat.value <= selectedBoard.value.playerCount ? mySeat.value : 0,
    }
  }

  // 选了阵容：人数就是阵容加起来（改已有笔记时不动阵容）
  const playerCount = !sessionId.value && lineupCount.value ? lineupCount.value : customPlayerCount.value
  if (!Number.isFinite(playerCount) || playerCount <= 0) {
    uni.showToast({ title: '请选角色或填人数', icon: 'none' })
    return null
  }

  return {
    boardMode: 'custom',
    boardId: null,
    boardName: customBoardName.value.trim() || `自定义 · ${playerCount} 人`,
    playerCount,
    me: mySeat.value <= playerCount ? mySeat.value : 0,
  }
}

function boardForNote() {
  if (sessionMode.value === 'library') return selectedBoard.value
  return lineupCount.value ? lineupBoard(galleryRoles.value, lineup.value) : null
}

async function saveSession() {
  if (saving.value) return
  const base = buildSessionPayload()
  if (!base) return
  if (!sessionId.value && !base.me) {
    uni.showToast({ title: '选一下你坐几号', icon: 'none' })
    return
  }

  // 成功后 redirectTo 会卸载本页，saving 保持 true 避免连点生成两条笔记
  saving.value = true
  try {
    const current = sessionId.value ? await userData.getSessionById(sessionId.value) : null
    const now = new Date().toISOString()
    // 新建的都是新版笔记（座位盘 + 票型）；改已有笔记的对局信息时记录原样留着
    const { me, ...info } = base
    const session = current
      ? { sessionId: sessionId.value, ...info, createTime: current.createTime, updateTime: now, records: current.records || [] }
      : newNoteSession({ sessionId: makeId('session'), base, board: boardForNote(), now })
    const saved = await userData.saveSession(session)
    uni.redirectTo({ url: `/pages/sessions/${isNoteV2(saved) ? 'board' : 'detail'}?id=${saved.sessionId}` })
  } catch (error) {
    saving.value = false
    uni.showToast({ title: error?.message || '保存失败', icon: 'none' })
  }
}

function preselectBoard(options) {
  const boardId = Number(options?.boardId || 0)
  let boardName = ''
  try {
    boardName = decodeURIComponent(options?.boardName || '')
  } catch (error) {
    boardName = options?.boardName || ''
  }
  if (boardId > 0) {
    const index = boards.value.findIndex((item) => item.id === boardId)
    if (index >= 0) {
      sessionMode.value = 'library'
      selectedBoardIndex.value = index
      selectedBoardId.value = boardId
      return
    }
  }
  if (boardName) {
    sessionMode.value = 'custom'
    customBoardName.value = boardName
  }
}

async function initialize(options) {
  let editingSession = null
  if (options?.id) {
    try {
      editingSession = await userData.getSessionById(options.id)
    } catch (error) {
      uni.showToast({ title: error?.message || '原笔记不存在，已切换为新建', icon: 'none' })
    }
  }
  await loadBoardOptions()
  if (editingSession) {
    hydrateSession(editingSession)
  } else if (options?.boardId || options?.boardName) {
    // 从法官房间"记笔记"进来时带上板子，直接预选
    preselectBoard(options)
  }
  if (sessionMode.value === 'custom' && !sessionId.value) loadGallery()
}

onLoad((options) => {
  initialize(options)
})
</script>

<template>
  <view class="nt-page nt-page--bar">
    <NavBar back :title="sessionId ? '改对局信息' : '记一局'" />

    <view class="nt-gutter nt-stack se-body">
      <view class="se-modes">
        <text class="nt-chip" :class="{ 'nt-chip--on': sessionMode === 'library' }" @tap="setSessionMode('library')">从板子库选</text>
        <text class="nt-chip" :class="{ 'nt-chip--on': sessionMode === 'custom' }" @tap="setSessionMode('custom')">自定义板子</text>
      </view>

      <block v-if="sessionMode === 'library'">
        <view class="nt-row" @tap="openPicker">
          <view class="se-pick">
            <text class="nt-label">板子</text>
            <text class="se-pick__value" :class="{ 'c-moon': selectedBoard }">{{ selectedBoardLabel }}</text>
          </view>
          <text class="nt-arrow">›</text>
        </view>
        <text v-if="boardLoadError" class="se-error" @tap="loadBoardOptions">{{ boardLoadError }}，点这里重试</text>

        <view v-if="selectedBoard" class="nt-ink se-preview">
          <view class="se-preview__banner">
            <image v-if="selectedBoard.backgroundImage" class="se-preview__bg" :src="selectedBoard.backgroundImage" mode="aspectFill" webp />
            <view
              v-for="art in selectedBoard.lineupArt || []"
              :key="art.roleId"
              class="nt-card se-preview__card"
              :class="`se-preview__card--${art.slot}`"
            >
              <view class="nt-card__frame" :style="{ backgroundColor: art.accent }">
                <image class="nt-card__img nt-img-fade" :class="{ 'nt-img--in': fade.loaded[art.image] }" @load="fade.mark(art.image)" @error="fade.mark(art.image)" :src="art.image" mode="aspectFill" webp />
              </view>
            </view>
            <text class="se-preview__plate serif">{{ selectedBoard.name }}</text>
          </view>
          <view class="se-preview__body">
            <text class="nt-meta">{{ selectedBoard.playerCount }} 人 · {{ selectedBoard.difficulty || '标准' }}{{ selectedBoard.winCondition ? ` · ${selectedBoard.winCondition}` : '' }}</text>
            <view class="se-tokens">
              <view v-for="role in selectedBoard.cardRoles || []" :key="role.roleId" class="nt-token se-token">
                <image v-if="role.portrait" class="nt-token__img" :src="role.portrait" mode="aspectFill" :style="{ borderColor: role.accent }" webp />
                <view v-else class="nt-token__text se-token__text" :style="{ borderColor: role.accent }">{{ role.name.slice(0, 1) }}</view>
                <text v-if="role.count > 1" class="nt-token__count">×{{ role.count }}</text>
              </view>
            </view>
          </view>
        </view>
        <view v-else class="nt-panel">
          <text class="nt-h2">从板子库快速开局</text>
          <text class="nt-meta">选好板子后，人数和阵容直接带进笔记，局中只管记发言、票型和夜间信息。</text>
        </view>
      </block>

      <block v-else>
        <view class="nt-panel">
          <text class="nt-label">板子名称</text>
          <view class="nt-field">
            <input
              :value="customBoardName"
              class="nt-field__input"
              maxlength="20"
              confirm-type="done"
              placeholder="例如：预女猎白 / 机械狼通灵师"
              placeholder-class="nt-placeholder"
              @input="handleCustomBoardNameInput"
            />
          </view>
          <text class="nt-label">玩家人数</text>
          <view v-if="!sessionId && lineupCount" class="se-total">
            <text class="se-total__n serif">{{ lineupCount }}</text>
            <text class="nt-meta">人，按下面的阵容算</text>
          </view>
          <view v-else class="se-count">
            <view hover-class="nt-btn--down" :hover-stay-time="70" class="nt-iconbtn" @tap="stepPlayerCount(-1)">－</view>
            <input
              :value="customPlayerCount > 0 ? String(customPlayerCount) : ''"
              class="se-count__input serif"
              type="number"
              maxlength="2"
              placeholder="12"
              placeholder-class="nt-placeholder"
              @input="handleCustomPlayerCountInput"
            />
            <view hover-class="nt-btn--down" :hover-stay-time="70" class="nt-iconbtn" @tap="stepPlayerCount(1)">＋</view>
            <text class="nt-meta">人</text>
          </view>
        </view>

        <view v-if="!sessionId" class="nt-panel se-lineup">
          <view class="se-lineup__head">
            <text class="nt-label">阵容</text>
            <text class="nt-meta">点角色加一个，最多 {{ MAX_LINEUP }} 人</text>
          </view>
          <text v-if="galleryError" class="se-error" @tap="loadGallery">{{ galleryError }}</text>
          <text v-else-if="!lineupView.length" class="nt-meta">正在打开图鉴…</text>
          <view v-for="group in lineupView" :key="group.key" class="se-group">
            <text class="se-group__t">{{ group.title }}<text v-if="group.count" class="se-group__n"> · {{ group.count }}</text></text>
            <view class="se-grid">
              <view
                v-for="role in group.roles"
                :key="role.id"
                class="se-role"
                :class="['se-role--' + group.key, role.count ? 'se-role--on' : '']"
                hover-class="nt-press-dim"
                @tap="addRole(role.id)"
              >
                <view class="se-role__face">
                  <image v-if="role.icon" class="se-role__img" :src="role.icon" mode="aspectFill" webp />
                  <text v-else class="se-role__ch">{{ role.char }}</text>
                  <text v-if="role.count" class="se-role__n">{{ role.count }}</text>
                </view>
                <text class="se-role__name">{{ role.name }}</text>
                <view v-if="role.count" class="se-role__minus" @tap.stop="removeRole(role.id)">−</view>
              </view>
            </view>
          </view>
        </view>
      </block>

      <view v-if="!sessionId && seatChoices.length" class="nt-panel">
        <text class="nt-label">我坐几号</text>
        <view class="se-seats">
          <text
            v-for="no in seatChoices"
            :key="no"
            class="se-seat serif"
            :class="{ 'se-seat--on': mySeat === no }"
            hover-class="nt-press-dim"
            @tap="pickMySeat(no)"
          >{{ no }}</text>
        </view>
      </view>
    </view>

    <view class="nt-bar">
      <view hover-class="nt-btn--down" :hover-stay-time="70" class="nt-btn nt-btn--gold se-save" :class="{ 'nt-btn--disabled': saving }" @tap="saveSession">
        {{ saving ? '保存中…' : '保存并开始记录' }}
      </view>
    </view>

    <PickSheet
      v-if="pickerOpen"
      title="选板子"
      :options="boardOptions"
      :selected="selectedBoardId"
      @pick="chooseBoard"
      @close="pickerOpen = false"
    />
  </view>
</template>

<style scoped lang="scss">
.se-body {
  margin-top: 16rpx;
}

.se-modes {
  display: flex;
  gap: 16rpx;
}

.se-pick {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
  min-width: 0;
}

.se-pick__value {
  font-size: 30rpx;
  font-weight: 700;
}

.se-error {
  color: var(--camp-wolf);
  font-size: 26rpx;
}

.se-preview {
  overflow: hidden;
}

.se-preview__banner {
  position: relative;
  height: 264rpx;
  background: #1b1724;
  border-bottom: 4rpx solid var(--ink);
  overflow: hidden;
}

.se-preview__bg {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
}

.se-preview__card {
  position: absolute;
  width: 124rpx;
  border-radius: 16rpx;
  box-shadow: 4rpx 4rpx 0 var(--ink);
}

.se-preview__card--l1 {
  left: 330rpx;
  top: 60rpx;
  transform: rotate(-10deg);
}

.se-preview__card--c {
  left: 430rpx;
  top: 32rpx;
  z-index: 2;
}

.se-preview__card--r1 {
  left: 530rpx;
  top: 60rpx;
  transform: rotate(10deg);
}

.se-preview__plate {
  position: absolute;
  left: 0;
  bottom: 0;
  z-index: 3;
  padding: 16rpx 32rpx 14rpx;
  border-top-right-radius: 28rpx;
  background: var(--ink);
  font-size: 40rpx;
  font-weight: 900;
}

.se-preview__body {
  padding: 24rpx 32rpx 32rpx;
  display: flex;
  flex-direction: column;
  gap: 24rpx;
}

.se-tokens {
  display: flex;
  flex-wrap: wrap;
  gap: 18rpx;
  padding-left: 4rpx;
}

.se-token {
  width: 68rpx;
  height: 68rpx;
}

.se-token__text {
  font-size: 28rpx;
}

.se-count {
  display: flex;
  align-items: center;
  gap: 20rpx;
}

.se-count__input {
  width: 140rpx;
  height: 96rpx;
  border-radius: 28rpx;
  background: var(--bg);
  border: 4rpx solid var(--ink);
  color: var(--gold);
  font-size: 48rpx;
  font-weight: 900;
  text-align: center;
  box-sizing: border-box;
}

.se-save {
  flex: 1;
}

.se-seats {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  justify-items: center;
  row-gap: 24rpx;
  margin-top: 20rpx;
}

.se-seat {
  width: 84rpx;
  height: 84rpx;
  line-height: 78rpx;
  border-radius: 50%;
  border: 3rpx solid var(--line-strong);
  box-sizing: border-box;
  text-align: center;
  font-size: 32rpx;
  font-weight: 900;
  color: var(--text-2);
}

.se-seat--on {
  background: var(--moon);
  border-color: var(--ink);
  color: var(--ink);
  box-shadow: 4rpx 5rpx 0 var(--ink);
}

.se-total {
  display: flex;
  align-items: baseline;
  gap: 12rpx;
}

.se-total__n {
  font-size: 56rpx;
  font-weight: 900;
  color: var(--gold);
}

.se-lineup__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}

.se-group {
  margin-top: 20rpx;
}

.se-group__t {
  font-size: 26rpx;
  color: var(--text-2);
  font-weight: 700;
}

.se-group__n {
  color: var(--gold);
}

.se-grid {
  display: flex;
  flex-wrap: wrap;
  margin-top: 14rpx;
  margin-right: -16rpx;
}

.se-role {
  position: relative;
  width: 116rpx;
  margin: 0 16rpx 20rpx 0;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.se-role__face {
  position: relative;
  width: 100rpx;
  height: 100rpx;
  border-radius: 50%;
  border: 4rpx solid var(--line-strong);
  box-sizing: border-box;
  background: var(--panel-sunk);
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0.55;
}

.se-role--on .se-role__face { opacity: 1; box-shadow: 4rpx 5rpx 0 var(--ink); }
.se-role--wolf.se-role--on .se-role__face { border-color: var(--camp-wolf); }
.se-role--god.se-role--on .se-role__face { border-color: var(--camp-god); }
.se-role--villager.se-role--on .se-role__face { border-color: var(--camp-villager); }
.se-role--third.se-role--on .se-role__face { border-color: var(--camp-third); }

.se-role__img {
  width: 100%;
  height: 100%;
  border-radius: 50%;
}

.se-role__ch {
  font-size: 36rpx;
  font-weight: 800;
  color: var(--text);
}

.se-role__n {
  position: absolute;
  right: -10rpx;
  bottom: -6rpx;
  min-width: 40rpx;
  height: 40rpx;
  line-height: 34rpx;
  padding: 0 8rpx;
  box-sizing: border-box;
  border-radius: 20rpx;
  border: 3rpx solid var(--ink);
  background: var(--gold);
  color: var(--ink);
  font-size: 24rpx;
  font-weight: 900;
  text-align: center;
}

.se-role__name {
  margin-top: 8rpx;
  font-size: 24rpx;
  color: var(--text-2);
  white-space: nowrap;
}

.se-role--on .se-role__name { color: var(--text); font-weight: 700; }

.se-role__minus {
  position: absolute;
  left: -6rpx;
  top: -8rpx;
  width: 44rpx;
  height: 44rpx;
  line-height: 38rpx;
  border-radius: 50%;
  border: 3rpx solid var(--ink);
  background: var(--panel-raised);
  color: var(--text);
  font-size: 32rpx;
  font-weight: 900;
  text-align: center;
  box-sizing: border-box;
}
</style>
