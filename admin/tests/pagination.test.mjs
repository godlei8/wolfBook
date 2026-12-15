// 卡片网格按整行分页：一页放满几行，不会出现「这页还没铺满就到下一页」
import test from 'node:test'
import assert from 'node:assert/strict'
import { gridColumns, gridPageSize } from '../src/utils/pagination.ts'

test('gridColumnsMatchesHowCssAutoFillLaysOutCards', () => {
  // repeat(auto-fill, minmax(320px, 1fr))、间距 24：一行能放下几张
  assert.equal(gridColumns(2040, 320, 24), 6)
  assert.equal(gridColumns(1000, 320, 24), 2)
  assert.equal(gridColumns(1008, 320, 24), 3)
  assert.equal(gridColumns(200, 320, 24), 1)
  assert.equal(gridColumns(0, 320, 24), 1)
})

test('gridPageSizeIsWholeRows', () => {
  assert.equal(gridPageSize(6, 3), 18)
  assert.equal(gridPageSize(3, 3), 9)
  assert.equal(gridPageSize(0, 3), 3)
})
