export interface ApiResponse<T> {
  code: number
  msg: string
  data: T
}

export interface PageResponse<T> {
  list: T[]
  total: number
  page: number
  size: number
}

export interface FaqItem {
  question: string
  answer: string
}

export interface BoardRoleItem {
  roleId: number
  count: number
}

export interface Board {
  id: number
  name: string
  playerCount: number
  difficulty: string
  tags: string[]
  coverImage: string
  backgroundImage: string | null
  cardDescription: string
  briefConfig: string
  specialRules: string[]
  tips: string[]
  faqs: FaqItem[]
  ruleDetail: BoardRuleDetail
  winCondition: string
  ruleType: string
  status: number
  roles: BoardRoleItem[]
}

/** 角色的一条人物关系：对方 roleId + 一句话关系。 */
export interface RoleRelation {
  roleId: number
  label: string
}

/** 「按世界观起草」的请求：roleId 是正在编辑的已有角色，新建时为空。 */
export interface RoleDraftRequest {
  roleId: number | null
  name: string
  faction: string
  roleType: string
  skill: string
  notes: string
}

/** AI 起草的结果，只是草稿，填进表单后由管理员改完再保存。 */
export interface RoleDraft {
  alias: string
  title: string
  background: string
  relations: RoleRelation[]
}

export interface Role {
  id: number
  name: string
  /** 真名（世界观里的人名） */
  alias: string | null
  /** 称号，比如「看星的人」 */
  title: string | null
  relations: RoleRelation[]
  faction: string
  roleType: string
  camp: string
  skill: string
  background: string
  faqs: FaqItem[]
  portrait: string
  fullIllustration: string
  themeColor: string | null
  /** 电子法官技能机制（后端 service/judge/Mechanic 的 code），null = 不设置 */
  mechanic: string | null
}

/** 后台「技能机制」下拉的一项（GET /admin/roles/mechanics）。 */
export interface Mechanic {
  code: string
  label: string
  brief: string
  nightPriority: number | null
  wolfTeam: boolean
  /** 白天发言时能不能自爆（狼人、狼王）。是机制自带的技能，不是开关。 */
  canSelfDestruct: boolean
}

/** 夜间行动顺序里的一步，roleId 必须在本板子的阵容里。 */
export interface NightStep {
  roleId: number
  action: string
}

/** 某个角色在本板子里的细则。 */
export interface RoleRuleNote {
  roleId: number
  items: string[]
}

/** 不绑定角色的规则章节，比如警长竞选、遗言、平票处理。 */
export interface RuleSection {
  title: string
  items: string[]
}

/**
 * 电子法官规则（后端 domain/JudgeRules）：没写的项用默认值。
 * 通用配置项：上警默认值、发言 / 警上发言 / 狼队 / 单人行动时长。板子专属配置项：机械狼弹毒（默认关）。witchSelfSave 只是旧板子里可能还存着的值，后端一律按不能自救。
 */
export interface BoardJudgeRules {
  sheriffDefault?: boolean | null
  witchSelfSave?: 'first_night' | 'never' | null
  poisonBounce?: boolean | null
  speechSeconds?: number | null
  sheriffSpeechSeconds?: number | null
  wolfSeconds?: number | null
  roleSeconds?: number | null
}

export interface BoardRuleDetail {
  overview: string | null
  nightOrder: NightStep[]
  roleRules: RoleRuleNote[]
  sections: RuleSection[]
  judgeRules?: BoardJudgeRules | null
}

export type WorldCamp = 'good' | 'wolf' | 'third'

export interface WorldFaction {
  name: string
  camp: WorldCamp
  description: string | null
}

export interface WorldEvent {
  era: string | null
  title: string
  content: string | null
  roleIds: number[]
}

/** 世界观（夜镇编年史），后台整份编辑。 */
export interface WorldLore {
  townName: string | null
  tagline: string | null
  intro: string | null
  coverImage: string | null
  factions: WorldFaction[]
  events: WorldEvent[]
}

export interface UserView {
  openid: string
  nickname: string
  avatar: string
  status: number
  createTime: string
}

export interface LoginResponse {
  token: string
  user: UserView
}

export interface RecentBoard {
  id: number
  name: string
  updateTime: string
}

export interface DashboardSummary {
  boardCount: number
  onlineBoardCount: number
  boardsWithoutBackground: number
  roleCount: number
  rolesWithoutIllustration: number
  postCount: number
  commentCount: number
  openReportCount: number
  assistantQuestionsToday: number
  assistantFailuresToday: number
  recentBoards: RecentBoard[]
}

export interface PostSummary {
  id: number
  openid: string
  nickname: string
  avatar: string
  content: string
  title: string | null
  category: string | null
  boardId: number | null
  boardName: string | null
  images: string[]
  likeCount: number
  commentCount: number
  status: number
  liked: boolean
  createTime: string
}

export interface CommentView {
  id: number
  postId: number
  openid: string
  nickname: string
  avatar: string
  content: string
  likeCount: number
  liked: boolean
  status: string
  createTime: string
}

export interface ReportItem {
  id: number
  targetType: string
  targetId: number
  openid: string
  reason: string
  processStatus: string
  processBy: string | null
  processTime: string | null
  createTime: string
}

export interface AssistantAppearance {
  mascot: string
  accentColor: string
  dockLabel: string
}

export interface AssistantFeatureFlags {
  webSearchEnabled: boolean
  historyEnabled: boolean
}

export interface AssistantBootstrapResponse {
  enabled: boolean
  welcomeMessage: string
  quickQuestions: string[]
  latestSessionId: string | null
  appearance: AssistantAppearance
  featureFlags: AssistantFeatureFlags
}

/** AI 助手可切换的对话模型（OpenAI 兼容接口），apiKey 是打码后的 */
export interface AdminAiModel {
  id: number
  name: string
  baseUrl: string
  model: string
  apiKey: string
  enabled: boolean
  active: boolean
  /** 推理模型不先长篇思考再回答（vLLM 的 chat_template_kwargs.thinking = false） */
  disableThinking: boolean
  remark: string | null
  updateTime: string | null
}

export interface AdminAiModelPayload {
  name: string
  baseUrl: string
  model: string
  apiKey: string
  enabled: boolean
  disableThinking: boolean
  remark: string
}

export interface ModelTestResult {
  ok: boolean
  latencyMs: number
  reply: string | null
  error: string | null
}

export interface AdminAiConfig {
  base: {
    enabled: boolean
    welcomeMessage: string
    quickQuestions: string[]
    temperature: number
    maxSuggestions: number
  }
  provider: {
    platform: string
    model: string
    baseUrl: string
    apiKey: string
  }
  volcengine: {
    baseUrl: string
    embeddingModel: string
    embeddingApiKey: string
    searchModel: string
    searchApiKey: string
  }
  prompt: {
    systemPrompt: string
    recommendationPrompt: string
    refusalPrompt: string
  }
  retrieval: {
    topK: number
    similarityThreshold: number
    historyWindow: number
  }
  search: {
    webSearchEnabled: boolean
  }
  safety: {
    unsupportedMessage: string
    blockedKeywords: string[]
  }
  ui: {
    mascot: string
    dockLabel: string
    accentColor: string
  }
}

export interface AdminAiDocument {
  id: number
  name: string
  fileName: string | null
  sourceType: string
  sourceKey: string
  sourceId: string | null
  summary: string | null
  chunkCount: number
  processingStatus: string
  reviewStatus: string
  publishVersionId: number | null
  lastError: string | null
  createTime: string
  updateTime: string
}

/** 一份资料的原文（AI 拿到的就是这些字） */
export interface AdminAiDocumentContent {
  id: number
  name: string
  sourceType: string
  sourceKey: string
  contentText: string | null
}

export interface AdminAiVersion {
  id: number
  versionName: string
  notes: string | null
  documentIds: number[]
  current: boolean
  publishedBy: string | null
  createTime: string
}

export interface AdminAiLog {
  id: number
  openid: string | null
  sessionId: string | null
  userMessage: string
  answerType: string
  hitSources: string[]
  usedWebSearch: boolean
  latencyMs: number
  success: boolean
  failureType: string | null
  traceId: string
  createTime: string
  /** 这次的回答全文，找不到对应会话消息时为空 */
  answer: string | null
}

export interface AdminPlaygroundRequest {
  message: string
  scene?: string
  pageContext?: Record<string, unknown>
  /** 编排页的草稿：试答用还没发布的设置 */
  config?: AdminAiConfig
  modelId?: number | null
  /** 预览里这段对话之前的问答，和小程序会话里的历史一样 */
  history?: { role: 'user' | 'assistant'; content: string }[]
}

/** 设置的一个发布版本（快照里不含 Key） */
export interface AdminConfigVersion {
  id: number
  notes: string | null
  publishedBy: string | null
  createTime: string
  modelId: number | null
  modelName: string | null
  config: AdminAiConfig
}

export interface AdminConfigPublishResult {
  version: AdminConfigVersion
  config: AdminAiConfig
}

export interface AdminPlaygroundHit {
  title: string
  /** BOARD / ROLE / WORLD / DOCUMENT */
  sourceType: string
  score: number
}

export interface AdminPlaygroundResult {
  answer: string
  answerType: string
  /** RECOMMEND / KNOWLEDGE / REFUSE */
  intent: string | null
  reason: string | null
  hits: AdminPlaygroundHit[]
  boards: { id: number; name: string; playerCount: number; difficulty: string; reason: string }[]
  usedWebSearch: boolean
  model: string | null
  failureType: string | null
  /** route 判断问题 / retrieve 查资料 / generate 模型生成，毫秒 */
  timings: Record<string, number>
  totalMs: number
}

// ---------- 玩家页（/admin/players） ----------

export interface PlayerTotals {
  players: number
  newInRange: number
  newToday: number
  newYesterday: number
  newSameDayLastWeek: number
  /** 打开过或做过事 */
  active: number
  /** 入座、建房、记笔记、问问、收藏做过任意一件 */
  acted: number
  /** 上一段同样长的时间里活跃的人 */
  activePrev: number
  seatedEver: number
  retentionCohort: number
  retentionReturned: number
}

export interface PlayerDaily {
  date: string
  newPlayers: number
  active: number
  acted: number
  games: number
}

export interface PlayerFeature {
  key: 'seat' | 'host' | 'note' | 'ask' | 'favorite'
  label: string
  users: number
  count: number
}

export interface PlayerFunnelStep {
  key: string
  label: string
  users: number
}

export interface PlayerOverview {
  days: number
  today: string
  totals: PlayerTotals
  daily: PlayerDaily[]
  features: PlayerFeature[]
  funnel: PlayerFunnelStep[]
  games: {
    started: number
    finished: number
    avgPlayers: number
    withJudge: number
    withoutJudge: number
    topBoards: { name: string; games: number }[]
  }
  /** 周一到周日 × 0~23 点 */
  heat: number[][]
}

export interface PlayerRow {
  openid: string
  nickname: string | null
  avatar: string | null
  createTime: string
  lastActiveTime: string | null
  lastOpenTime: string | null
  played: number
  hosted: number
  notes: number
  asks: number
  favorites: number
  topBoard: string | null
}

export interface PlayersList {
  today: string
  players: PlayerRow[]
}

export interface PlayerTimelineItem {
  time: string
  kind: 'seat' | 'host' | 'note' | 'ask' | 'favorite' | 'join'
  title: string
  detail: string | null
  result: 'win' | 'lose' | 'draw' | 'playing' | 'lobby' | 'good' | 'wolf' | null
}

export interface PlayerDetail {
  player: PlayerRow
  activeDays: number
  roles: { role: string; count: number }[]
  good: { wins: number; losses: number }
  wolf: { wins: number; losses: number }
  timeline: PlayerTimelineItem[]
}
