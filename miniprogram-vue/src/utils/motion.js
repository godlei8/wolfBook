// 动效里要算的数（纯函数，有单测 tests/motion.test.mjs）。动效只动位置、透明度和数字，
// 所有手机同一条曲线，不因身份或行动不同而不同（零场外）。
import { reactive } from 'vue'

/** 票数跳动的总时长（毫秒）。 */
export const TICK_MS = 700

/** 票数跳动：第 elapsed 毫秒该显示几票。先快后慢，按半票一档（警长 1.5 票），到点正好是最终值。 */
export function tickValue(target, elapsed) {
  const count = Number(target) || 0
  if (count <= 0 || !(elapsed > 0)) return 0
  if (elapsed >= TICK_MS) return count
  const t = elapsed / TICK_MS
  const eased = 1 - (1 - t) ** 3
  return Math.min(count, Math.floor(count * eased * 2) / 2)
}

/** 列表一条条浮上来：第 index 条的 animation-delay。第 8 条以后不再往后推，长列表不用干等。 */
export function enterDelay(index) {
  return `${Math.min(Math.max(Number(index) || 0, 0), 8) * 50}ms`
}

/**
 * 图片加载完再淡入。模板里：class="nt-img-fade" :class="{ 'nt-img--in': fade.loaded[src] }"
 * @load / @error 都调 fade.mark(src)（加载失败也露出来，免得一直透明）。
 */
export function createImageFade() {
  const loaded = reactive({})
  return {
    loaded,
    mark(src) {
      if (src) loaded[src] = true
    },
  }
}
