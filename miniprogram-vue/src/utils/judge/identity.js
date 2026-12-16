// 玩家自己的身份牌（纯函数，有单测）。导航栏的「身份」入口每个入座的玩家都有，点开才显示，不会因人而异。
// 法官不拿牌（他在座位上看全场身份），开局前也没有身份。

const SHERIFF_PHASES = new Set(['sheriff_signup', 'sheriff_speech', 'sheriff_vote', 'sheriff_pk'])

/**
 * 骑士的决斗按钮（roles/骑士.md）：活着的骑士一直有这个按钮，只在白天发言时能点；
 * 不能点时写明原因（用户给定：警上发言时是禁用状态）。决斗过没有看公开的对局记录。
 */
function duelButton(snapshot, self) {
  if (self.mechanic !== 'knight' || self.alive === false) return null
  if (snapshot.dayInfo?.canDuel) return { enabled: true, hint: '' }
  const used = (snapshot.rounds || []).some((round) => (round.skills || []).some((skill) => skill.kind === 'duel' && skill.actorSeatNo === self.seatNo))
  if (used) return { enabled: false, hint: '本局已经决斗过了' }
  if (SHERIFF_PHASES.has(snapshot.currentPhase)) return { enabled: false, hint: '警长竞选环节不能决斗' }
  return { enabled: false, hint: '白天发言时才能决斗' }
}

export function identityCard(snapshot, board) {
  const self = snapshot?.selfPlayer
  if (!self?.seatNo || !self.roleName || snapshot.judgeViewer || snapshot.roomStatus === 'lobby') return null
  const role = (board?.roles || []).find((item) => item?.name === self.roleName)
  const camp = self.faction === '狼人' ? '狼人阵营' : self.faction && self.faction !== '好人' ? `${self.faction}阵营` : '好人阵营'
  return {
    seatNo: self.seatNo,
    roleName: self.roleName,
    camp,
    wolf: self.faction === '狼人',
    art: role?.fullIllustration || '',
    alive: self.alive !== false,
    // 自爆、决斗按钮只放在身份弹层里：别人看不到谁的弹层多一个按钮；能不能用只看本人快照
    canSelfDestruct: Boolean(snapshot.dayInfo?.canSelfDestruct),
    // 点「自爆」时的确认只问要不要自爆（用户给定）：之后的带人、遗言由引擎走，不在这里解释；所有能自爆的角色同一句
    selfDestructText: '确定自爆？',
    canDuel: Boolean(snapshot.dayInfo?.canDuel),
    duel: duelButton(snapshot, self),
  }
}

/** 骑士决斗能选的人（roles/骑士.md）：除自己外活着的玩家，按座位号。 */
export function duelTargets(snapshot) {
  const selfSeat = snapshot?.selfPlayer?.seatNo
  return (snapshot?.players || [])
    .filter((player) => player?.seatNo && player.seatNo !== selfSeat && player.alive !== false)
    .sort((a, b) => a.seatNo - b.seatNo)
    .map((player) => ({ seatNo: player.seatNo, label: `${player.seatNo} 号${player.nickname ? ` ${player.nickname}` : ''}` }))
}
