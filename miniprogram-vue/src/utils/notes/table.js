// 对局笔记圆桌版（纯函数，有单测）：座位围成一圈，一天里的 警长 / 昨夜 / 发言 / 投票 / 盘狼 都在同一张桌上记。
// 笔记 note 存进接口；画面状态 ui（看哪一天哪一步、选中谁）只在手机上。每次点击：act(note, ui, 动作, 值, ctx) → 新的两份。
// 画面上要显示的（座位标记、连线、月亮上的字、底下的按钮）由 tableView 算好，组件只负责画。
// ctx：room（法官房间里）、live（房间现在在哪一步，speech.js 的 roomStage）、me（我是几号）、names / avatars（房间里的昵称和头像）。
// 设计稿 docs/superpowers/specs/2026-12-16-notes-round-table-design.md，原型 design/prototypes/notes-v3.html。
import { MAX_DAYS, dayOf, sayOf, seatOf } from './model.js'
import { DEFAULT_CLAIMS, guessOptions, isWolfGuess, roleToken } from './board.js'

// 跳了这几个身份的人报验人结果：记他发的金水、查杀
const SEERS = ['预言家', '通灵师']
const IDLE = '划水'
// 这天跳了什么身份，记在这天的发言里：「跳 女巫」（座位上的 claim 是他现在跳的）
const CLAIM = '跳 '
const WORD = { step: '踩', good: '保', stand: '站边', gold: '金水', kill: '查杀' }
const SHORT = { step: '踩', good: '保', stand: '站', gold: '金', kill: '杀' }
const TONE = { step: 'wolf', good: 'good', stand: 'good', gold: 'gold', kill: 'wolf' }
const ASK = { step: '点他踩的人', good: '点他保的人', gold: '点他发金水的人', kill: '点他查杀的人' }
const OPP = { step: 'good', good: 'step', gold: 'kill', kill: 'gold' }
const TAG = { step: '踩', gold: '金水', kill: '查杀' }
const OUT_SHORT = { night: '夜', exile: '票', shot: '带', boom: '爆', force: '判', duel: '决', martyr: '殉' }
// 骑士白天决斗了谁，记在他这天的发言里：「决斗 7」（输的那个人出局，座位上 out 是 duel）
const DUEL = '决斗 '
const OUT_TEXT = { night: '夜出局', exile: '天被放逐', shot: '天被带走', boom: '天自爆', force: '天被点杀', duel: '天决斗出局', martyr: '天殉情' }
// 一场投票里每一组（投给同一个人）一个颜色，按记下的先后轮换
const VOTE_TONES = ['gold', 'lilac', 'moon', 'good', 'wolf']
export const STAGES = [['el', '警长'], ['night', '昨夜'], ['say', '发言'], ['vote', '投票'], ['pan', '盘狼']]

// ---------- 读

const range = (n) => Array.from({ length: n }, (_, i) => i + 1)
const nums = (list) => [...list].sort((a, b) => a - b).join('、')

/** 笔记补齐默认值后的一份拷贝：可以直接改，改完整份交回去。 */
export function workCopy(note) {
  const n = JSON.parse(JSON.stringify(note))
  n.days = Math.max(1, Math.min(MAX_DAYS, Number(n.days) || 1))
  n.me = Number(n.me) || 0
  n.wolves = Number(n.wolves) || 0
  n.claims = Array.isArray(n.claims) ? n.claims : []
  n.specials = Array.isArray(n.specials) ? n.specials : []
  n.seats = {}
  n.dayData = {}
  n.says = {}
  for (let no = 1; no <= n.playerCount; no += 1) n.seats[no] = seatOf(note, no)
  for (let d = 1; d <= n.days; d += 1) {
    n.dayData[d] = dayOf(note, d)
    n.says[d] = {}
    for (let no = 1; no <= n.playerCount; no += 1) n.says[d][no] = sayOf(note, d, no)
  }
  return n
}

const all = (N) => range(N.playerCount)
const seat = (N, no) => N.seats[no]
const day = (N, d) => N.dayData[d]
const say = (N, d, no) => N.says[d][no]
const isSeer = (N, no) => Boolean(no) && SEERS.includes(seat(N, no).claim)
const goneBy = (N, no, d) => Boolean(seat(N, no).out) && seat(N, no).outDay <= d
const currentSheriff = (N) => all(N).find((no) => seat(N, no).sheriff) || 0
const firstBrush = (N, no) => (isSeer(N, no) ? 'gold' : 'step')
const isWolf = (N, no) => isWolfGuess(N, seat(N, no).guess)

// 「我看他」能标的几种（狼 / 好 / 神 + 板子里的特殊角色）。早先建的笔记没记特殊角色时，用页面从板子取的 ctx.specials
const guessesOf = (N, ctx = {}) => guessOptions(N.specials.length ? N : { specials: ctx.specials || [] }, ctx.icons || {})
function guessOf(N, ctx, guess) {
  if (!guess) return null
  return guessesOf(N, ctx).find((g) => g.v === guess) || { v: guess, short: [...guess].find((c) => c !== '狼') || guess[0], name: guess, tone: 'wolf' }
}
const toneOf = (N, ctx, no) => (guessOf(N, ctx, seat(N, no).guess) || {}).tone || ''
// 板子里有没有这个角色（特殊角色在 specials 里，神职在能跳的身份里）
const hasRole = (N, ctx, name) => (N.specials.length ? N.specials : (ctx && ctx.specials) || []).some((x) => x.name === name)
  || N.claims.includes(name)

/** 第 d 天还在场的人；early 是警长竞选那会儿，昨夜的死讯还没公布。 */
function alive(N, d, early = false) {
  return all(N).filter((no) => {
    const s = seat(N, no)
    return !(s.out && (s.outDay < d || (s.outDay === d && s.out === 'night' && !early)))
  })
}

/** 第 d 天还能投票、被投的人：白天已经自爆、被带走、决斗出局、被点杀、殉情的不算（被放逐的是投票的结果，留着）。 */
function standing(N, d, early = false) {
  return alive(N, d, early).filter((no) => {
    const s = seat(N, no)
    return !(s.out && s.outDay === d && !['night', 'exile'].includes(s.out))
  })
}

function nightDead(N, d) {
  return all(N).filter((no) => seat(N, no).out === 'night' && seat(N, no).outDay === d)
}

/** 那一天的警长：今天看现在的；往回翻看那天记下的，没记过的退回到那天为止最后一次当选的人。 */
function sheriffOn(N, d) {
  if (d >= N.days) return currentSheriff(N)
  if (day(N, d).sheriff) return day(N, d).sheriff
  for (let i = d; i >= 1; i -= 1) if (day(N, i).election.elected) return day(N, i).election.elected
  return 0
}

/** 他这一天说了什么：踩谁、保谁（含站边）、金水、查杀、划水、写的那句话。 */
export function speechOf(N, d, no) {
  const s = say(N, d, no)
  const r = { step: [], good: [], gold: [], kill: [], idle: false, claim: '', duel: 0, text: s.text }
  for (const tag of s.tags) {
    if (tag === IDLE) {
      r.idle = true
      continue
    }
    if (tag.startsWith(DUEL)) {
      r.duel = Number(tag.slice(DUEL.length)) || 0
      continue
    }
    if (tag.startsWith(CLAIM)) {
      r.claim = tag.slice(CLAIM.length)
      continue
    }
    const m = /^(踩|好|站|金水|查杀) (\d+)$/.exec(tag)
    if (!m) continue
    const kind = m[1] === '踩' ? 'step' : m[1] === '金水' ? 'gold' : m[1] === '查杀' ? 'kill' : 'good'
    const target = Number(m[2])
    if (!r[kind].includes(target)) r[kind].push(target)
  }
  return r
}

const hasSpeech = (x) => Boolean(x.step.length || x.good.length || x.gold.length || x.kill.length || x.idle || x.claim || x.duel || x.text)

// 保一个跳了预言家的人，就是站他的边
function speechGroups(N, x) {
  return [
    ['kill', x.kill], ['gold', x.gold], ['stand', x.good.filter((no) => isSeer(N, no))],
    ['step', x.step], ['good', x.good.filter((no) => !isSeer(N, no))],
  ].filter(([, list]) => list.length)
}

/** 一个人一天的话写成几段带颜色的字：「跳女巫」「站边 3」「踩 2、8」「划水」。 */
export function speechWords(N, x) {
  const words = speechGroups(N, x).map(([kind, list]) => ({ text: `${WORD[kind]} ${nums(list)}`, tone: TONE[kind] }))
  if (x.claim) words.unshift({ text: `跳${x.claim}`, tone: 'gold' })
  if (x.duel) words.push({ text: `决斗 ${x.duel}`, tone: 'wolf' })
  if (x.idle) words.push({ text: IDLE, tone: 'idle' })
  return words
}

// 这天白天出局的人（放逐、带走、自爆、点杀、决斗、殉情），按号码排
export function dayOuts(N, d) {
  return all(N).filter((no) => seat(N, no).out && seat(N, no).out !== 'night' && seat(N, no).outDay === d)
}

// 这天有没有让白天直接结束的事：有人自爆，或者骑士决斗到了狼（他自己还活着）
function dayCut(N, d) {
  return all(N).some((no) => {
    const s = seat(N, no)
    if (s.outDay !== d) return false
    if (s.out === 'boom') return true
    return s.out === 'duel' && all(N).some((k) => speechOf(N, d, k).duel === no && k !== no)
  })
}

const electionDone = (e) => !e.open && Boolean(e.elected || e.lost || e.votes.length)
const voteDone = (d) => !d.open && Boolean(d.votes.length || d.abstain.length)

// 按票数排：警长的票算 1.5（竞选时一人一票）；记完的票用记下来的票数（投票当时的）
function rank(N, groups, plain, d, stored) {
  const sheriff = sheriffOn(N, d)
  return groups
    .map((g, index) => ({
      ...g,
      index,
      count: (stored && g.weight) || g.voters.length + (!plain && g.voters.includes(sheriff) ? 0.5 : 0),
    }))
    .filter((g) => g.voters.length)
    .sort((a, b) => b.count - a.count || a.index - b.index)
}
const winnerOf = (ranked) => (ranked[0] && (!ranked[1] || ranked[1].count < ranked[0].count) ? ranked[0].target : 0)

function voteResult(N, d) {
  const data = day(N, d)
  const done = voteDone(data)
  const ranked = rank(N, data.votes, false, d, done)
  const tie = done && !data.exiled && ranked.length > 1 && ranked[0].count === ranked[1].count
    ? ranked.filter((g) => g.count === ranked[0].count).map((g) => g.target)
    : null
  return { done, ranked, tie }
}

// ---------- 房间：跟着房间走到哪一步

/** 这一刻画面是不是正停在房间现在那一步上。 */
export function isFollowing(ui, live) {
  if (!live || !live.stage) return true
  return ui.day === live.day && ui.stage === live.stage && (ui.stage !== 'say' || ui.sp === (live.speaker || 0))
}

function follow(N, ui, live) {
  if (!live || !live.stage) return ui
  const sp = live.stage === 'say' ? live.speaker || 0 : 0
  return {
    ...ui, day: Math.min(Math.max(1, live.day || 1), N.days), stage: live.stage, sp, vt: 0, pick: '', panel: '', free: false,
    brush: firstBrush(N, sp),
  }
}

/**
 * 房间走了一步（live 换了）：画面跟过去；自己在盘狼、在打字、在看别人、开着全部记录时不动，
 * 底下会出现「回到 N 号，正在发言」。夜里每一步都回到盘狼（页面那边同时把笔记收起来）。
 */
export function onLiveChange(note, ui, before, live) {
  if (!live || !live.stage) return ui
  const N = workCopy(note)
  if (live.night) return { ...follow(N, ui, live), over: '' }
  const typing = ui.panel === 'text' || ui.panel === 'memo'
  if (typing || ui.over || ui.free || (before && !isFollowing(ui, before))) return ui
  return follow(N, ui, live)
}

function backLabel(ui, live) {
  if (!live || !live.stage || live.night || isFollowing(ui, live)) return ''
  if (live.speaker) return `回到 ${live.speaker} 号，正在${live.label === '遗言' ? '留遗言' : '发言'}`
  return `回到房间，${live.label}`
}

// 那一天的死讯公布了没有：房间里夜里和警长竞选时还没公布
const dawned = (ui, ctx) => !(ctx.live && ctx.live.day === ui.day && ctx.live.beforeDawn)

/** 刚打开时停在哪：房间里跟着房间；面杀新开一局从警长开始，打到一半的从发言开始。 */
export function initialUi(note, ctx = {}) {
  const N = workCopy(note)
  const ui = {
    stage: 'say', day: N.days, sp: 0, vt: 0, brush: 'step', paint: 'wolf', pick: '', panel: '', over: '', by: 'day',
    dir: 1, free: false, fresh: '',
  }
  if (ctx.room) return ctx.live && ctx.live.stage ? follow(N, ui, ctx.live) : { ...ui, stage: 'pan' }
  const d1 = day(N, 1)
  const untouched = N.days === 1 && !electionDone(d1.election) && !all(N).some((no) => hasSpeech(speechOf(N, 1, no)))
  // 我坐几号在新建时选（记一局页），之后在「第 N 天」的菜单里改
  return untouched ? { ...ui, stage: 'el' } : ui
}

// ---------- 改

const canEdit = (N, ui, ctx) => !ctx.room && ui.day === N.days

function go(ui, stage) {
  Object.assign(ui, { stage, sp: 0, vt: 0, pick: '', panel: '' })
}

function openSpeaker(N, ui, no, ctx) {
  ui.sp = no
  ui.panel = ''
  ui.brush = firstBrush(N, no)
  const spoke = day(N, ui.day).spoke
  if (!ctx.room && !spoke.includes(no)) spoke.push(no)
}

function setOut(N, no, kind, d) {
  const s = seat(N, no)
  if (kind) Object.assign(s, { out: kind, outDay: d })
  else Object.assign(s, { out: '', outDay: 0 })
  const data = day(N, d)
  data.dead = nightDead(N, d)
}

function setSheriff(N, no) {
  for (const other of all(N)) seat(N, other).sheriff = other === no
}

// 记一笔「他踩 / 保 / 发金水 / 查杀 了谁」：再点一次取消；同一个人不会既踩又保
function toggleMark(N, d, sp, kind, target) {
  const s = say(N, d, sp)
  const matcher = (k) => (k === 'good'
    ? (tag) => tag === `好 ${target}` || tag === `站 ${target}`
    : (tag) => tag === `${TAG[k]} ${target}`)
  const mine = matcher(kind)
  const had = s.tags.some(mine)
  s.tags = s.tags.filter((tag) => !mine(tag) && tag !== IDLE)
  if (!had) {
    const opposite = matcher(OPP[kind])
    s.tags = s.tags.filter((tag) => !opposite(tag))
    s.tags.push(kind === 'good' ? `${isSeer(N, target) ? '站' : '好'} ${target}` : `${TAG[kind]} ${target}`)
  }
  return !had
}

// 一圈里从 from 往下找，第一个在 list 里的人
function walk(N, ui, from, list) {
  let no = from
  for (let i = 0; i < N.playerCount; i += 1) {
    no = ((no - 1 + ui.dir + N.playerCount) % N.playerCount) + 1
    if (list.includes(no)) return no
  }
  return 0
}
// 这天发过言的人按发言的先后排，没记进先后的（房间里没跟上的）按号码排在后面
export function bySpeakOrder(N, d, seats) {
  const spoke = day(N, d).spoke
  const at = (no) => (spoke.includes(no) ? spoke.indexOf(no) : spoke.length + no)
  return [...seats].sort((a, b) => at(a) - at(b))
}

const unspoken = (N, ui) => alive(N, ui.day).filter((no) => !day(N, ui.day).spoke.includes(no))
function nextSpeaker(N, ui) {
  const spoke = day(N, ui.day).spoke
  // 往回翻过的：下一位就是当时的下一位（他什么都没记也算发过言了），翻到头再接着找没发过言的
  const i = spoke.indexOf(ui.sp)
  if (i >= 0 && i < spoke.length - 1) return spoke[i + 1]
  return walk(N, { ...ui, dir: spokenDir(N, spoke) || ui.dir }, ui.sp || spoke[spoke.length - 1] || 0, unspoken(N, ui))
}
// 已经有两个人说过：顺着最后两位的先后走（往大还是往小，走近的那边）。退出再进来、或者在桌上直接点的，照样接得上
function spokenDir(N, spoke) {
  if (spoke.length < 2) return 0
  const [a, b] = spoke.slice(-2)
  const ahead = (b - a + N.playerCount) % N.playerCount
  return ahead === 0 ? 0 : ahead <= N.playerCount / 2 ? 1 : -1
}
// 有警长：警左从他往号码大的方向、警右往号码小的方向，他最后说；没警长不替人定起点，桌上点
// 座位上的小牌：两个人以内都写号码，再多写前两个加「等」（全部的在「全部记录」里）
const whoDid = (from, word, tone) =>
  from.length ? { text: from.length > 2 ? `${from.slice(0, 2).join('、')}等${word}` : `${from.join('、')}号${word}`, tone } : null
const speakingSheriff = (N, d) => { const s = sheriffOn(N, d); return alive(N, d).includes(s) ? s : 0 }
function firstSpeaker(N, ui) {
  const sheriff = speakingSheriff(N, ui.day)
  return sheriff ? walk(N, ui, sheriff, alive(N, ui.day)) : 0
}

function voters(N, ui) {
  const el = ui.stage === 'el'
  const data = day(N, ui.day)
  const V = el ? data.election : data
  const used = V.votes.flatMap((g) => g.voters).concat(el ? [] : V.abstain)
  return standing(N, ui.day, el).filter((no) => !used.includes(no) && !(el && (V.up.includes(no) || V.votes.some((g) => g.target === no))))
}

function tapSeat(N, ui, no, ctx) {
  const data = day(N, ui.day)
  if (ui.pick === 'up') {
    // 一下是上警，两下是退水，三下取消
    const e = data.election
    if (!e.up.includes(no)) e.up.push(no)
    else if (!e.off.includes(no)) e.off.push(no)
    else {
      e.up = e.up.filter((x) => x !== no)
      e.off = e.off.filter((x) => x !== no)
    }
    e.votes = e.votes.filter((g) => !e.off.includes(g.target)).map((g) => ({ ...g, voters: g.voters.filter((x) => !e.up.includes(x)) }))
      .filter((g) => g.voters.length)
    return
  }
  if (ui.pick === 'duel') {
    // 先点决斗的对象，再在底下选他是狼还是好人
    if (no === ui.sp || !alive(N, ui.day).includes(no) || seat(N, no).out) return
    ui.vt = ui.vt === no ? 0 : no
    return
  }
  if (ui.pick) {
    if (!alive(N, ui.day).includes(no) || (ui.pick === 'badge' && no === currentSheriff(N)) || (ui.pick === 'shot' && seat(N, no).out)) return
    if (ui.pick === 'badge') setSheriff(N, no)
    else setOut(N, no, 'shot', ui.day)
    ui.pick = ''
    return
  }
  if (ui.stage === 'night') {
    const s = seat(N, no)
    if (ctx.room || (s.out && !(s.out === 'night' && s.outDay === ui.day))) return
    const on = s.out !== 'night'
    setOut(N, no, on ? 'night' : '', ui.day)
    if (on) data.peace = false
    return
  }
  if (ui.stage === 'say') {
    if (!ui.sp) {
      openSpeaker(N, ui, no, ctx)
      return
    }
    if (no === ui.sp) {
      ui.sp = 0
      ui.panel = ''
      return
    }
    if (toggleMark(N, ui.day, ui.sp, ui.brush, no)) ui.fresh = `${ui.brush}${no}`
    return
  }
  if (ui.stage === 'el' || ui.stage === 'vote') {
    const el = ui.stage === 'el'
    const V = el ? data.election : data
    if (ctx.room || (el ? electionDone(V) : voteDone(V)) || !standing(N, ui.day, el).includes(no)) return
    // 竞选：记了谁上警，就只能点警上的人当被投的、点警下的人当投票的
    if (el && V.up.length && (ui.vt ? no !== ui.vt && V.up.includes(no) : !V.up.includes(no) || V.off.includes(no))) return
    if (!ui.vt) {
      ui.vt = no
      return
    }
    if (no === ui.vt) {
      ui.vt = 0
      return
    }
    const had = V.votes.some((g) => g.target === ui.vt && g.voters.includes(no))
    V.votes = V.votes.map((g) => ({ ...g, voters: g.voters.filter((x) => x !== no) }))
    if (!el) V.abstain = V.abstain.filter((x) => x !== no)
    if (!had) {
      const group = V.votes.find((g) => g.target === ui.vt)
      if (group) group.voters.push(no)
      else V.votes.push({ target: ui.vt, voters: [no] })
      ui.fresh = `v${no}`
    }
    V.votes = V.votes.filter((g) => g.voters.length)
    V.open = true
    return
  }
  const s = seat(N, no)
  s.guess = ui.paint === 'x' || s.guess === ui.paint ? '' : ui.paint
}

const ACTIONS = {
  noop() {},
  seat(N, ui, v, ctx) { tapSeat(N, ui, Number(v), ctx) },
  moon(N, ui) {
    if (ui.pick) Object.assign(ui, { pick: '', vt: ui.pick === 'duel' ? 0 : ui.vt })
    else if (ui.sp) Object.assign(ui, { sp: 0, panel: '' })
    else if (ui.vt) ui.vt = 0
  },
  stage(N, ui, v, ctx) {
    go(ui, v)
    ui.free = Boolean(ctx.room) && v === 'pan'
    const live = ctx.live
    if (v === 'say' && ctx.room && live && live.stage === 'say' && live.speaker && live.day === ui.day) openSpeaker(N, ui, live.speaker, ctx)
  },
  days(N, ui) { ui.over = ui.over === 'days' ? '' : 'days' },
  close(N, ui) { ui.over = '' },
  full(N, ui) { ui.over = 'full' },
  by(N, ui, v) { ui.by = v },
  goday(N, ui, v) {
    ui.over = ''
    ui.day = Math.min(N.days, Math.max(1, Number(v) || 1))
    go(ui, 'say')
  },
  newday(N, ui, v, ctx) {
    ui.over = ''
    if (ctx.room || N.days >= MAX_DAYS) return
    day(N, N.days).sheriff = currentSheriff(N)
    N.days += 1
    N.dayData[N.days] = dayOf({}, N.days)
    N.says[N.days] = Object.fromEntries(all(N).map((no) => [no, { tags: [], text: '' }]))
    ui.day = N.days
    go(ui, 'night')
  },
  saylist(N, ui) { go(ui, 'say') },
  sp(N, ui, v, ctx) { openSpeaker(N, ui, Number(v), ctx) },
  next(N, ui, v, ctx) {
    const no = nextSpeaker(N, ui)
    if (no) openSpeaker(N, ui, no, ctx)
    else go(ui, 'vote')
  },
  first(N, ui, v, ctx) {
    const data = day(N, ui.day)
    data.spoke = data.spoke.filter((no) => hasSpeech(speechOf(N, ui.day, no)))
    const no = Number(v) || firstSpeaker(N, ui)
    if (no) openSpeaker(N, ui, no, ctx)
  },
  prev(N, ui) {
    const spoke = day(N, ui.day).spoke
    const i = spoke.indexOf(ui.sp)
    if (i > 0) Object.assign(ui, { sp: spoke[i - 1], panel: '', brush: firstBrush(N, spoke[i - 1]) })
  },
  dir(N, ui, v) { ui.dir = Number(v) || -ui.dir },
  brush(N, ui, v) { ui.brush = v },
  paint(N, ui, v) { ui.paint = v },
  guess(N, ui, v) {
    const s = seat(N, ui.sp)
    s.guess = s.guess === v ? '' : v
  },
  panel(N, ui, v) { ui.panel = v || '' },
  claim(N, ui, v) {
    const s = seat(N, ui.sp)
    const was = s.claim
    s.claim = s.claim === v ? '' : v
    // 这天的发言里只留他现在跳的；取消就是点错了，哪天的都去掉
    for (let d = 1; d <= N.days; d += 1) {
      if (d !== ui.day && s.claim) continue
      const x = say(N, d, ui.sp)
      x.tags = x.tags.filter((tag) => !(tag.startsWith(CLAIM) && (d === ui.day || tag === CLAIM + was)))
    }
    if (s.claim) {
      const x = say(N, ui.day, ui.sp)
      x.tags = [CLAIM + s.claim, ...x.tags]
    }
    ui.panel = ''
    ui.brush = firstBrush(N, ui.sp)
    // 他跳了（或不再跳）预言家：别人保他的那几笔跟着变成站边（或变回保）
    for (const no of all(N)) {
      const x = say(N, ui.day, no)
      x.tags = x.tags.map((tag) => (tag === `好 ${ui.sp}` || tag === `站 ${ui.sp}` ? `${isSeer(N, ui.sp) ? '站' : '好'} ${ui.sp}` : tag))
    }
  },
  idle(N, ui) {
    const x = say(N, ui.day, ui.sp)
    x.tags = x.tags.includes(IDLE) ? x.tags.filter((tag) => tag !== IDLE) : [...x.tags, IDLE]
  },
  // 打字时每输入一下都先记下（夜里笔记自动收起也不丢）；「取消」退回打开时的那句
  write(N, ui) {
    ui.panel = ui.sp ? 'text' : ''
    ui.before = say(N, ui.day, ui.sp).text
  },
  memo(N, ui) {
    ui.panel = 'memo'
    ui.before = day(N, ui.day).judgment
  },
  input(N, ui, v) {
    if (ui.panel === 'memo') day(N, ui.day).judgment = String(v || '').slice(0, 200)
    else if (ui.panel === 'text' && ui.sp) say(N, ui.day, ui.sp).text = String(v || '').slice(0, 60)
  },
  save(N, ui) {
    if (ui.panel === 'memo') day(N, ui.day).judgment = day(N, ui.day).judgment.trim()
    else if (ui.sp) say(N, ui.day, ui.sp).text = say(N, ui.day, ui.sp).text.trim()
    ui.panel = ''
    ui.before = undefined
  },
  cancel(N, ui) {
    if (ui.before !== undefined) {
      if (ui.panel === 'memo') day(N, ui.day).judgment = ui.before
      else if (ui.sp) say(N, ui.day, ui.sp).text = ui.before
    }
    ui.panel = ''
    ui.before = undefined
  },
  boom(N, ui, v, ctx) {
    const s = seat(N, ui.sp)
    const on = !(s.out === 'boom' && s.outDay === ui.day)
    setOut(N, ui.sp, on ? 'boom' : '', ui.day)
    ui.panel = ''
    // 板子里有白狼王：自爆完直接问带走了谁（不是他爆的就点「没带人」）
    if (on && hasRole(N, ctx, '白狼王')) ui.pick = 'shot'
  },
  // 骑士决斗：v 是 wolf（对方出局）或 good（骑士自己出局）；off 是取消这天记的决斗
  duel(N, ui, v) {
    const x = say(N, ui.day, ui.sp)
    const was = speechOf(N, ui.day, ui.sp).duel
    if (was) {
      for (const no of [was, ui.sp]) if (seat(N, no).out === 'duel' && seat(N, no).outDay === ui.day) setOut(N, no, '', ui.day)
      x.tags = x.tags.filter((tag) => !tag.startsWith(DUEL))
    }
    if (v === 'wolf' || v === 'good') {
      if (!ui.vt) return
      x.tags = [...x.tags.filter((tag) => tag !== IDLE), DUEL + ui.vt]
      setOut(N, v === 'wolf' ? ui.vt : ui.sp, 'duel', ui.day)
    }
    Object.assign(ui, { pick: '', vt: 0, panel: '' })
  },
  sheriff(N, ui) {
    setSheriff(N, currentSheriff(N) === ui.sp ? 0 : ui.sp)
    ui.panel = ''
  },
  pick(N, ui, v) {
    ui.over = ''
    ui.pick = v
    ui.panel = ''
    if (v === 'duel') ui.vt = 0
  },
  unpick(N, ui) {
    if (ui.pick === 'duel') ui.vt = 0
    ui.pick = ''
  },
  tear(N) { setSheriff(N, 0) },
  peace(N, ui) {
    const data = day(N, ui.day)
    for (const no of nightDead(N, ui.day)) setOut(N, no, '', ui.day)
    data.peace = !data.peace
  },
  other(N, ui) { ui.vt = 0 },
  restab(N, ui) {
    const data = day(N, ui.day)
    data.abstain = [...data.abstain, ...voters(N, ui)]
    data.open = true
  },
  restto(N, ui) {
    const V = ui.stage === 'el' ? day(N, ui.day).election : day(N, ui.day)
    const rest = voters(N, ui).filter((no) => no !== ui.vt)
    const group = V.votes.find((g) => g.target === ui.vt)
    if (group) group.voters.push(...rest)
    else if (rest.length) V.votes.push({ target: ui.vt, voters: rest })
    V.open = true
  },
  eldone(N, ui) {
    const e = day(N, ui.day).election
    const ranked = rank(N, e.votes, true, ui.day, false)
    // 只点了被投的人、没记谁投他：直接记他当选
    const elected = winnerOf(ranked) || (!ranked.length && ui.vt ? ui.vt : 0)
    Object.assign(e, { votes: ranked.map((g) => ({ target: g.target, voters: g.voters })), elected, lost: false, open: false })
    if (elected) setSheriff(N, elected)
    go(ui, 'night')
  },
  elskip(N, ui) {
    Object.assign(day(N, ui.day).election, { votes: [], elected: 0, lost: true, open: false })
    go(ui, 'night')
  },
  elredo(N, ui) {
    const e = day(N, ui.day).election
    if (e.elected && currentSheriff(N) === e.elected) setSheriff(N, 0)
    Object.assign(e, { elected: 0, lost: false, open: true })
  },
  vodone(N, ui) {
    const data = day(N, ui.day)
    const ranked = rank(N, data.votes, false, ui.day, false)
    const out = winnerOf(ranked)
    Object.assign(data, { votes: ranked.map((g) => ({ target: g.target, voters: g.voters, weight: g.count })), exiled: out, open: false })
    ui.vt = 0
    if (out && !seat(N, out).out) setOut(N, out, 'exile', ui.day)
  },
  voredo(N, ui) {
    const data = day(N, ui.day)
    const s = data.exiled ? seat(N, data.exiled) : null
    if (s && s.out === 'exile' && s.outDay === ui.day) setOut(N, data.exiled, '', ui.day)
    Object.assign(data, { votes: data.votes.map((g) => ({ target: g.target, voters: g.voters })), exiled: 0, open: true })
  },
  follow(N, ui, v, ctx) { Object.assign(ui, follow(N, ui, ctx.live)) },
}

/**
 * 点了一下：a 是动作（座位 seat、月亮 moon、换步骤 stage…），v 是值。
 * 返回新的笔记和画面状态；changed 说笔记有没有变（变了才存、才进撤销）。
 */
export function act(note, ui, a, v = '', ctx = {}) {
  const N = workCopy(note)
  const before = JSON.stringify(N)
  const next = { ...ui, fresh: '' }
  if (ACTIONS[a]) ACTIONS[a](N, next, v, ctx)
  // 早先建的笔记没记板子的特殊角色：第一次标成狼美人这类时，把页面给的 ctx.specials 记进笔记
  if (!N.specials.length && ctx.specials && ctx.specials.length && all(N).some((no) => ctx.specials.some((x) => x.name === seat(N, no).guess))) {
    N.specials = ctx.specials.map((x) => ({ name: x.name, camp: x.camp }))
  }
  const changed = JSON.stringify(N) !== before
  return { note: changed ? N : note, ui: next, changed }
}

// ---------- 画面

const chip = (a, label, on = false, v = '') => ({ a, v: String(v), label, on: Boolean(on) })
const link = (a, label, v = '') => ({ a, v: String(v), label })
const gold = (a, label, v = '') => ({ a, v: String(v), label, gold: true })
const ghost = (a, label, v = '') => ({ a, v: String(v), label, gold: false })

function bars(N, groups, plain, d, stored, editing, ctx = {}) {
  const ranked = rank(N, groups, plain, d, stored)
  const items = []
  for (const g of ranked) {
    items.push({
      kind: 'bar', key: `b${g.target}`, no: g.target, tone: toneOf(N, ctx, g.target), voters: nums(g.voters),
      count: `${g.count} 票`, pct: Math.round((g.count / ranked[0].count) * 100), color: VOTE_TONES[g.index % VOTE_TONES.length],
    })
    const wolves = g.voters.filter((no) => isWolf(N, no)).length
    if (wolves > 1 && !editing) items.push({ kind: 'hint', key: `h${g.target}`, text: `投 ${g.target} 号的人里，${wolves} 个是你标的狼` })
  }
  return items
}

function moonView(N, ui, ctx) {
  const data = day(N, ui.day)
  const live = ctx.live
  const m = (big, small = '', compact = false) => ({ big, small, compact })
  if (ui.pick === 'up') return m('谁上警', '再点一次是退水', true)
  if (ui.pick === 'duel') return ui.vt ? m(`${ui.vt} 号`, '他是狼还是好人') : m('决斗谁', '点他的座位', true)
  if (ui.pick) return m(ui.pick === 'badge' ? '警徽给谁' : '谁被带走', '点他的座位', true)
  if (ui.stage === 'night') {
    if (ctx.room && !dawned(ui, ctx)) return m('还没天亮', '', true)
    const dead = nightDead(N, ui.day)
    if (dead.length) return m(`${nums(dead)} 号`, '昨夜出局', dead.length > 2)
    return data.peace || ctx.room ? m('平安夜', '', true) : m('昨夜谁出局', '点他的座位', true)
  }
  if (ui.stage === 'say') {
    if (ui.sp) return m(`${ui.sp} 号`, ASK[ui.brush])
    if (ctx.room && !(live && live.speaker && live.day === ui.day)) {
      const here = live && live.day === ui.day && live.stage === 'say'
      return m(here ? live.label : '谁说过什么', '点座位看他', true)
    }
    return m('谁在说话', '点他的座位', true)
  }
  if (ui.stage === 'el') {
    const e = data.election
    if (electionDone(e)) return e.elected ? m(`${e.elected} 号`, '当选警长') : m('没有警长', '', true)
    if (ctx.room) return m('还没选警长', '', true)
    return ui.vt ? m(`${ui.vt} 号`, '点投他的人') : m('谁当警长', e.votes.length ? '再点一个被投的' : '先点被投的人', true)
  }
  if (ui.stage === 'vote') {
    const res = voteResult(N, ui.day)
    if (res.tie) return m('平票', `${nums(res.tie)} 号 PK`)
    if (res.done) return data.exiled ? m(`${data.exiled} 号`, '被放逐') : m('没人出局', '', true)
    if (ctx.room) return m(live && live.day === ui.day && live.stage === 'vote' ? '正在投票' : '还没投票', '', true)
    return ui.vt ? m(`${ui.vt} 号`, '点投他的人') : m('投了谁', data.votes.length ? '再点一个被投的' : '先点被投的人', true)
  }
  const wolves = all(N).filter((no) => isWolf(N, no)).length
  if (!N.wolves) return m(`${wolves} 个`, '我标的狼')
  let small = '狼坑，标多了'
  if (wolves < N.wolves) small = `狼坑，还差 ${N.wolves - wolves} 个`
  else if (wolves === N.wolves) small = '狼坑，标齐了'
  return m(`${wolves} / ${N.wolves}`, small)
}

function seatsView(N, ui, ctx) {
  const data = day(N, ui.day)
  const el = ui.stage === 'el'
  const marks = {}
  const lines = []
  const heard = {}
  if (ui.stage === 'say' && ui.sp) {
    const x = speechOf(N, ui.day, ui.sp)
    for (const [kind, list] of speechGroups(N, x)) {
      for (const no of list) {
        const fresh = ui.fresh === `${kind === 'stand' ? 'good' : kind}${no}`
        marks[no] = { text: SHORT[kind], tone: TONE[kind], fresh }
        lines.push({ from: ui.sp, to: no, tone: TONE[kind], fresh })
      }
    }
    // 他决斗的人（记好的，或者正在选的）；对方决斗出局了座位上已经有「决」，只画线
    const duel = ui.pick === 'duel' ? ui.vt : x.duel
    if (duel) {
      if (seat(N, duel).out !== 'duel') marks[duel] = { text: '决', tone: 'wolf' }
      lines.push({ from: ui.sp, to: duel, tone: 'wolf' })
    }
  }
  // 没选人时：每个人今天被谁踩、被谁保（按发言人号码记下来）
  if (ui.stage === 'say' && !ui.sp) {
    const add = (t, i, no) => {
      const h = (heard[t] = heard[t] || [[], []])
      if (!h[i].includes(no)) h[i].push(no)
    }
    for (const no of all(N)) {
      const x = speechOf(N, ui.day, no)
      for (const t of [...x.step, ...x.kill]) add(t, 0, no)
      for (const t of [...x.good, ...x.gold]) add(t, 1, no)
    }
  }
  if (el && !electionDone(data.election)) {
    for (const no of data.election.up) marks[no] = data.election.off.includes(no) ? { text: '退', tone: 'faint' } : { text: '上', tone: 'moon' }
  }
  if (el || ui.stage === 'vote') {
    const V = el ? data.election : data
    V.votes.forEach((g, i) => {
      const tone = VOTE_TONES[i % VOTE_TONES.length]
      for (const no of g.voters) {
        const fresh = ui.fresh === `v${no}`
        marks[no] = { text: `投${g.target}`, tone, fresh }
        if (!ui.vt || ui.vt === g.target) lines.push({ from: no, to: g.target, tone, fresh, thin: true })
      }
    })
    if (!el) for (const no of data.abstain) marks[no] = { text: '弃', tone: 'faint' }
  }
  // 盘狼时桌上画的是到这一天为止的验人：谁给谁金水、谁查杀谁
  if (ui.stage === 'pan') {
    for (let d = 1; d <= ui.day; d += 1) {
      for (const no of all(N)) {
        const x = speechOf(N, d, no)
        for (const kind of ['gold', 'kill']) {
          for (const t of x[kind]) {
            lines.push({ from: no, to: t, tone: TONE[kind] })
            marks[t] = { text: SHORT[kind], tone: TONE[kind] }
          }
        }
      }
    }
  }
  const claims = {}
  for (const no of all(N)) {
    const c = seat(N, no).claim
    if (c && c !== '平民') claims[c] = (claims[c] || 0) + 1
  }
  const sheriff = el ? data.election.elected : sheriffOn(N, ui.day)
  const target = ui.stage === 'vote' ? ui.vt || data.exiled : el ? ui.vt || data.election.elected : 0
  const me = ctx.me || N.me
  const seats = all(N).map((no) => {
    const s = seat(N, no)
    // 竞选那会儿昨夜的死讯还没公布，昨夜出局的人还坐着
    const gone = goneBy(N, no, ui.day) && !(el && s.outDay === ui.day)
    const name = (ctx.names && ctx.names[no]) || s.name || ''
    const count = heard[no]
    const g = guessOf(N, ctx, s.guess)
    return {
      no,
      guess: g ? g.tone : '',
      guessShort: g ? g.short : '',
      special: Boolean(g) && !['wolf', 'good', 'god'].includes(g.v),
      gone,
      outShort: gone ? OUT_SHORT[s.out] : '',
      sel: ui.stage === 'say' && ui.sp === no,
      target: target === no,
      sheriff: sheriff === no,
      me: me === no,
      mark: marks[no] || null,
      // 没选发言人时：今天是谁踩他、谁保他，合成一枚小牌
      tally: count ? [whoDid(count[0], '踩', 'wolf'), whoDid(count[1], '保', 'good')].filter(Boolean) : [],
      dot: ui.stage === 'say' && !ui.sp && hasSpeech(speechOf(N, ui.day, no)),
      // 座位下面一行：我自己写「我」（跳了身份是「我 · 预言家」），别人写跳的身份；房间里也不写昵称，头像就够了
      cap: me === no ? (s.claim ? `我 · ${s.claim}` : '我') : s.claim || '',
      capTone: s.claim ? (claims[s.claim] > 1 ? 'standoff' : 'claim') : 'me',
      name,
      avatar: (ctx.avatars && ctx.avatars[no]) || '',
      initial: name ? name.slice(0, 1) : '',
      label: `${no} 号${g ? `，我标${g.name}` : ''}${s.claim ? `，跳${s.claim}` : ''}${gone ? '，已出局' : ''}`,
    }
  })
  return { seats, lines }
}

// 谁上警、谁退水，一行
const upLine = (e) => ({ kind: 'kv', key: 'up', text: `上警 ${nums(e.up)}${e.off.length ? `，${nums(e.off)} 退水` : ''}` })

function trayView(N, ui, ctx) {
  const data = day(N, ui.day)
  const edit = canEdit(N, ui, ctx)
  const live = ctx.live
  const t = {
    title: '', sub: '', links: [], guesses: null, text: null, empty: '', banner: null, brushes: null, memo: null,
    list: null, chips: [], tools: false, round: false, foot: [],
  }
  const back = ctx.room ? backLabel(ui, live) : ''
  // 房间里底下两个按钮；房间换了人、我没跟着时，第二个换成金色的「回到 N 号」（第一个留着，全部记录 / 全部发言照样点得到）
  const roomFoot = (...buttons) => {
    const list = buttons.map(([a, label, v]) => ghost(a, label, v))
    return back ? [list[0], gold('follow', back)] : list
  }
  const dayEnd = () => (edit && N.days < MAX_DAYS ? gold('newday', `天黑，进第 ${N.days + 1} 天`) : gold('stage', '去盘狼', 'pan'))
  const sheriffNow = currentSheriff(N)
  const banner = () => (edit && sheriffNow && goneBy(N, sheriffNow, ui.day)
    ? { text: `警长 ${sheriffNow} 号出局了`, links: [link('pick', '移交警徽', 'badge'), link('tear', '撕掉')] }
    : null)

  if (ui.panel === 'text' || ui.panel === 'memo') {
    const memo = ui.panel === 'memo'
    t.title = memo ? `第 ${ui.day} 天我的判断` : `${ui.sp} 号说了什么`
    t.text = {
      value: memo ? data.judgment : say(N, ui.day, ui.sp).text,
      placeholder: memo ? '谁像狼，为什么' : '一句话就行，比如：警徽流 4、11',
      max: memo ? 200 : 60,
    }
    t.foot = [ghost('cancel', '取消'), gold('save', '记下')]
    return t
  }
  if (ui.pick === 'up') {
    const e = data.election
    t.title = '警上的人'
    t.empty = e.up.length ? `上警 ${nums(e.up)}${e.off.length ? `，${nums(e.off)} 退水` : ''}` : '点一下是上警，再点是退水，第三下取消。'
    t.foot = [gold('unpick', '记好了，去记票')]
    return t
  }
  if (ui.pick === 'duel') {
    t.title = ui.vt ? `${ui.sp} 号决斗 ${ui.vt} 号` : `${ui.sp} 号决斗谁`
    if (ui.vt) t.chips = [chip('duel', `${ui.vt} 号是狼，他出局`, false, 'wolf'), chip('duel', `是好人，${ui.sp} 号出局`, false, 'good')]
    else t.empty = '在桌上点他的座位。'
    t.foot = [ghost('unpick', '取消')]
    return t
  }
  if (ui.pick) {
    // 白狼王板子里自爆完直接到这：爆的不是白狼王就点「没带人」
    const boomed = ui.pick === 'shot' && ui.sp && seat(N, ui.sp).out === 'boom' && seat(N, ui.sp).outDay === ui.day
    t.title = ui.pick === 'badge' ? '警徽移交给谁' : boomed ? `${ui.sp} 号自爆，带走了谁` : '谁被带走了'
    t.empty = '在桌上点他的座位。'
    t.foot = [ghost('unpick', boomed ? '没带人' : '取消')]
    return t
  }

  if (ui.stage === 'night') {
    t.title = `第 ${ui.day} 天早上`
    if (ctx.room) {
      const dead = nightDead(N, ui.day)
      const sheriff = sheriffOn(N, ui.day)
      t.empty = !dawned(ui, ctx) ? '天亮公布后自动填进来。'
        : `${dead.length ? `昨夜 ${nums(dead)} 号出局` : '昨夜平安夜'}${sheriff ? `，警长是 ${sheriff} 号` : ''}。`
      t.foot = roomFoot(['stage', '看发言', 'say'], ['stage', '去盘狼', 'pan'])
      return t
    }
    const any = nightDead(N, ui.day).length > 0 || data.peace
    t.banner = banner()
    if (!t.banner) t.empty = '可以点好几个人，点错了再点一次。'
    t.chips = [chip('peace', '平安夜', data.peace)]
    if (any && edit) t.chips.push(chip('pick', '有人被带走', false, 'shot'))
    t.foot = [gold('stage', any ? '开始发言' : '先不记，开始发言', 'say')]
    return t
  }

  if (ui.stage === 'say' && !ui.sp) {
    const rows = bySpeakOrder(N, ui.day, all(N).filter((no) => hasSpeech(speechOf(N, ui.day, no))))
    t.title = `第 ${ui.day} 天的发言`
    t.list = rows.map((no) => {
      const x = speechOf(N, ui.day, no)
      return { kind: 'row', key: `r${no}`, no, tone: toneOf(N, ctx, no), words: speechWords(N, x), quote: x.text, a: 'sp', v: String(no) }
    })
    const sheriff = speakingSheriff(N, ui.day)
    // 还一句都没记：选方向 / 起点（之前点开过又什么都没记的人不算开始了）
    const choosing = !ctx.room && !rows.length
    if (!rows.length) {
      const tip = ctx.room ? '还没有记录。' : sheriff ? `警长 ${sheriff} 号选哪边就点哪边，他最后说。` : '在桌上点第一个说话的人。'
      t.list = [{ kind: 'empty', key: 'e', text: tip }]
    }
    if (choosing) {
      const [l, r] = sheriff ? ['警左', '警右'] : ['号码从小到大', '号码从大到小']
      t.chips = [chip('dir', l, ui.dir > 0, '1'), chip('dir', r, ui.dir < 0, '-1')]
    }
    if (ctx.room) {
      t.foot = roomFoot(['full', '全部记录'], ['stage', '去盘狼', 'pan'])
    } else if (choosing) {
      const no = firstSpeaker(N, ui)
      t.foot = [no ? gold('first', `从 ${no} 号开始`, no) : ghost('stage', '先不记，去投票', 'vote')]
    } else {
      const no = nextSpeaker(N, ui)
      t.foot = [no ? gold('sp', `接着记 ${no} 号`, no) : gold('stage', '说完了，去投票', 'vote')]
    }
    return t
  }

  if (ui.stage === 'say') {
    const x = speechOf(N, ui.day, ui.sp)
    const s = seat(N, ui.sp)
    const doing = ctx.room && live && live.speaker === ui.sp && live.day === ui.day ? live.label : ''
    t.title = `${ui.sp} 号`
    t.sub = doing
    t.links = [link('moon', doing ? '看别人' : '换人')]
    t.guesses = guessesOf(N, ctx).map((g) => ({ a: 'guess', ...g, on: s.guess === g.v }))
    const kinds = isSeer(N, ui.sp) ? ['gold', 'kill', 'step', 'good'] : ['step', 'good']
    t.brushes = kinds.map((k) => ({ a: 'brush', v: k, label: WORD[k], small: x[k].length ? nums(x[k]) : '', on: ui.brush === k, tone: TONE[k] }))
    const fold = { a: 'panel', v: '', label: '✕', on: false, quiet: true }
    if (ui.panel === 'claim') {
      t.chips = (N.claims.length ? N.claims : DEFAULT_CLAIMS)
        .map((c) => ({ ...chip('claim', c, s.claim === c, c), ...roleToken(c, ctx.icons || {}) }))
        .concat(fold)
    } else if (ui.panel === 'more') {
      t.chips = [
        chip('boom', s.out === 'boom' ? '取消自爆' : '自爆', s.out === 'boom'),
        chip('pick', '有人被带走', false, 'shot'),
        chip('sheriff', currentSheriff(N) === ui.sp ? '不是警长' : '是警长'),
      ]
      // 板子里有骑士（或他跳了骑士）：白天决斗
      if (x.duel) t.chips.push(chip('duel', '取消决斗', true, 'off'))
      else if (hasRole(N, ctx, '骑士') || s.claim === '骑士') t.chips.push(chip('pick', '决斗', false, 'duel'))
      t.chips.push(fold)
    } else {
      // 踩 / 保 下面一排等宽的小按钮（tools）：跳了身份带角色缩略图
      t.tools = true
      t.chips = [
        { ...chip('panel', s.claim || '跳身份', s.claim, 'claim'), ...(s.claim ? roleToken(s.claim, ctx.icons || {}) : {}) },
        chip('idle', IDLE, x.idle),
        chip('write', x.text ? '改一句' : '写一句', x.text),
      ]
      // 写的那句单独一行（按钮上放不下）
      if (x.text) t.quote = x.text
      if (edit) t.chips.push({ ...chip('panel', '更多', false, 'more'), quiet: true })
    }
    if (ctx.room) {
      t.foot = roomFoot(['saylist', '全部发言'], ['stage', '去盘狼', 'pan'])
    } else {
      const next = nextSpeaker(N, ui)
      t.foot = []
      if (data.spoke.indexOf(ui.sp) > 0) t.foot.push(ghost('prev', '上一位'))
      // 有人自爆、骑士决斗到狼：白天到这就结束了
      t.foot.push(dayCut(N, ui.day) ? dayEnd() : gold('next', next ? `下一位，${next} 号` : '说完了，去投票'))
    }
    return t
  }

  if (ui.stage === 'el' || ui.stage === 'vote') {
    const el = ui.stage === 'el'
    const V = el ? data.election : data
    const done = el ? electionDone(V) : voteDone(V)
    if (done) {
      const res = el ? null : voteResult(N, ui.day)
      t.title = el ? (V.elected ? `${V.elected} 号当选警长` : '这局没有警长')
        : res.tie ? `${nums(res.tie)} 号平票` : V.exiled ? `${V.exiled} 号被放逐` : '没有人被放逐'
      if (edit) t.links = [link(el ? 'elredo' : 'voredo', '改')]
      if (!el) t.banner = banner()
      t.list = []
      if (el && V.up.length) t.list.push(upLine(V))
      t.list.push(...bars(N, V.votes, el, ui.day, true, false, ctx))
      if (!el && V.abstain.length) t.list.push({ kind: 'kv', key: 'ab', text: `弃票 ${nums(V.abstain)}` })
      if (ctx.room) t.foot = roomFoot(['full', '全部记录'], ['stage', '去盘狼', 'pan'])
      else if (el) t.foot = [gold('stage', '看昨夜', 'night')]
      else t.foot = edit ? [ghost('pick', '有人被带走', 'shot'), dayEnd()] : [dayEnd()]
      return t
    }
    if (ctx.room) {
      t.title = el ? '警长投票' : `第 ${ui.day} 天放逐投票`
      t.empty = `${el ? '选出警长后' : '投票结束后'}自动填进来。`
      t.foot = roomFoot(['stage', '看发言', 'say'], ['stage', '去盘狼', 'pan'])
      return t
    }
    const left = voters(N, ui)
    const any = V.votes.length > 0
    const winner = winnerOf(rank(N, V.votes, el, ui.day, false))
    const only = el && !any && ui.vt ? ui.vt : 0
    t.title = ui.vt ? `谁投了 ${ui.vt} 号` : el ? '警长投票' : `第 ${ui.day} 天放逐投票`
    if (any && left.length) t.sub = `还剩 ${left.length} 人没记`
    if (ui.vt && any) t.links = [link('other', '换一个被投的')]
    t.list = bars(N, V.votes, el, ui.day, false, true, ctx)
    if (!t.list.length) {
      const tip = only ? '点投他的人。只想记谁当选，就直接点金色按钮。' : ui.vt ? '点投他的人，点错了再点一次。' : '先点被投的人，再点投他的人。'
      t.list = [{ kind: 'empty', key: 'e', text: tip }]
    }
    if (el && !any && V.up.length) t.list.push(upLine(V))
    if (!el && V.abstain.length) t.list.push({ kind: 'kv', key: 'ab', text: `弃票 ${nums(V.abstain)}` })
    if (el && !any) t.chips = [chip('pick', V.up.length ? '改上警' : '记谁上警', false, 'up')]
    if (left.length && any) {
      if (ui.vt && left.some((no) => no !== ui.vt)) t.chips.push(chip('restto', `剩下的都投 ${ui.vt} 号`))
      if (!el) t.chips.push(chip('restab', '剩下的弃票'))
    }
    if (el) {
      if (only) t.foot = [gold('eldone', `${only} 号当警长`)]
      else if (any) t.foot = [gold('eldone', winner ? `${winner} 号当警长` : '平票，没选出来')]
      else t.foot = [gold('elskip', '这局不选警长')]
    } else {
      t.foot = [any ? gold('vodone', winner ? `${winner} 号被放逐，记下` : '平票，没人出局') : gold('stage', '先不记票，去盘狼', 'pan')]
    }
    return t
  }

  t.title = '我怎么看'
  t.sub = '选颜色，点座位'
  t.links = [link('full', '全部记录')]
  // 一排圆圈：狼 / 好 / 神 / 擦 写一个字，特殊角色有缩略图放图（圆的），没有写一个字（狼美人 → 美）
  t.round = true
  t.brushes = guessesOf(N, ctx).map((g) => ({ a: 'paint', v: g.v, label: g.short, small: '', on: ui.paint === g.v, tone: g.tone, icon: g.icon }))
    .concat({ a: 'paint', v: 'x', label: '擦', small: '', on: ui.paint === 'x', tone: 'faint', icon: '' })
  t.memo = { text: data.judgment || '写下今天的判断', empty: !data.judgment }
  if (ctx.room) t.foot = [back ? gold('follow', back) : ghost('full', '看全部记录')]
  else if (!edit) t.foot = [gold('full', '看全部记录')]
  else t.foot = [voteDone(data) ? dayEnd() : gold('stage', '去投票', 'vote')]
  return t
}

/**
 * 房间里撤销：只退回我自己标的（猜测、跳身份、记的话、我的判断），
 * 撤销前到现在房间里新来的出局、警长、票型留着（它们在 current 里，previous 是要退回去的那份）。
 */
export function restoreMarks(current, previous) {
  const N = workCopy(current)
  const P = workCopy({ ...previous, playerCount: N.playerCount, days: N.days })
  for (const no of all(N)) {
    N.seats[no].guess = P.seats[no].guess
    N.seats[no].claim = P.seats[no].claim
  }
  for (let d = 1; d <= N.days; d += 1) {
    N.says[d] = P.says[d]
    N.dayData[d].judgment = P.dayData[d].judgment
  }
  return N
}

/** 整张桌子这一刻的样子。 */
export function tableView(note, ui, ctx = {}) {
  const N = workCopy(note)
  const view = { ...ui, day: Math.min(ui.day, N.days) }
  const data = day(N, view.day)
  const showElection = view.day === 1 || Boolean(data.election.up.length || data.election.votes.length || data.election.elected)
  const stages = STAGES.filter(([k]) => k !== 'el' || showElection).map(([k, label]) => ({ k, label, on: view.stage === k }))
  const { seats, lines } = seatsView(N, view, ctx)
  return {
    dayLabel: `第 ${view.day} 天`,
    stages,
    seats,
    lines,
    hand: view.stage === 'say' && view.sp ? view.sp : 0,
    moon: moonView(N, view, ctx),
    tray: trayView(N, view, ctx),
    days: range(N.days).map((d) => ({ d, label: `第 ${d} 天`, on: d === view.day })),
    canAddDay: !ctx.room && N.days < MAX_DAYS,
    nextDay: N.days + 1,
  }
}

export { nums as seatsText, voteResult, sheriffOn, electionDone, voteDone, rank, OUT_TEXT, VOTE_TONES }
