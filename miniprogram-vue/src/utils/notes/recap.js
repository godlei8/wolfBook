// 对局笔记的「全部记录」（纯函数，有单测）：按天看（每天的昨夜、警长竞选、每人说了什么、放逐票型、我的判断），
// 按人看（每人跳了什么、怎么出局的、每天说了什么投了谁、上警 / 退水、谁踩过 / 保过他、他得过几票）。
import { OUT_TEXT, bySpeakOrder, dayOuts, electionDone, rank, seatsText as nums, sheriffOn, speechOf, speechWords, voteDone, workCopy } from './table.js'
import { guessOptions } from './board.js'

// 我标的颜色：特殊狼按狼、第三方按第三方
const toneOf = (N, guess) => (guess ? (guessOptions(N).find((g) => g.v === guess) || { tone: 'wolf' }).tone : '')

const has = (x) => Boolean(x.step.length || x.good.length || x.gold.length || x.kill.length || x.idle || x.duel || x.text)
const range = (n) => Array.from({ length: n }, (_, i) => i + 1)

// lead：当选 / 被放逐的那一条（金色），没结果时是票最多的那几条
function voteBars(N, groups, plain, d, stored, winner = 0) {
  const ranked = rank(N, groups, plain, d, stored)
  const top = ranked.length ? ranked[0].count : 0
  return ranked.map((g) => ({
    no: g.target, voters: nums(g.voters), count: `${g.count} 票`, pct: Math.round((g.count / top) * 100),
    lead: winner ? g.target === winner : g.count === top,
  }))
}

/** 按天：最新的一天在最上面。room 时没公布的昨夜写「还没公布」。 */
export function recapByDay(note, { room = false } = {}) {
  const N = workCopy(note)
  return range(N.days).reverse().map((d) => {
    const data = N.dayData[d]
    const dead = data.dead
    const sheriff = sheriffOn(N, d)
    let night = { text: room ? '还没公布' : '没记', muted: true }
    if (dead.length) night = { text: `${nums(dead)} 号出局`, muted: false }
    else if (data.peace) night = { text: '平安夜', muted: false }
    const e = data.election
    const election = e.up.length || e.votes.length || e.elected || e.lost
      ? {
        title: e.elected ? `${e.elected} 号当选警长` : e.lost ? '警徽流失' : electionDone(e) ? '没有警长' : '警长竞选',
        up: e.up.length ? `上警 ${nums(e.up)}${e.off.length ? `，${nums(e.off)} 退水` : ''}` : '',
        bars: voteBars(N, e.votes, true, d, true, e.elected),
      }
      : null
    const speeches = bySpeakOrder(N, d, range(N.playerCount).filter((no) => has(speechOf(N, d, no))))
      .map((no) => {
        const x = speechOf(N, d, no)
        return { no, tone: toneOf(N, N.seats[no].guess), words: speechWords(N, x), quote: x.text }
      })
    const done = voteDone(data)
    const vote = data.votes.length || data.abstain.length
      ? {
        title: data.exiled ? `${data.exiled} 号被放逐` : done ? '没人出局' : '放逐投票',
        bars: voteBars(N, data.votes, false, d, done, data.exiled),
        abstain: data.abstain.length ? `弃票 ${nums(data.abstain)}` : '',
      }
      : null
    // 白天出局的人：「6 号自爆」「1 号被带走」（被放逐的写在放逐那一节）
    const outs = dayOuts(N, d)
      .filter((no) => !(N.seats[no].out === 'exile' && no === data.exiled))
      .map((no) => `${no} 号${OUT_TEXT[N.seats[no].out].slice(1)}`)
      .join('，')
    return {
      day: d, title: `第 ${d} 天`, night, sheriff: sheriff ? `警长 ${sheriff} 号` : '', election, speeches, outs, vote, judgment: data.judgment,
    }
  })
}

/** 按人：一个座位一行。 */
export function recapBySeat(note) {
  const N = workCopy(note)
  return range(N.playerCount).map((no) => {
    const seat = N.seats[no]
    const lines = []
    const stepBy = new Set()
    const goodBy = new Set()
    const got = []
    for (let d = 1; d <= N.days; d += 1) {
      const data = N.dayData[d]
      const x = speechOf(N, d, no)
      const e = data.election
      const up = e.up.includes(no) ? (e.off.includes(no) ? '上警后退水' : '上警') : ''
      const group = data.votes.find((g) => g.voters.includes(no))
      const vote = group ? `投 ${group.target}` : data.abstain.includes(no) ? '弃票' : ''
      if (has(x) || vote || up) {
        // 只有一天时每行都写「第 1 天」是废话
        lines.push({ day: N.days > 1 ? `第 ${d} 天` : '', words: speechWords(N, x), quote: x.text, up, vote })
      }
      for (let other = 1; other <= N.playerCount; other += 1) {
        const y = speechOf(N, d, other)
        if (y.step.includes(no) || y.kill.includes(no)) stepBy.add(other)
        if (y.good.includes(no) || y.gold.includes(no)) goodBy.add(other)
      }
      const ranked = rank(N, data.votes, false, d, voteDone(data))
      const mine = ranked.find((g) => g.target === no)
      if (mine) got.push(N.days > 1 ? `第 ${d} 天 ${mine.count} 票` : `${mine.count} 票`)
    }
    const heard = [
      stepBy.size && { k: '被踩', v: nums([...stepBy]) },
      goodBy.size && { k: '被保', v: nums([...goodBy]) },
      got.length && { k: '得票', v: got.join('，') },
    ].filter(Boolean)
    const out = seat.out ? `第 ${seat.outDay} ${OUT_TEXT[seat.out]}` : ''
    return {
      no, tone: toneOf(N, seat.guess), claim: seat.claim ? `跳${seat.claim}` : '', out, gone: Boolean(seat.out), lines, heard,
      sheriff: Boolean(seat.sheriff),
      empty: !seat.claim && !seat.out && !seat.sheriff && !lines.length && !heard.length,
    }
  })
}
