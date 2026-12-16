// 电子法官联调脚本：用多个 Mock 账号真打本地后端（start-backend-dev.ps1，test profile 任意 code 都能登录）跑完整局，
// 每一轮把每个人的快照交给小程序的视图逻辑（utils/judge/*），检查零场外和请求格式。只对本地跑。
// 用法：node scripts/judge-e2e.mjs [http://127.0.0.1:8088] [observer|joined|wolfking|explode|mechwolf|guard9|beauty|both|board:<板子名>]（both 七局都跑；
// board:<板子名>：对任意一个本地上架的板子模拟对局，不用改脚本。人数取板子的；支持级别 full 时先打一局无法官（好人把狼投出去），
// 再打一局有法官（所有人都投好人，狼人必须赢）；不是 full 的板子只打有法官那一局。打完打印第一夜实际走的步骤，拿去和规则文件的夜间顺序对。
// 狼王守卫要先在本地库跑 deploy/sql/2026-11-02-wolf-king-mechanic.sql，机械狼通灵师要先跑 deploy/sql/2026-11-12-mech-wolf-psychic-mechanic.sql）
// explode：无法官预女猎白，第一天两只狼上警、警上一只自爆（竞选推迟），第二天另一只再爆（警徽流失）。
// mechwolf：无法官机械狼通灵师，机械狼首夜学一个人的技能，之后按学到的技能行动、狼人死光后带刀；通灵师每晚查验。
import { phaseTitle, pickView, countdown } from '../src/utils/judge/room-view.js'
import { isStepHolder, nightArt, nightPanel, seatBadges } from '../src/utils/judge/night-panel.js'
import { stageLayout } from '../src/utils/judge/stage.js'
import { lobbyAction } from '../src/utils/judge/lobby.js'
import { pendingPanel } from '../src/utils/judge/pending.js'
import { announcePanel, sheriffPanel } from '../src/utils/judge/sheriff.js'
import { hostActions, speechPanel, votePanel } from '../src/utils/judge/day.js'
import { voiceCue } from '../src/utils/judge/voice-cue.js'
import { verdictText } from '../src/utils/judge/rounds.js'
import { gameLog } from '../src/utils/judge/game-log.js'
import { godSeats, tonightRows } from '../src/utils/judge/judge-bar.js'
import { identityCard } from '../src/utils/judge/identity.js'

const BASE = process.argv[2] || 'http://127.0.0.1:8088'
const MODE = process.argv[3] || 'both'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const problems = []
const seen = new Set()
let narrations = 0

function fail(message) {
  problems.push(message)
  console.log(`  ✖ ${message}`)
}

async function call(token, path, method = 'GET', body) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return response.json()
}

async function act(token, path, body, label) {
  const result = await call(token, path, 'POST', body)
  if (result.code !== 0 && result.code !== 4002) fail(`${label} → ${result.code} ${result.msg} ${JSON.stringify(body)}`)
  return result
}

async function login(code) {
  const result = await call(null, '/api/login', 'POST', { code })
  if (result.code !== 0) throw new Error(`login ${code}: ${result.msg}`)
  return result.data.token
}

async function findBoard(keyword) {
  const list = await call(null, '/api/boards?page=1&size=50')
  // 先找名字完全一样的，再找包含的（板子名互相包含时不会拿错）
  const cards = list.data.list || []
  const card = cards.find((board) => board.name === keyword) || cards.find((board) => board.name.includes(keyword))
  if (!card) throw new Error(`没有找到「${keyword}」板子`)
  return (await call(null, `/api/boards/${card.id}`)).data
}

function checkNightScreens(snaps, judgeIndex) {
  const players = snaps.filter((s, i) => s && i !== judgeIndex)
  // 这一轮所有人的快照都跨了步骤（被过滤成 null）就跳过
  if (!players.length) return
  // 同一个时刻算所有人的倒计时（逐个取 Date.now() 跨秒时会差 1 秒，误报不一致）
  const now = Date.now()
  const shared = (s) => JSON.stringify({
    title: phaseTitle(s),
    clock: countdown(s.phaseDeadline, now, s.paused).text,
    art: nightArt(s, null),
    seats: [...seatBadges(s, 0).entries()].map(([seat, badge]) => [seat, badge.dead, badge.disabled]),
    stage: stageLayout(s, 'night').sides.map((side) => side.seats.map((seat) => [seat.seatNo, seat.dead, seat.sheriff, seat.role])),
  })
  const first = shared(players[0])
  for (const s of players) {
    if (shared(s) !== first) fail(`夜里画面不一致：${shared(s)} vs ${first}`)
    const holder = isStepHolder(s)
    if (holder !== Boolean(nightPanel(s))) fail('持有者和面板对不上')
    if (!s.selfPlayer?.alive && nightPanel(s)) fail('死人夜里有面板')
  }
}

function aliveWolfSeats(snaps) {
  return snaps
    .map((s) => s.selfPlayer)
    .filter((p) => p?.seatNo && p.alive && p.faction === '狼人')
    .map((p) => p.seatNo)
}

async function runGame({ mode, keyword, count, explode = false, duel = false, wolfWin = false }) {
  console.log(`\n=== ${mode === 'observer' ? '有法官' : '无法官'} · ${keyword} · ${count} 人${explode ? ' · 自爆' : ''}${duel ? ' · 决斗' : ''}${wolfWin ? ' · 狼人赢的打法' : ''} ===`)
  // 第一夜实际走的步骤（步骤下标 → 角色名），打完和规则文件的夜间顺序对
  const firstNight = new Map()
  let firstNightTotal = 0
  let explosions = 0
  let dueled = false
  // 白狼王自爆带人（roles/白狼王.md）：阵容里有白狼王就在第一个白天发言时用一次，记下谁带走了谁
  let taker = 0
  let taken = 0
  const run = Date.now().toString(36)
  const board = await findBoard(keyword)
  const host = await login(`e2e-${run}-host`)
  const created = await call(host, '/api/judge/rooms', 'POST', {
    boardId: board.id, judgeMode: mode, autoJudge: true,
    rules: { sheriffEnabled: true, speechSeconds: 30, sheriffSpeechSeconds: 30, wolfSeconds: 30, roleSeconds: 15 },
  })
  if (created.code !== 0) throw new Error(`建房失败 ${created.msg}`)
  const roomId = created.data.roomId
  console.log(`房号 ${created.data.roomCode}，房主登录 code e2e-${run}-host`)
  if (created.data.autoJudge !== true) fail('建房后快照 autoJudge 不是 true')
  const tokens = mode === 'joined' ? [host] : []
  const seatCount = mode === 'joined' ? count - 1 : count
  for (let i = 1; i <= seatCount; i += 1) {
    const token = await login(`e2e-${run}-p${i}`)
    await act(token, `/api/judge/rooms/${roomId}/join`, undefined, 'join')
    tokens.push(token)
  }
  const everyone = mode === 'joined' ? tokens : [host, ...tokens]
  const judgeIndex = mode === 'joined' ? -1 : 0
  for (const token of tokens) {
    const snap = (await call(token, `/api/judge/rooms/${roomId}`)).data
    const action = lobbyAction(snap)
    if (action.kind !== 'ready') fail(`大厅主按钮应该是准备，实际 ${action.kind}`)
    await act(token, `/api/judge/rooms/${roomId}/ready`, undefined, 'ready')
  }
  const hostLobby = (await call(host, `/api/judge/rooms/${roomId}`)).data
  const start = lobbyAction(hostLobby)
  if (start.kind !== 'start' || start.disabled) fail(`全员准备后房主应能开局：${JSON.stringify(start)}`)
  await act(host, `/api/judge/rooms/${roomId}/start`, undefined, 'start')

  const deadline = Date.now() + 15 * 60 * 1000
  let lastPhase = ''
  while (Date.now() < deadline) {
    const snaps = []
    for (const token of everyone) snaps.push((await call(token, `/api/judge/rooms/${roomId}`)).data)
    const hostSnap = snaps[everyone.indexOf(host)]
    const view = pickView(hostSnap)
    const phaseKey = `${hostSnap.currentDay}-${hostSnap.currentPhase}-${hostSnap.currentStep?.index ?? ''}`
    if (phaseKey !== lastPhase) {
      console.log(`· ${phaseTitle(hostSnap)}（${view}）`)
      lastPhase = phaseKey
    }
    seen.add(view)
    if (view === 'night' && hostSnap.currentDay === 1 && hostSnap.currentStep) {
      firstNight.set(hostSnap.currentStep.index, hostSnap.currentStep.roleName)
      firstNightTotal = hostSnap.currentStep.total
    }
    // 逐个拉快照时可能正好跨过换步骤，只比较和房主同一步的快照
    const stepOf = (s) => `${s.roomStatus}-${s.currentDay}-${s.currentPhase}-${s.currentStep?.index ?? ''}`
    const sameStep = snaps.map((s) => stepOf(s) === stepOf(hostSnap))
    for (const [i, s] of snaps.entries()) {
      if (sameStep[i] && pickView(s) !== view) fail(`视图不一致：${pickView(s)} vs ${view}`)
      if (!s.host && voiceCue(s)) fail('非房主拿到了播报台词')
    }
    if (voiceCue(hostSnap)) narrations += 1
    if (view === 'result') {
      const verdict = verdictText(hostSnap)
      const log = gameLog(hostSnap)
      const rows = log.days
      console.log(`结束：${verdict.title} · ${verdict.reason}；记录 ${rows.length} 天，第 1 天夜里 ${rows[0]?.night.actions.length || 0} 条行动`)
      if (!rows.length) fail('结束后没有对局记录')
      if (!rows.some((row) => row.night.actions.length)) fail('结束后对局记录没有夜间行动')
      if (!rows.some((row) => row.night.deaths.some((death) => death.cause))) fail('结束后对局记录没有死因')
      if (log.people.some((row) => !row.role)) fail('结束后按人看有人没身份')
      if (explode && !rows.some((row) => row.day?.events.some((event) => event.tag === '自爆'))) fail('对局记录里没有自爆')
      if (duel && !rows.some((row) => row.day?.events.some((event) => event.tag === '决斗'))) fail('对局记录里没有决斗')
      if (taker) {
        const events = rows.flatMap((row) => row.day?.events || [])
        if (!events.some((event) => event.tag === '自爆' && event.a?.seatNo === taker)) fail(`对局记录里没有 ${taker} 号（白狼王）自爆`)
        if (!taken) fail(`${taker} 号（白狼王）自爆后没有带走人`)
        else if (!events.some((event) => event.tag === '技能' && event.a?.seatNo === taker && event.b?.seatNo === taken)) fail(`对局记录里没有 ${taker} 号带走 ${taken} 号`)
        else console.log(`白狼王：${taker} 号自爆，带走 ${taken} 号`)
      }
      const order = [...firstNight.entries()].sort((a, b) => a[0] - b[0]).map((entry) => entry[1])
      console.log(`第一夜顺序：${order.join(' → ')}${order.length < firstNightTotal ? `（共 ${firstNightTotal} 步，有 ${firstNightTotal - order.length} 步没采到）` : ''}`)
      if (wolfWin && !verdict.title.includes('狼人')) fail(`所有人都投好人，应该狼人赢，实际：${verdict.title}`)
      return
    }
    if (hostSnap.judgeViewer) {
      if (!godSeats(hostSnap).size) fail('法官看不到身份角标')
      if (view === 'night' && !tonightRows(hostSnap).length) fail('法官看不到今晚汇总')
    }
    const wolves = aliveWolfSeats(snaps)
    for (const s of snaps) {
      // 零场外：能不能自爆只在本人快照里，好人永远不是 true
      if (s.dayInfo?.canSelfDestruct && !wolves.includes(s.selfPlayer?.seatNo)) fail(`${s.selfPlayer?.seatNo} 号不是狼却能自爆`)
    }

    if (view === 'night') {
      checkNightScreens(snaps.map((s, i) => (sameStep[i] ? s : null)), judgeIndex)
      checkMechWolfSecrecy(snaps.map((s, i) => (sameStep[i] ? s : null)))
      for (let i = 0; i < everyone.length; i += 1) {
        const s = snaps[i]
        const panel = nightPanel(s)
        if (!panel || panel.done) continue
        const alive = (s.players || []).filter((p) => p.seatNo && p.alive).map((p) => p.seatNo)
        const nonWolf = alive.filter((seat) => !wolves.includes(seat))
        let button
        if (panel.kind === 'mech_wolf') {
          await mechWolfNight(everyone[i], roomId, s, alive, nonWolf)
          continue
        }
        if (panel.kind === 'wolf') {
          // 选过了就点确定（全员确定 5 秒后结束）；还没选就刀第一个好人
          button = panel.buttons.find((b) => b.action === 'confirm') || nightPanel(s, nonWolf[0]).buttons.find((b) => b.action === 'kill')
        } else if (panel.kind === 'witch') button = panel.buttons.find((b) => b.action === 'none')
        else if (panel.kind === 'seer' || panel.kind === 'psychic') button = nightPanel(s, alive.find((seat) => seat !== s.selfPlayer.seatNo)).buttons[0]
        else if (panel.kind === 'guard') {
          // 从号码最大的守：狼队刀号码最小的好人，同一套挑法会每晚守中刀口、一整局都是平安夜，测不到夜里的死因
          const pick = [...alive].reverse().find((seat) => seat !== s.nightInfo?.lastGuardSeat)
          button = nightPanel(s, pick).buttons.find((b) => !b.disabled)
        } else if (panel.kind === 'charm') {
          // 狼美人：魅惑一个好人（不能是自己，也不能是昨晚那个）
          const pick = nonWolf.find((seat) => seat !== s.nightInfo?.lastCharmSeat)
          button = nightPanel(s, pick).buttons.find((b) => !b.disabled)
        } else button = panel.buttons[0]
        if (button && !button.disabled) {
          await act(everyone[i], `/api/judge/rooms/${roomId}/night-action`, { actionType: button.action, targetSeatNo: button.target }, `night ${panel.kind}`)
        }
      }
    } else if (view === 'pending') {
      for (let i = 0; i < everyone.length; i += 1) {
        const panel = pendingPanel(snaps[i], 0)
        // 遗言全场可见，但只有本人和房主有按钮：交一次就够
        if (panel.kind === 'waiting' || !panel.buttons.length) continue
        const self = snaps[i].selfPlayer?.seatNo
        // 狼这边带人（狼王开枪、白狼王自爆带人）挑一个好人
        const pick = (wolves.includes(self) && panel.kind === 'hunter_shot' && panel.targets.find((seat) => !wolves.includes(seat))) || panel.targets[0]
        const chosen = panel.needsTarget ? pendingPanel(snaps[i], pick).buttons[0] : panel.buttons[0]
        if (self === taker && panel.kind === 'hunter_shot') {
          if (panel.title !== '自爆带走一人') fail(`白狼王自爆后的面板应该是带人：${panel.title}`)
          if (snaps.some((s, j) => j !== i && !s.judgeViewer && s.pending)) fail('白狼王选带谁的时候，别的玩家拿到了待办')
          taken = chosen.target
        }
        await act(everyone[i], `/api/judge/rooms/${roomId}/skill`, { decision: chosen.decision, targetSeatNo: chosen.target }, `skill ${panel.kind}`)
        if (panel.kind === 'last_words') break
      }
    } else if (view === 'sheriff') {
      const stage = sheriffPanel(hostSnap).stage
      if (stage === 'signup') {
        let signed = 0
        for (let i = 0; i < everyone.length; i += 1) {
          const panel = sheriffPanel(snaps[i])
          const seat = snaps[i].selfPlayer.seatNo
          // 自爆局：再让两只狼和三个好人上警（第二天还要有人接着竞选）
          const goods = (hostSnap.players || []).filter((p) => p.seatNo && p.alive && !wolves.includes(p.seatNo)).map((p) => p.seatNo)
          const wanted = seat <= 2 || (explode && (wolves.slice(0, 2).includes(seat) || goods.slice(1, 4).includes(seat)))
          if (panel.canSignUp && !panel.candidate && wanted) {
            await act(everyone[i], `/api/judge/rooms/${roomId}/sheriff`, { candidate: true }, 'sheriff signup')
            signed += 1
          }
          if (panel.candidate) signed += 1
        }
        if (signed >= 2) await advanceOrWait(host, roomId, hostSnap, 'close_sheriff_signup')
      } else if (stage === 'speech') {
        if (explode && hostSnap.currentDay > 1 && explosions === 0) fail('第二天接着竞选，但第一天没有自爆过')
        const exploder = explode && explosions < 2
          ? snaps.findIndex((s) => (hostSnap.sheriffCandidates || []).includes(s.selfPlayer?.seatNo) && identityCard(s, board)?.canSelfDestruct)
          : -1
        if (exploder >= 0) {
          const result = await act(everyone[exploder], `/api/judge/rooms/${roomId}/self-destruct`, undefined, 'self-destruct')
          explosions += 1
          const text = result.data?.latestAnnouncement || ''
          const expected = explosions === 1 ? '警长竞选推迟到明天' : '警徽流失'
          if (!text.includes(expected)) fail(`第 ${explosions} 次警上自爆公告应含「${expected}」：${text}`)
          console.log(`  ${snaps[exploder].selfPlayer.seatNo} 号警上自爆：${text}`)
        } else {
          await endSpeech(everyone, snaps, roomId, (s) => sheriffPanel(s).isSpeaker)
        }
      } else {
        for (let i = 0; i < everyone.length; i += 1) {
          const panel = sheriffPanel(snaps[i])
          if (panel.canVote && !panel.voted) {
            await act(everyone[i], `/api/judge/rooms/${roomId}/sheriff`, { targetSeatNo: panel.targets[0] }, 'sheriff vote')
          }
        }
      }
    } else if (view === 'announce') {
      // 停 5 秒自动开始发言 / 天黑；有法官时法官提前推进
      if (!hostSnap.phaseDeadline) fail('天亮公布没有倒计时')
      for (let i = 0; i < everyone.length; i += 1) {
        const panel = announcePanel(snaps[i])
        if (panel.canChooseOrder && !panel.chosenOrder) await act(everyone[i], `/api/judge/rooms/${roomId}/sheriff`, { speechOrder: panel.orderOptions[1].value }, 'speech order')
      }
      await advanceOrWait(host, roomId, hostSnap, hostSnap.nightNext ? 'start_night' : 'start_speech')
    } else if (view === 'speech') {
      // 阵容里有白狼王：第一个白天发言时自爆，接着在待办里带走一个好人
      const king = taker ? -1 : snaps.findIndex((s) => s.selfPlayer?.mechanic === 'white_wolf_king' && identityCard(s, board)?.canSelfDestruct)
      if (king >= 0 && wolves.length > 1) {
        taker = snaps[king].selfPlayer.seatNo
        const result = await act(everyone[king], `/api/judge/rooms/${roomId}/self-destruct`, undefined, 'self-destruct')
        if (result.data?.pending?.kind !== 'hunter_shot') fail(`白狼王自爆后应该直接选带人的目标：${JSON.stringify(result.data?.pending)}`)
        console.log(`  ${taker} 号（白狼王）自爆：${result.data?.latestAnnouncement || ''}`)
        continue
      }
      // 决斗局：骑士白天决斗一只狼（只报狼人 / 好人，出狼直接天黑）
      const knight = duel && !dueled ? snaps.findIndex((s) => identityCard(s, board)?.canDuel) : -1
      if (knight >= 0 && wolves.length) {
        const result = await act(everyone[knight], `/api/judge/rooms/${roomId}/duel`, { targetSeatNo: wolves[0] }, 'duel')
        dueled = true
        const text = result.data?.latestAnnouncement || ''
        if (!text.includes(`${wolves[0]}号是狼人`)) fail(`决斗出狼的公告不对：${text}`)
        if ((result.data?.players || []).some((p) => p.seatNo === wolves[0] && p.roleName)) fail('决斗翻了对方的牌')
        console.log(`  ${snaps[knight].selfPlayer.seatNo} 号决斗：${text}`)
        continue
      }
      // 发言人自己点「结束发言」；最后一位说完自动进投票
      await endSpeech(everyone, snaps, roomId, (s) => speechPanel(s).isSpeaker)
    } else if (view === 'vote') {
      for (let i = 0; i < everyone.length; i += 1) {
        const panel = votePanel(snaps[i])
        if (!panel.canVote || panel.voted) continue
        // 平常把狼投出去；狼人赢的打法里所有人都投好人（不投自己）
        const self = snaps[i].selfPlayer?.seatNo
        const target = (wolfWin
          ? panel.targets.find((seat) => !wolves.includes(seat) && seat !== self)
          : panel.targets.find((seat) => wolves.includes(seat))) ?? panel.targets[0]
        await act(everyone[i], `/api/judge/rooms/${roomId}/vote`, { targetSeatNo: target }, 'vote')
      }
    } else if (view === 'voteResult') {
      // 票型公布停 10 秒自动继续；有法官时法官提前推进
      await advanceOrWait(host, roomId, hostSnap, 'continue')
    }
    await sleep(1500)
  }
  fail('15 分钟内没跑完一局')
}

/** 机械狼那一步：面板上能做的那件事（学习 / 学到的技能 / 破盾刀）挑个目标做掉；带刀时的普通刀口在狼人那一步出。 */
async function mechWolfNight(token, roomId, s, alive, nonWolf) {
  const info = s.nightInfo || {}
  const self = s.selfPlayer.seatNo
  const others = alive.filter((seat) => seat !== self)
  const action = nightPanel(s, 0).buttons.find((b) => b.action !== 'none')?.action
  const target = {
    learn: others[0],
    check: others[0],
    poison: nonWolf[0],
    guard: others.find((seat) => seat !== info.lastGuardSeat),
    kill_pierce: nonWolf[1] ?? nonWolf[0],
  }[action]
  const panel = nightPanel(s, target || 0)
  const button = panel.buttons.find((b) => b.action === action)
  if (button && !button.disabled) {
    await act(token, `/api/judge/rooms/${roomId}/night-action`, { actionType: button.action, targetSeatNo: button.target }, `night mech_wolf ${button.action}`)
    console.log(`  机械狼：${panel.learnedText}${panel.armedText ? `，${panel.armedText}` : ''} → ${button.action} ${button.target}`)
  } else {
    await act(token, `/api/judge/rooms/${roomId}/night-action`, { actionType: 'none' }, 'night mech_wolf none')
    console.log(`  机械狼：${panel.learnedText}${panel.armedText ? `，${panel.armedText}` : ''} → 不行动`)
  }
}

/** 零场外：机械狼的信息只在他本人快照里；机械狼那一步所有人看到同一个截止时间。 */
function checkMechWolfSecrecy(snaps) {
  for (const s of snaps) {
    if (!s || s.selfPlayer?.mechanic === 'mech_wolf') continue
    const info = s.nightInfo || {}
    if (info.armed != null || info.learned != null || info.learnedRole != null) fail(`${s.selfPlayer?.seatNo ?? '法官'} 看到了机械狼的信息`)
  }
  const deadlines = new Set(snaps.filter((s) => s?.currentStep?.kind === 'mech_wolf').map((s) => s.currentStep.deadline))
  if (deadlines.size > 1) fail(`机械狼那一步截止时间不一致：${[...deadlines].join(' / ')}`)
}

/** 用户给定：白天每一步都按倒计时自动走。有法官时法官提前推进（顺便测这个按钮）；无法官房主没有推进按钮，等系统走。 */
async function advanceOrWait(host, roomId, hostSnap, action) {
  if (hostSnap.judgeViewer) {
    await hostDo(host, roomId, hostSnap, action)
    return
  }
  if (hostActions(hostSnap).length) fail(`无法官房主不该有推进按钮（阶段 ${hostSnap.currentPhase}）`)
}

/** 当前发言人自己结束发言（两种模式都一样）；没找到发言人就等到点自动换。 */
async function endSpeech(everyone, snaps, roomId, isSpeaker) {
  const index = snaps.findIndex((s) => s && isSpeaker(s))
  if (index >= 0) await act(everyone[index], `/api/judge/rooms/${roomId}/advance`, { action: 'next_speaker' }, 'end speech')
}

async function hostDo(host, roomId, hostSnap, action) {
  const item = hostActions(hostSnap).find((entry) => entry.action === action)
  if (!item) {
    fail(`房主操作栏里没有 ${action}（阶段 ${hostSnap.currentPhase}）`)
    return
  }
  await act(host, `/api/judge/rooms/${roomId}/advance`, item.payload, `advance ${action}`)
}

const games = []
if (MODE === 'both' || MODE === 'observer') games.push({ mode: 'observer', keyword: '守卫九人局', count: 9 })
if (MODE === 'both' || MODE === 'joined') games.push({ mode: 'joined', keyword: '预女猎白', count: 12 })
if (MODE === 'both' || MODE === 'wolfking') games.push({ mode: 'joined', keyword: '狼王守卫', count: 12 })
if (MODE === 'both' || MODE === 'explode') games.push({ mode: 'joined', keyword: '预女猎白', count: 12, explode: true })
if (MODE === 'both' || MODE === 'mechwolf') games.push({ mode: 'joined', keyword: '机械狼通灵师', count: 12 })
if (MODE === 'both' || MODE === 'guard9') games.push({ mode: 'joined', keyword: '守卫九人局', count: 9 })
if (MODE === 'both' || MODE === 'beauty') games.push({ mode: 'joined', keyword: '狼美人骑士', count: 12, duel: true })
if (MODE.startsWith('board:')) {
  const keyword = MODE.slice('board:'.length)
  const board = await findBoard(keyword)
  console.log(`板子「${board.name}」：${board.playerCount} 人，支持级别 ${board.judgeSupportLevel}`)
  if (board.judgeSupportLevel === 'full') games.push({ mode: 'joined', keyword: board.name, count: board.playerCount })
  else console.log('不是 full：开不了无法官房，只打有法官那一局；没机制的角色系统不结算')
  games.push({ mode: 'observer', keyword: board.name, count: board.playerCount, wolfWin: true })
}
if (!games.length) {
  console.log(`没有这个模式：${MODE}`)
  process.exit(1)
}
for (const game of games) await runGame(game)
console.log(`\n走过的视图：${[...seen].join(' ')}；房主播报台词出现 ${narrations} 次`)
console.log(problems.length ? `\n${problems.length} 个问题` : '\n没有发现问题')
process.exit(problems.length ? 1 : 0)
