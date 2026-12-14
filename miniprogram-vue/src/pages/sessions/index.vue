<script setup>
import { ref } from 'vue'
import { onShow, onShareAppMessage } from '@dcloudio/uni-app'
import NavBar from '../../components/NavBar.vue'
import userData from '../../services/user-data'
import { formatDateTime } from '../../utils/format'
import { syncTabBar } from '../../utils/tabbar'
import { showModal } from '../../utils/dialog.js'
import NtDialogHost from '../../components/NtDialogHost.vue'
import { noteCard } from '../../utils/notes/list.js'

const sessions = ref([])

// 新版笔记（座位盘）和旧版笔记（时间线）在同一个列表里，卡片上显示什么、点开去哪一页由 noteCard 定
function buildSessionView(session) {
  const card = noteCard(session)
  return {
    ...session,
    createLabel: formatDateTime(session.createTime),
    updateLabel: formatDateTime(session.updateTime),
    url: card.url,
    countText: card.countText,
    latestTypeLabel: card.label,
    latestPreview: card.preview,
  }
}

async function refreshSessions() {
  try {
    const list = await userData.loadSessions()
    sessions.value = (list || []).map(buildSessionView)
  } catch (error) {
    uni.showToast({ title: error?.message || '笔记加载失败', icon: 'none' })
  }
}

function createSession() {
  uni.navigateTo({ url: '/pages/sessions/edit' })
}

function openSession(item) {
  uni.navigateTo({ url: item.url })
}

function removeSession(id) {
  showModal({
    title: '删除对局',
    content: '确认删除这条笔记吗？删除后不能恢复。',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await userData.deleteSession(id)
        await refreshSessions()
        uni.showToast({ title: '已删除', icon: 'success' })
      } catch (error) {
        uni.showToast({ title: error?.message || '删除失败', icon: 'none' })
      }
    },
  })
}

onShow(() => {
  syncTabBar()
  refreshSessions()
})

// 转发 / 复制链接：笔记是个人的，分享出去的是笔记页本身（对方看到的是自己的笔记）
onShareAppMessage(() => ({ title: '对局笔记：面杀时记座位、站边和票型', path: '/pages/sessions/index' }))
</script>

<template>
  <view class="nt-page nt-page--tab">
    <NavBar wordmark="NOTES" />

    <view class="nt-gutter sx-head">
      <view class="sx-head__row">
        <text class="nt-title">对局笔记</text>
        <view hover-class="nt-btn--down" :hover-stay-time="70" class="nt-btn nt-btn--gold sx-new" @tap="createSession">✎ 记一局</view>
      </view>
      <text class="nt-meta">在座位上点一点：你猜他是什么、他跳了什么、每天票怎么投的，一眼看全场。</text>
    </view>

    <view class="nt-gutter nt-stack sx-body">
      <view v-if="!sessions.length" class="nt-empty">还没有对局笔记。点右上方的「记一局」开始。</view>

      <!-- 一张卡三行：板子名（删除放在右边、不抢眼）· 人数 / 记到第几天 / 更新时间 · 最近一条 -->
      <view v-for="item in sessions" :key="item.sessionId" class="nt-ink sx-card" @tap="openSession(item)">
        <view class="sx-card__top">
          <text class="sx-card__name serif">{{ item.boardName || '未命名对局' }}</text>
          <text class="sx-card__remove" @tap.stop="removeSession(item.sessionId)">删除</text>
        </view>
        <text class="nt-meta">{{ item.playerCount }} 人局 · {{ item.countText }} · {{ item.updateLabel }}</text>
        <view class="sx-card__preview">
          <text class="sx-card__label">{{ item.latestTypeLabel }}</text>
          <text class="sx-card__text">{{ item.latestPreview }}</text>
        </view>
      </view>
    </view>
    <NtDialogHost />
  </view>
</template>

<style scoped lang="scss">
.sx-head {
  padding-top: 8rpx;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8rpx;
}

.sx-head__row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24rpx;
}

/* 页头到第一个区块 32（四个 tab 页同一个值） */
.sx-body {
  margin-top: 32rpx;
}

.sx-card {
  padding: 28rpx 32rpx;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.sx-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
}

.sx-card__name {
  flex: 1;
  min-width: 0;
  font-size: 36rpx;
  font-weight: 900;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sx-card__remove {
  flex-shrink: 0;
  color: var(--text-4);
  font-size: 24rpx;
  padding: 8rpx 0 8rpx 20rpx;
}

.sx-card__preview {
  display: flex;
  align-items: baseline;
  gap: 16rpx;
}

.sx-card__label {
  flex-shrink: 0;
  color: var(--gold);
  font-size: 24rpx;
  font-weight: 700;
}

.sx-card__text {
  flex: 1;
  min-width: 0;
  color: var(--text-soft);
  font-size: 28rpx;
  line-height: 1.6;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
  overflow: hidden;
}

.sx-new {
  height: 76rpx;
  padding: 0 28rpx;
  border-radius: 24rpx;
  font-size: 28rpx;
  box-shadow: 4rpx 4rpx 0 var(--ink);
  flex-shrink: 0;
}
</style>
