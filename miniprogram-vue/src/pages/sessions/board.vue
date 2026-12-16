<script setup>
// 对局笔记（圆桌版，线下面杀用）：主体在 components/NotesBoard.vue，整页一屏、不滚。这一页只管读笔记、每次改动后存。
// 存法：先改本页的状态（画面立刻变），0.8 秒内没有新改动再整份保存；离开页面时把没存的存掉。
import { computed, ref } from 'vue'
import { onHide, onLoad, onUnload } from '@dcloudio/uni-app'
import NavBar from '../../components/NavBar.vue'
import NotesBoard from '../../components/NotesBoard.vue'
import api from '../../services/api'
import userData from '../../services/user-data'
import { decodeNote, encodeNote, isNoteV2 } from '../../utils/notes/model.js'
import { createNoteSaver } from '../../utils/notes/saver.js'
import { NOTE_BACKDROP, roleIcons } from '../../utils/notes/board.js'
import { boardFacts } from '../../utils/notes/list.js'

const note = ref(null)
// 从库里选的板子：取角色缩略图（跳身份、狼美人这类标记上用），取不到就写一个字
const board = ref(null)
// 自定义板子的缩略图记在笔记里，板子库的从板子详情取
const icons = computed(() => ({ ...(note.value?.icons || {}), ...roleIcons(board.value) }))
const specials = computed(() => boardFacts(board.value).specials)
// 桌子后面虚化的背景：板子配了背景图用它，自定义板子和没配的用月夜场景图
const backdrop = computed(() => board.value?.backgroundImage || NOTE_BACKDROP)
const loadError = ref('')
const saveState = ref('')
const saver = createNoteSaver({
  save: (value) => userData.saveSession(encodeNote(value, new Date().toISOString())),
  onState: (state) => { saveState.value = state },
})

const title = computed(() => note.value?.boardName || '对局笔记')
const subtitle = computed(() => {
  if (!note.value) return ''
  const state = { saving: '正在保存…', saved: '已保存', failed: '没存上，会再试' }[saveState.value] || ''
  return [`${note.value.playerCount} 人`, state].filter(Boolean).join(' · ')
})

function onChange(next) {
  note.value = next
  saver.touch(next)
}

function flush() {
  saver.flush()
}

onLoad(async (options) => {
  try {
    const session = await userData.getSessionById(options?.id || '')
    if (!session) {
      loadError.value = '这条笔记不在了'
    } else if (!isNoteV2(session)) {
      uni.redirectTo({ url: `/pages/sessions/detail?id=${session.sessionId}` })
    } else {
      note.value = decodeNote(session)
      if (note.value.boardId) {
        api.getBoardDetail(note.value.boardId).then((value) => { board.value = value }).catch(() => {})
      }
    }
  } catch (error) {
    loadError.value = error?.message || '笔记加载失败'
  }
})

onHide(flush)
onUnload(flush)
</script>

<template>
  <view class="nt-page sb-page">
    <NavBar back>
      <view class="sb-nav">
        <text class="sb-nav__title serif">{{ title }}</text>
        <text class="sb-nav__sub">{{ subtitle }}</text>
      </view>
    </NavBar>

    <view v-if="loadError" class="nt-gutter"><view class="nt-empty">{{ loadError }}</view></view>
    <view v-else-if="!note" class="nt-gutter"><view class="nt-empty">正在打开笔记…</view></view>
    <view v-else class="sb-body">
      <NotesBoard :note="note" :icons="icons" :specials="specials" :backdrop="backdrop" @change="onChange" />
    </view>
  </view>
</template>

<style scoped lang="scss">
.sb-page {
  height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.sb-nav {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2rpx;
}

.sb-nav__title {
  font-size: 32rpx;
  font-weight: 900;
  max-width: 360rpx;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sb-nav__sub {
  font-size: 22rpx;
  color: var(--text-2);
}

.sb-body {
  flex: 1;
  min-height: 0;
}
</style>
