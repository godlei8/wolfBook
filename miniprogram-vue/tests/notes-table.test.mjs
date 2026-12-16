import test from 'node:test'
import assert from 'node:assert/strict'
import { createNote, dayOf, decodeNote, encodeNote, sayOf, seatOf } from '../src/utils/notes/model.js'
import { act, initialUi, isFollowing, onLiveChange, restoreMarks, tableView } from '../src/utils/notes/table.js'
import { recapByDay, recapBySeat } from '../src/utils/notes/recap.js'
import { roomStage } from '../src/utils/notes/speech.js'

const NOW = '2026-12-16T12:00:00.000Z'
const fresh = (n = 12) => createNote({
  sessionId: 's1', boardMode: 'custom', boardName: '周五局', playerCount: n, wolves: 4, claims: ['预言家', '女巫', '猎人', '白痴', '平民'], now: NOW,
})

// 一路点下去：steps 是 [动作, 值]，返回最后的笔记和画面状态，并数一共点了几下
function run(note, ui, steps, ctx = {}) {
  let state = { note, ui }
  for (const [a, v] of steps) state = act(state.note, state.ui, a, v, ctx)
  return state
}
const seat = (no) => ['seat', no]

test('aFreshFaceToFaceNoteStartsAtTheSheriffElection', () => {
  const note = fresh()
  assert.equal(initialUi(note).stage, 'el')
  const view = tableView(note, { ...initialUi(note), pick: '' })
  assert.deepEqual(view.stages.map((s) => s.label), ['警长', '昨夜', '发言', '投票', '盘狼'])
  assert.equal(view.seats.length, 12)
  assert.deepEqual(view.tray.foot.map((b) => b.label), ['这局不选警长'])
})

test('mySeatIsChosenWhenCreatingTheNoteAndShowsAsMeUnderTheSeat', () => {
  // 新建时选了我坐几号：打开不再问，座位下面写「我」（跳了身份是「我 · 预言家」）
  const note = createNote({ ...fresh(), me: 7, now: NOW })
  assert.equal(note.me, 7)
  const ui = initialUi(note)
  assert.deepEqual([ui.stage, ui.pick], ['el', ''], '打开就是警长竞选，不弹问题')
  let view = tableView(note, ui)
  assert.deepEqual([view.seats[6].cap, view.seats[6].capTone], ['我', 'me'])
  assert.equal(initialUi(fresh()).pick, '', '没选也不问')
  let { note: n, ui: u } = run(note, { ...ui, stage: 'say' }, [seat(7), ['panel', 'claim'], ['claim', '预言家']])
  assert.deepEqual([tableView(n, u).seats[6].cap, tableView(n, u).seats[6].capTone], ['我 · 预言家', 'claim'])
  // 笔记里没有改「我」的地方：「更多」里没有「这是我」，「第 N 天」菜单里也没有
  ;({ note: n, ui: u } = run(n, u, [['panel', 'more']]))
  assert.deepEqual(tableView(n, u).tray.chips.map((c) => c.a), ['boom', 'pick', 'sheriff', 'panel'])
  assert.equal(tableView(n, { ...u, over: 'days' }).meLabel, undefined)
  assert.equal(n.me, 7)
  assert.equal(createNote({ ...fresh(), me: 99, now: NOW }).me, 0, '超出人数的不认')
  // 房间里「我」是这局里自己的座位
  const room = tableView(fresh(), initialUi(fresh()), { room: true, me: 4, names: { 2: '夜行者f9df' } })
  assert.equal(room.seats[3].capTone, 'me')
  // 房间里座位下面不写昵称（太占地方，头像就够了），只写「我」和跳的身份
  assert.equal(room.seats[1].cap, '')
})

test('stepOnTwoAndEightVouchForNineThenNextTakesFiveTaps', () => {
  // 设计稿的目标：「5 号发言，踩 2、8，保 9，下一位」5 下
  const note = fresh()
  let { note: n, ui } = run(note, { ...initialUi(note), pick: '', stage: 'say' }, [])
  ;({ note: n, ui } = run(n, ui, [seat(5), seat(2), seat(8), ['brush', 'good'], seat(9)]))
  assert.deepEqual(sayOf(n, 1, 5).tags, ['踩 2', '踩 8', '好 9'])
  assert.deepEqual(dayOf(n, 1).spoke, [5])
  const view = tableView(n, ui)
  assert.deepEqual([view.seats[1].mark.text, view.seats[8].mark.text], ['踩', '保'])
  assert.equal(view.lines.length, 3, '从 5 号连到 2、8、9 号')
  assert.equal(view.hand, 5, '月亮上的指针指着发言人')
  assert.equal(view.tray.foot.at(-1).label, '下一位，6 号')
  ;({ note: n, ui } = act(n, ui, 'next'))
  assert.equal(ui.sp, 6)
  assert.deepEqual(dayOf(n, 1).spoke, [5, 6])
  assert.equal(tableView(n, ui).tray.foot[0].label, '上一位')
})

test('backThenNextReturnsToTheSameSpeakerEvenIfNothingWasNoted', () => {
  // 记好 12 号，下一位到 1 号（什么都没记），上一位回 12 号，再下一位还是 1 号，不跳到 2 号
  const note = fresh()
  let { note: n, ui } = run(note, { ...initialUi(note), pick: '', stage: 'say' }, [seat(12), seat(3), ['next']])
  assert.equal(ui.sp, 1)
  ;({ note: n, ui } = run(n, ui, [['prev']]))
  assert.equal(ui.sp, 12)
  assert.equal(tableView(n, ui).tray.foot.at(-1).label, '下一位，1 号')
  ;({ note: n, ui } = run(n, ui, [['next']]))
  assert.equal(ui.sp, 1)
  ;({ note: n, ui } = run(n, ui, [['next']]))
  assert.equal(ui.sp, 2, '走到头了再接着找没发过言的')
})

test('aSeatIsNeverBothSteppedOnAndVouchedForAndTappingAgainUndoes', () => {
  const note = fresh()
  let { note: n, ui } = run(note, { ...initialUi(note), pick: '', stage: 'say' }, [seat(3), seat(7), ['brush', 'good'], seat(7)])
  assert.deepEqual(sayOf(n, 1, 3).tags, ['好 7'], '保了就不再是踩')
  ;({ note: n, ui } = act(n, ui, 'seat', 7))
  assert.deepEqual(sayOf(n, 1, 3).tags, [], '再点一次取消')
  ;({ note: n, ui } = run(n, ui, [['idle'], ['write'], ['input', '警徽流 4、11'], ['save']]))
  assert.deepEqual(sayOf(n, 1, 3), { tags: ['划水'], text: '警徽流 4、11' })
  // 写的那句单独一行放在踩 / 保下面，按钮上只写「改一句」
  assert.equal(tableView(n, ui).tray.quote, '警徽流 4、11')
  assert.equal(tableView(n, ui).tray.chips.find((c) => c.a === 'write').label, '改一句')
  ;({ note: n, ui } = run(n, ui, [['write'], ['input', '改掉了'], ['cancel']]))
  assert.equal(sayOf(n, 1, 3).text, '警徽流 4、11', '取消退回打开时的那句')
})

test('aSeerClaimBringsGoldAndKillAndVouchingForHimIsTakingHisSide', () => {
  const note = fresh()
  let { note: n, ui } = run(note, { ...initialUi(note), pick: '', stage: 'say' }, [seat(3), ['panel', 'claim'], ['claim', '预言家']])
  assert.equal(seatOf(n, 3).claim, '预言家')
  assert.equal(ui.brush, 'gold', '跳了预言家，先记他发的金水')
  assert.deepEqual(tableView(n, ui).tray.brushes.map((b) => b.label), ['金水', '查杀', '踩', '保'])
  ;({ note: n, ui } = run(n, ui, [seat(1), ['brush', 'kill'], seat(10), ['moon'], seat(4), ['brush', 'good'], seat(3)]))
  assert.deepEqual(sayOf(n, 1, 3).tags, ['跳 预言家', '金水 1', '查杀 10'])
  assert.deepEqual(sayOf(n, 1, 4).tags, ['站 3'], '保一个跳了预言家的人记成站边')
  const words = recapByDay(n)[0].speeches.find((s) => s.no === 4).words
  assert.deepEqual(words.map((w) => w.text), ['站边 3'])
  // 先保了 6 号，6 号后来才跳预言家：那一笔跟着变成站边
  ;({ note: n, ui } = run(n, ui, [['moon'], seat(2), ['brush', 'good'], seat(6), ['moon'], seat(6), ['panel', 'claim'], ['claim', '预言家']]))
  assert.deepEqual(sayOf(n, 1, 2).tags, ['站 6'])
  // 没有预言家的板子：跳通灵师的人一样报金水、查杀
  const psychic = run(fresh(), { ...initialUi(fresh()), pick: '', stage: 'say' }, [seat(8), ['panel', 'claim'], ['claim', '通灵师'], seat(5)])
  assert.deepEqual(sayOf(psychic.note, 1, 8).tags, ['跳 通灵师', '金水 5'])
})

test('anExileVoteIsTargetFirstThenVotersWithTheSheriffWorthOneAndAHalf', () => {
  const note = { ...fresh(), seats: { 3: { sheriff: true } } }
  let { note: n, ui } = run(note, { ...initialUi(note), pick: '', stage: 'vote' }, [seat(8), seat(1), seat(4), seat(6), ['other'], seat(3), seat(2), seat(8)])
  assert.deepEqual(dayOf(n, 1).votes, [{ target: 8, voters: [1, 4, 6] }, { target: 3, voters: [2, 8] }], '点「换一个被投的」再记下一组')
  assert.equal(dayOf(n, 1).open, true, '没记完的票也存着')
  ;({ note: n, ui } = run(n, ui, [['other'], seat(8), seat(3)]))
  assert.deepEqual(dayOf(n, 1).votes[0], { target: 8, voters: [1, 4, 6, 3] }, '警长 3 号投 8 号')
  ;({ note: n, ui } = act(n, ui, 'restab'))
  assert.deepEqual(dayOf(n, 1).abstain, [5, 7, 9, 10, 11, 12])
  assert.equal(tableView(n, ui).tray.foot[0].label, '8 号被放逐，记下')
  ;({ note: n, ui } = act(n, ui, 'vodone'))
  assert.deepEqual(dayOf(n, 1).votes, [{ target: 8, voters: [1, 4, 6, 3], weight: 4.5 }, { target: 3, voters: [2, 8], weight: 2 }])
  assert.deepEqual([dayOf(n, 1).exiled, dayOf(n, 1).open, seatOf(n, 8).out], [8, false, 'exile'])
  assert.equal(tableView(n, ui).moon.big, '8 号')
  ;({ note: n, ui } = act(n, ui, 'voredo'))
  assert.deepEqual([dayOf(n, 1).exiled, seatOf(n, 8).out, dayOf(n, 1).open], [0, '', true], '改票：放逐撤回')
})

test('aTiedVoteExilesNobody', () => {
  const note = fresh(6)
  const { note: n, ui } = run(note, { ...initialUi(note), pick: '', stage: 'vote' }, [seat(1), seat(2), ['other'], seat(4), seat(5), ['restab']])
  assert.equal(tableView(n, ui).tray.foot[0].label, '平票，没人出局')
  const done = act(n, ui, 'vodone')
  assert.equal(dayOf(done.note, 1).exiled, 0)
  assert.equal(tableView(done.note, done.ui).moon.big, '平票')
})

test('theSheriffElectionKnowsWhoWentUpAndOnlyTheOthersVote', () => {
  const note = fresh()
  let { note: n, ui } = run(note, { ...initialUi(note), pick: '' }, [['pick', 'up'], seat(3), seat(9), seat(9), ['unpick']])
  assert.deepEqual([dayOf(n, 1).election.up, dayOf(n, 1).election.off], [[3, 9], [9]])
  ;({ note: n, ui } = run(n, ui, [seat(1), seat(3), seat(1), seat(2), seat(4), seat(9)]))
  assert.deepEqual(dayOf(n, 1).election.votes, [{ target: 3, voters: [1, 2, 4] }], '先点警上的人，再点投他的人；上过警的人（含退水）不能投')
  ;({ note: n, ui } = act(n, ui, 'eldone'))
  assert.deepEqual([dayOf(n, 1).election.elected, seatOf(n, 3).sheriff, ui.stage], [3, true, 'night'])
  // 只想记谁当选：点他，再点金色按钮
  const quick = run(fresh(), { ...initialUi(fresh()), pick: '' }, [seat(5)])
  assert.equal(tableView(quick.note, quick.ui).tray.foot[0].label, '5 号当警长')
  assert.equal(seatOf(act(quick.note, quick.ui, 'eldone').note, 5).sheriff, true)
})

test('lastNightAndANewDay', () => {
  const note = { ...fresh(), seats: { 3: { sheriff: true } } }
  let { note: n, ui } = run(note, { ...initialUi(note), pick: '', stage: 'night' }, [seat(7), seat(2), seat(2)])
  assert.deepEqual([dayOf(n, 1).dead, seatOf(n, 7).out, seatOf(n, 7).outDay], [[7], 'night', 1])
  assert.equal(tableView(n, ui).moon.big, '7 号')
  assert.equal(tableView(n, ui).tray.foot[0].label, '开始发言')
  ;({ note: n, ui } = run(n, ui, [['stage', 'say']]))
  assert.equal(tableView(n, ui).tray.foot[0].label, '从 4 号开始', '有警长从警长下一位开始')
  ;({ note: n, ui } = run(n, ui, [['newday']]))
  assert.deepEqual([n.days, ui.day, ui.stage, dayOf(n, 1).sheriff], [2, 2, 'night', 3], '新的一天从昨夜开始，前一天的警长记下')
  ;({ note: n, ui } = run(n, ui, [['peace']]))
  assert.equal(dayOf(n, 2).peace, true)
  const view = tableView(n, ui)
  assert.equal(view.seats[6].gone, true, '7 号已出局')
  assert.ok(!view.stages.some((s) => s.k === 'el'), '第 2 天没竞选就不显示警长')
})

test('paintingGuessesAndTheWolfPitInTheMoon', () => {
  const note = fresh()
  const { note: n, ui } = run(note, { ...initialUi(note), pick: '', stage: 'pan' }, [seat(2), seat(5), ['paint', 'good'], seat(9), ['paint', 'x'], seat(5)])
  assert.deepEqual([seatOf(n, 2).guess, seatOf(n, 5).guess, seatOf(n, 9).guess], ['wolf', '', 'good'])
  assert.deepEqual(tableView(n, ui).moon, { big: '1 / 4', small: '狼坑，还差 3 个', compact: false })
})

test('aBoardWithAWolfBeautyCanMarkSomeoneAsTheBeauty', () => {
  const note = { ...fresh(), specials: [{ name: '狼美人', camp: 'wolf' }] }
  const icons = { 狼美人: 'https://img/beauty.webp', 预言家: 'https://img/seer.webp' }
  // 发言时「我看他」多一个美
  let { note: n, ui } = run(note, { ...initialUi(note), pick: '', stage: 'say' }, [seat(4), ['guess', '狼美人']], { icons })
  let view = tableView(n, ui, { icons })
  assert.deepEqual(view.tray.guesses.map((g) => g.short), ['狼', '好', '神', '美'])
  assert.deepEqual(view.tray.guesses[3], { a: 'guess', v: '狼美人', short: '美', name: '狼美人', tone: 'wolf', icon: 'https://img/beauty.webp', on: true }, '有缩略图圆圈里放图')
  assert.deepEqual([view.seats[3].guess, view.seats[3].guessShort], ['wolf', '美'], '座位按狼的颜色涂、写「美」')
  // 跳身份的按钮带缩略图，没有图的写一个字
  ;({ note: n, ui } = run(n, ui, [['panel', 'claim']]))
  view = tableView(n, ui, { icons })
  const seer = view.tray.chips.find((c) => c.v === '预言家')
  const witch = view.tray.chips.find((c) => c.v === '女巫')
  assert.deepEqual([seer.icon, seer.char, witch.icon, witch.char], ['https://img/seer.webp', '预', '', '女'])
  // 盘狼的颜色里也有美，狼坑把她算进去
  ;({ note: n, ui } = run(n, { ...ui, stage: 'pan', panel: '' }, [['paint', '狼美人'], seat(9)]))
  view = tableView(n, ui, { icons })
  assert.deepEqual(view.tray.brushes.map((b) => [b.label, b.icon]), [['狼', ''], ['好', ''], ['神', ''], ['美', 'https://img/beauty.webp'], ['擦', '']])
  assert.equal(view.tray.round, true, '盘狼的颜色是一排圆圈')
  assert.equal(seatOf(n, 9).guess, '狼美人')
  assert.deepEqual(view.moon, { big: '2 / 4', small: '狼坑，还差 2 个', compact: false })
})

test('everythingSurvivesSavingAndReopening', () => {
  const note = fresh()
  const { note: n } = run(note, { ...initialUi(note), pick: '', stage: 'say' }, [seat(5), seat(2), ['next'], seat(9)])
  const back = decodeNote(encodeNote({ ...n, me: 5 }, NOW))
  assert.deepEqual([back.me, sayOf(back, 1, 5).tags, sayOf(back, 1, 6).tags, dayOf(back, 1).spoke], [5, ['踩 2'], ['踩 9'], [5, 6]])
  assert.equal(initialUi(back).stage, 'say', '打到一半的笔记从发言开始')
})

test('theRecapByDayAndBySeat', () => {
  const note = { ...fresh(6), seats: { 4: { claim: '预言家' } } }
  let { note: n, ui } = run(note, { ...initialUi(note), pick: '', stage: 'say' }, [seat(4), seat(2), ['moon'], seat(1), seat(2), ['brush', 'good'], seat(4)])
  ;({ note: n, ui } = run(n, ui, [['stage', 'vote'], seat(2), seat(1), seat(4), seat(3), ['restab'], ['vodone']]))
  const [day1] = recapByDay(n)
  assert.equal(day1.title, '第 1 天')
  assert.deepEqual(day1.speeches.map((s) => [s.no, s.words.map((w) => w.text)]), [[4, ['金水 2']], [1, ['站边 4', '踩 2']]], '4 号先说的排前面')
  assert.deepEqual([day1.vote.title, day1.vote.bars[0].count, day1.vote.abstain], ['2 号被放逐', '3 票', '弃票 2、5、6'])
  assert.deepEqual(day1.vote.bars.map((b) => b.lead), [true], '被放逐的那条是金色')
  assert.deepEqual(day1.night, { text: '没记', muted: true }, '昨夜单独一格，没记的变淡')
  const two = recapBySeat(n).find((s) => s.no === 2)
  assert.deepEqual([two.out, two.gone], ['第 1 天被放逐', true])
  assert.deepEqual(two.heard, [{ k: '被踩', v: '1' }, { k: '被保', v: '4' }, { k: '得票', v: '3 票' }], '只有一天：得票不写第几天')
  const one = recapBySeat(n).find((s) => s.no === 1).lines[0]
  assert.deepEqual([one.day, one.vote, one.up], ['', '投 2', ''], '只有一天：每行不再重复「第 1 天」')
  const later = run(n, ui, [['newday']]).note
  assert.equal(recapBySeat(later).find((s) => s.no === 1).lines[0].day, '第 1 天', '两天以上才写第几天')
  assert.deepEqual(recapBySeat(later).find((s) => s.no === 2).heard.at(-1), { k: '得票', v: '第 1 天 3 票' })
})

// ---------- 法官房间

const live = (phase, extra = {}) => roomStage({ roomStatus: 'playing', currentDay: 2, currentPhase: phase, ...extra })
const speaking = (seatNo, phase = 'day_speech') => live(phase, { speech: { order: [seatNo], index: 0 } })

test('theRoomMapsToAStageOfTheTable', () => {
  assert.deepEqual([speaking(4).stage, speaking(4).speaker, speaking(4).label], ['say', 4, '发言'])
  assert.equal(live('day_speech', { speech: { order: [4], index: 0, pk: true } }).label, 'PK 发言')
  assert.equal(speaking(4, 'sheriff_speech').beforeDawn, true, '警上发言时昨夜死讯还没公布')
  assert.equal(live('sheriff_vote').stage, 'el')
  assert.equal(live('day_announce').stage, 'night')
  assert.equal(live('vote_result').stage, 'vote')
  assert.equal(live('night_action', { currentStep: { index: 2 } }).night, true)
  assert.notEqual(live('night_action', { currentStep: { index: 2 } }).key, live('night_action', { currentStep: { index: 3 } }).key)
  assert.deepEqual(
    [live('skill_pending', { currentPending: { kind: 'last_words', seatNo: 7 } }).label, live('skill_pending', { currentPending: null })],
    ['遗言', null], '技能询问、移交警徽笔记不动')
  assert.equal(roomStage({ roomStatus: 'lobby' }), null)
})

test('inTheRoomTheTableFollowsUnlessIAmBusy', () => {
  const note = { ...fresh(), days: 2 }
  const ctx = (l) => ({ room: true, live: l })
  let ui = initialUi(note, ctx(speaking(4)))
  assert.deepEqual([ui.stage, ui.sp, ui.day], ['say', 4, 2], '打开时停在房间现在那一步')
  ui = onLiveChange(note, ui, speaking(4), speaking(5))
  assert.equal(ui.sp, 5, '下一位发言，跟过去')
  // 我点开 9 号看他：房间换人时不动，底下出现「回到 6 号」
  let state = act(note, ui, 'moon', '', ctx(speaking(5)))
  state = act(state.note, state.ui, 'seat', 9, ctx(speaking(5)))
  ui = onLiveChange(note, state.ui, speaking(5), speaking(6))
  assert.equal(ui.sp, 9)
  assert.equal(isFollowing(ui, speaking(6)), false)
  const foot = tableView(note, ui, ctx(speaking(6))).tray.foot
  assert.deepEqual(foot.map((b) => [b.a, b.label]), [['saylist', '全部发言'], ['follow', '回到 6 号，正在发言']])
  // 停在「全部发言」时房间换了人：「全部记录」照样点得到，旁边是「回到 6 号」
  const list = act(note, ui, 'moon', '', ctx(speaking(6))).ui
  assert.deepEqual(tableView(note, list, ctx(speaking(6))).tray.foot.map((b) => [b.a, b.label, Boolean(b.gold)]),
    [['full', '全部记录', false], ['follow', '回到 6 号，正在发言', true]])
  ui = act(note, ui, 'follow', '', ctx(speaking(6))).ui
  assert.equal(ui.sp, 6)
  // 在盘狼：不动
  ui = act(note, ui, 'stage', 'pan', ctx(speaking(6))).ui
  assert.equal(onLiveChange(note, ui, speaking(6), live('exile_vote')).stage, 'pan')
  // 天黑了：回到盘狼、收起全部记录
  ui = onLiveChange(note, { ...ui, over: 'full' }, live('exile_vote'), live('night_action', { currentStep: { index: 0 } }))
  assert.deepEqual([ui.stage, ui.over], ['pan', ''])
})

test('inTheRoomPublicFactsCannotBeEdited', () => {
  const note = { ...fresh(), days: 2, dayData: { 2: { dead: [7] } }, seats: { 7: { out: 'night', outDay: 2 } } }
  const ctx = { room: true, live: live('day_announce') }
  let state = { note, ui: initialUi(note, ctx) }
  assert.equal(state.ui.stage, 'night')
  state = act(state.note, state.ui, 'seat', 7, ctx)
  assert.equal(state.changed, false, '昨夜谁出局不能点掉')
  state = act(state.note, { ...state.ui, stage: 'vote' }, 'seat', 3, ctx)
  assert.equal(state.changed, false, '票型不能手记')
  const view = tableView(note, { ...state.ui, stage: 'say', sp: 3 }, ctx)
  assert.ok(!view.tray.chips.some((c) => c.v === 'more'), '房间里没有改出局 / 警长的按钮')
  assert.equal(tableView(note, state.ui, ctx).canAddDay, false)
})

test('undoInTheRoomKeepsTheFactsThatArrivedMeanwhile', () => {
  // 撤销只退回我自己标的（猜测、跳身份、记的话、判断），这段时间房间里新来的出局、警长、票型留着
  const before = { ...fresh(), days: 2, seats: { 4: { guess: 'wolf' } } }
  const after = {
    ...before,
    seats: { 4: { guess: 'good', claim: '预言家' }, 7: { out: 'night', outDay: 2 }, 3: { sheriff: true } },
    says: { 2: { 4: { tags: ['踩 5'], text: '' } } },
    dayData: { 2: { dead: [7], judgment: '4 像狼' } },
  }
  const undone = restoreMarks(after, before)
  assert.deepEqual([seatOf(undone, 4).guess, seatOf(undone, 4).claim], ['wolf', ''])
  assert.deepEqual([seatOf(undone, 7).out, seatOf(undone, 3).sheriff, dayOf(undone, 2).dead], ['night', true, [7]])
  assert.deepEqual([sayOf(undone, 2, 4).tags, dayOf(undone, 2).judgment], [[], ''])
})

test('nothingPrivateReachesTheTableFromASnapshot', () => {
  // roomStage 只读公开字段：带着身份和夜间信息的快照，结果和不带的一样
  const plain = { roomStatus: 'playing', currentDay: 2, currentPhase: 'day_speech', speech: { order: [4, 5], index: 0 } }
  const leaky = { ...plain, selfPlayer: { roleName: '预言家' }, nightInfo: { checkedSeat: 9, knifeSeat: 4 }, nightActions: [{ actorSeatNo: 9 }] }
  assert.deepEqual(roomStage(leaky), roomStage(plain))
})

test('recordedSheriffCandidatesShowInTheTrayNotSqueezedIntoTheButton', () => {
  // 上警的人多了按钮放不下：名单写在提示下面，按钮只写「改上警」
  const note = fresh()
  let view = tableView(note, initialUi(note))
  assert.deepEqual(view.tray.chips.map((c) => c.label), ['记谁上警'])
  assert.deepEqual(view.tray.list.map((x) => x.kind), ['empty'])
  const { note: n, ui } = run(note, initialUi(note), [['pick', 'up'], seat(3), seat(4), seat(5), seat(6), seat(7), seat(7), ['unpick']])
  view = tableView(n, ui)
  assert.deepEqual(view.tray.chips.map((c) => c.label), ['改上警'])
  assert.deepEqual(view.tray.list.map((x) => x.text), ['先点被投的人，再点投他的人。', '上警 3、4、5、6、7，7 退水'])
})

test('withASheriffTheSpeechOrderIsSheriffLeftOrRightAndTheSheriffSpeaksLast', () => {
  // 警左：从警长往号码大的方向；警右：往号码小的方向；警长最后说（和电子法官同一个口径）
  const note = { ...fresh(6), seats: { 3: { sheriff: true } } }
  let { note: n, ui } = run(note, { ...initialUi(note), pick: '', stage: 'say' }, [])
  let view = tableView(n, ui)
  assert.deepEqual(view.tray.chips.map((c) => [c.label, c.on]), [['警左', true], ['警右', false]])
  assert.equal(view.tray.foot[0].label, '从 4 号开始')
  ;({ note: n, ui } = run(n, ui, [['dir', '-1']]))
  view = tableView(n, ui)
  assert.deepEqual(view.tray.chips.map((c) => c.on), [false, true])
  assert.equal(view.tray.foot[0].label, '从 2 号开始')
  ;({ note: n, ui } = run(n, ui, [['first', '2'], ['next'], ['next'], ['next'], ['next']]))
  assert.deepEqual(dayOf(n, 1).spoke, [2, 1, 6, 5, 4])
  assert.equal(tableView(n, ui).tray.foot.at(-1).label, '下一位，3 号', '警长最后说')
})

test('withoutASheriffWePickTheFirstSpeakerOnTheTable', () => {
  // 没警长：不替人定起点，桌上点第一个说话的人；方向自己选
  const note = fresh(6)
  let { note: n, ui } = run(note, { ...initialUi(note), pick: '', stage: 'say' }, [])
  let view = tableView(n, ui)
  assert.deepEqual(view.tray.chips.map((c) => [c.label, c.on]), [['号码从小到大', true], ['号码从大到小', false]])
  assert.ok(!view.tray.foot.some((b) => b.gold), '没有替人定好的起点')
  assert.match(view.tray.list[0].text, /点第一个/)
  ;({ note: n, ui } = run(n, ui, [['dir', '-1'], seat(5), ['next']]))
  assert.deepEqual(dayOf(n, 1).spoke, [5, 4])
})

test('aSheriffWhoDiedLastNightDoesNotSetTheSpeechOrder', () => {
  const note = { ...fresh(6), seats: { 3: { sheriff: true } } }
  const { note: n, ui } = run(note, { ...initialUi(note), pick: '', stage: 'night' }, [seat(3), ['stage', 'say']])
  const view = tableView(n, ui)
  assert.deepEqual(view.tray.chips.map((c) => c.label), ['号码从小到大', '号码从大到小'])
})

test('openingASpeakerWithoutRecordingAnythingStillLetsUsChooseTheSide', () => {
  const note = { ...fresh(6), seats: { 3: { sheriff: true } } }
  let { note: n, ui } = run(note, { ...initialUi(note), pick: '', stage: 'say' }, [seat(1), ['moon']])
  if (ui.sp) ({ note: n, ui } = run(n, { ...ui, sp: 0 }, []))
  const view = tableView(n, ui)
  assert.deepEqual(view.tray.chips.map((c) => c.label), ['警左', '警右'])
  assert.equal(view.tray.foot[0].label, '从 4 号开始')
  ;({ note: n, ui } = run(n, ui, [['first', '4'], ['next']]))
  assert.deepEqual(dayOf(n, 1).spoke, [4, 5], '之前点开过又没记的 1 号不占发言顺序')
})

test('theRecapBySeatMarksTheSheriff', () => {
  const note = { ...fresh(6), seats: { 3: { sheriff: true } } }
  assert.deepEqual(recapBySeat(note).map((s) => s.sheriff), [false, false, true, false, false, false])
  assert.equal(recapBySeat(note)[2].empty, false, '警长那一行不写「还没有记录」')
})

test('withNoSpeakerPickedEachSeatSaysWhoSteppedOnOrProtectedHim', () => {
  // 没选发言人：每个座位上一枚小牌，写清是谁踩的、谁保的（不是几次），踩和保合在一枚里
  const note = fresh(6)
  const { note: n, ui } = run(note, { ...initialUi(note), pick: '', stage: 'say' }, [
    seat(1), seat(3), ['next'], ['brush', 'good'], seat(3), ['next'], seat(4), ['moon'],
  ])
  const view = tableView(n, { ...ui, sp: 0 })
  assert.deepEqual(view.seats[2].tally, [{ text: '1号踩', tone: 'wolf' }, { text: '2号保', tone: 'good' }])
  assert.deepEqual(view.seats[3].tally, [{ text: '3号踩', tone: 'wolf' }])
  assert.deepEqual(view.seats[0].tally, [])
  assert.equal(view.seats[0].dot, true, '1 号发过言')
})

test('aSeatSteppedOnByManyNamesTheFirstTwoAndSaysThereAreMore', () => {
  // 桌上地方小：两个人以内都写出来，再多写前两个加「等」，全部的在「全部记录」里
  const note = fresh(8)
  // 点 2 号，他踩 1 号；「下一位」到 3 号，踩 1 号；再到 4 号，踩 1 号
  const steps = [seat(2), seat(1), ['next'], seat(1), ['next'], seat(1)]
  const { note: n, ui } = run(note, { ...initialUi(note), pick: '', stage: 'say' }, [...steps, ['moon']])
  const view = tableView(n, { ...ui, sp: 0 })
  assert.deepEqual(view.seats[0].tally, [{ text: '2、3等踩', tone: 'wolf' }])
  const two = run(note, { ...initialUi(note), pick: '', stage: 'say' }, [...steps.slice(0, 4), ['moon']])
  assert.deepEqual(tableView(two.note, { ...two.ui, sp: 0 }).seats[0].tally, [{ text: '2、3号踩', tone: 'wolf' }])
})

test('afterReopeningTheNoteNextSpeakerKeepsTheDirectionTheyWereSpeakingIn', () => {
  // 没警长，选「号码从大到小」从 1 号开始：1 → 12 → 11。退出再进来（画面状态重新开始），11 号的下一位还是 10 号，不是 2 号
  const note = fresh(12)
  const start = { ...initialUi(note), pick: '', stage: 'say' }
  const a = run(note, start, [['dir', '-1'], ['first', '1'], ['next'], ['next']])
  assert.equal(a.ui.sp, 11)
  const reopened = { ...initialUi(a.note), pick: '', stage: 'say' }
  const b = run(a.note, reopened, [['sp', '11'], ['next']])
  assert.equal(b.ui.sp, 10)
  // 没退出时照样往小走
  assert.equal(run(a.note, a.ui, [['next']]).ui.sp, 10)
})

test('theDaysSpeechListFollowsTheOrderTheySpokeNotSeatNumbers', () => {
  // 从 9 号开始、号码从大到小：9 → 8 → 7，「第 1 天的发言」和按天看都按这个先后排
  const note = fresh(12)
  const start = { ...initialUi(note), pick: '', stage: 'say' }
  const { note: n, ui } = run(note, start, [['dir', '-1'], ['first', '9'], seat(1), ['next'], seat(2), ['next'], seat(3)])
  assert.deepEqual(tableView(n, { ...ui, sp: 0 }).tray.list.map((r) => r.no), [9, 8, 7])
  assert.deepEqual(recapByDay(n)[0].speeches.map((s) => s.no), [9, 8, 7])
})

test('aClaimIsWrittenIntoThatDaysSpeech', () => {
  // 11 号第 1 天跳女巫：「第 1 天的发言」和全部记录里都看得到，排在他踩 / 保之前
  const note = fresh()
  let { note: n, ui } = run(note, { ...initialUi(note), pick: '', stage: 'say' }, [seat(11), ['panel', 'claim'], ['claim', '女巫'], seat(4)])
  assert.deepEqual(sayOf(n, 1, 11).tags, ['跳 女巫', '踩 4'])
  const row = tableView(n, { ...ui, sp: 0 }).tray.list.find((r) => r.no === 11)
  assert.deepEqual(row.words.map((w) => [w.text, w.tone]), [['跳女巫', 'gold'], ['踩 4', 'wolf']])
  assert.deepEqual(recapByDay(n)[0].speeches.find((s) => s.no === 11).words.map((w) => w.text), ['跳女巫', '踩 4'])
  // 只跳了身份、别的没记，也算这天发过言
  ;({ note: n, ui } = run(n, ui, [['moon'], seat(12), ['panel', 'claim'], ['claim', '猎人']]))
  assert.ok(tableView(n, { ...ui, sp: 0 }).tray.list.some((r) => r.no === 12))
  // 点错了改成别的：这天只留新的；再点一次取消：哪天都不留
  ;({ note: n, ui } = run(n, ui, [['panel', 'claim'], ['claim', '白痴']]))
  assert.deepEqual(sayOf(n, 1, 12).tags, ['跳 白痴'])
  ;({ note: n, ui } = run(n, ui, [['panel', 'claim'], ['claim', '白痴']]))
  assert.deepEqual(sayOf(n, 1, 12).tags, [])
  assert.equal(seatOf(n, 12).claim, '')
})

test('aKnightDuelAndAMartyrHaveTheirOwnSeatLabelAndRecapText', () => {
  // 房间里同步进来的骑士决斗、狼美人殉情：座位上一个字，按人看写清哪天怎么出局的
  const note = { ...fresh(), days: 2, seats: { 4: { out: 'duel', outDay: 2 }, 9: { out: 'martyr', outDay: 2 } } }
  const view = tableView(note, { ...initialUi(note), day: 2, stage: 'say', pick: '' })
  assert.deepEqual([view.seats[3].outShort, view.seats[8].outShort], ['决', '殉'])
  const bySeat = recapBySeat(note)
  assert.equal(bySeat.find((r) => r.no === 4).out, '第 2 天决斗出局')
  assert.equal(bySeat.find((r) => r.no === 9).out, '第 2 天殉情')
})

test('faceToFaceKnightDuelsFromMoreAndAWolfHitEndsTheDay', () => {
  // 板子里有骑士：「更多」里多一个「决斗」，点对方，再选他是狼还是好人
  const note = createNote({ ...fresh(), claims: ['预言家', '女巫', '骑士', '平民'], now: NOW })
  let { note: n, ui } = run(note, { ...initialUi(note), stage: 'say' }, [seat(9), ['panel', 'more']])
  assert.deepEqual(tableView(n, ui).tray.chips.map((c) => c.label), ['自爆', '有人被带走', '是警长', '决斗', '✕'])
  ;({ note: n, ui } = run(n, ui, [['pick', 'duel']]))
  let view = tableView(n, ui)
  assert.deepEqual([view.moon.big, view.tray.title], ['决斗谁', '9 号决斗谁'])
  ;({ note: n, ui } = run(n, ui, [seat(9), seat(7)]))
  view = tableView(n, ui)
  assert.equal(ui.vt, 7, '点自己不算')
  assert.deepEqual(view.tray.chips.map((c) => c.label), ['7 号是狼，他出局', '是好人，9 号出局'])
  assert.equal(view.seats[6].mark.text, '决')
  ;({ note: n, ui } = run(n, ui, [['duel', 'wolf']]))
  assert.deepEqual([seatOf(n, 7).out, seatOf(n, 7).outDay, seatOf(n, 9).out], ['duel', 1, ''])
  assert.deepEqual(sayOf(n, 1, 9).tags, ['决斗 7'])
  view = tableView(n, ui)
  assert.deepEqual([view.seats[6].outShort, view.seats[6].mark], ['决', null], '出局标签和决斗标记不重复')
  assert.equal(view.tray.foot.at(-1).label, '天黑，进第 2 天', '决斗到狼，白天到这就结束')
  assert.deepEqual(recapByDay(n)[0].speeches.find((r) => r.no === 9).words.map((w) => w.text), ['决斗 7'])
  // 取消决斗：出局和那一笔一起退掉
  ;({ note: n, ui } = run(n, ui, [['panel', 'more']]))
  assert.equal(tableView(n, ui).tray.chips.find((c) => c.a === 'duel').label, '取消决斗')
  ;({ note: n, ui } = run(n, ui, [['duel', 'off']]))
  assert.deepEqual([seatOf(n, 7).out, sayOf(n, 1, 9).tags], ['', []])
  // 决斗到好人：骑士自己出局，白天接着走
  ;({ note: n, ui } = run(n, ui, [['panel', 'more'], ['pick', 'duel'], seat(3), ['duel', 'good']]))
  assert.deepEqual([seatOf(n, 9).out, seatOf(n, 3).out], ['duel', ''])
  assert.match(tableView(n, ui).tray.foot.at(-1).label, /^下一位/)
  // 没骑士的板子没有「决斗」
  ;({ note: n, ui } = run(fresh(), { ...initialUi(fresh()), stage: 'say' }, [seat(9), ['panel', 'more']]))
  assert.equal(tableView(n, ui).tray.chips.some((c) => c.label === '决斗'), false)
})

test('onAWhiteWolfKingBoardABoomAsksWhoWasTakenRightAway', () => {
  const specials = [{ name: '白狼王', camp: 'wolf' }]
  const note = createNote({ ...fresh(), specials, now: NOW })
  let { note: n, ui } = run(note, { ...initialUi(note), stage: 'say' }, [seat(6), ['panel', 'more'], ['boom']])
  let view = tableView(n, ui)
  assert.equal(ui.pick, 'shot')
  assert.deepEqual([view.tray.title, view.tray.foot.map((b) => b.label)], ['6 号自爆，带走了谁', ['没带人']])
  ;({ note: n, ui } = run(n, ui, [seat(6), seat(1)]))
  assert.equal(seatOf(n, 6).out, 'boom', '点自爆的人自己不算')
  assert.deepEqual([seatOf(n, 1).out, ui.pick], ['shot', ''])
  view = tableView(n, ui)
  assert.equal(view.seats[0].outShort, '带')
  // 按天看写白天出局的人
  assert.equal(recapByDay(n)[0].outs, '1 号被带走，6 号自爆')
  // 没带人：直接收起
  ;({ note: n, ui } = run(note, { ...initialUi(note), stage: 'say' }, [seat(6), ['panel', 'more'], ['boom'], ['unpick']]))
  assert.deepEqual([ui.pick, seatOf(n, 6).out], ['', 'boom'])
  // 没有白狼王的板子自爆完不问
  ;({ ui } = run(fresh(), { ...initialUi(fresh()), stage: 'say' }, [seat(6), ['panel', 'more'], ['boom']]))
  assert.equal(ui.pick, '')
})

test('theByDayRecapListsDaytimeOutsButLeavesTheExiledToTheVote', () => {
  const note = { ...fresh(), days: 2, seats: { 3: { out: 'force', outDay: 2 }, 5: { out: 'exile', outDay: 2 }, 8: { out: 'night', outDay: 2 } },
    dayData: { 2: { exiled: 5, votes: [{ target: 5, voters: [1, 2] }] } } }
  const d2 = recapByDay(note)[0]
  assert.equal(d2.outs, '3 号被点杀')
  assert.equal(recapByDay(note)[1].outs, '')
})

test('someoneWhoLeftDuringTheDayCannotVoteOrBeVotedThatDay', () => {
  // 骑士决斗到好人自己出局、有人被带走：当天的放逐投票里点他们不算
  const note = createNote({ ...fresh(), claims: ['预言家', '骑士', '平民'], now: NOW })
  let { note: n, ui } = run(note, { ...initialUi(note), stage: 'say' }, [seat(9), ['panel', 'more'], ['pick', 'duel'], seat(3), ['duel', 'good']])
  assert.equal(tableView(n, ui).seats[2].mark.text, '决', '决斗到好人：对方还在，座位上标「决」')
  ;({ note: n, ui } = run(n, ui, [['stage', 'vote'], seat(9), seat(4), seat(1), seat(9)]))
  assert.deepEqual(dayOf(n, 1).votes, [{ target: 4, voters: [1] }])
  ;({ note: n, ui } = run(n, ui, [['restab']]))
  assert.equal(dayOf(n, 1).abstain.includes(9), false)
})
