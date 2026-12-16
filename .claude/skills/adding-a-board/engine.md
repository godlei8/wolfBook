# 给角色做引擎机制

阵容里有角色没有机制（`roles.mechanic` 为空）、又要开无法官房时才走这一阶段。一次做一个角色，做完一个再做下一个。

**前提**：这个角色的规则文件没有待拍板，推演表已经被开发者确认（见 rules-interview.md）。

**REQUIRED SUB-SKILL:** 用 superpowers:test-driven-development。推演表的每一条先写成失败的测试，再改引擎。

## 四条不能破的线

1. **引擎认机制不认名字**。不在代码里写角色名、板子名判断。
2. **不给角色加开关**。选了机制就有它的全部技能。同一规则确实要两种玩法，做成板子专属配置（默认值写在机制上），先问开发者。
3. **零场外**。这一步的时长固定，持有者出局、不能发动都照叫照等；别人手机上同一位置是同样大小的面板；私密信息只进本人的 `nightInfo` / `dayInfo`。
4. **规则是纯函数**。结算写在 `service/judge/` 里，`JudgeService` 只编排、鉴权、落库。

## 动手前：先读最像的现有流程

设计之前把引擎里最像的那条流程从头读到尾，再决定加在哪。新技能几乎都能接在现有的某一段上：

| 新技能像什么 | 先读 |
|---|---|
| 夜里多一步、改结算 | `NightPlan`、`NightStepRules`、`NightResolver`，和狼美人的魅惑（`NightKind.CHARM`）怎么接进去的 |
| 出局时 / 出局后选一个人 | 出局待办队列：`JudgeLastWords.arrange`，`JudgeService` 的 `startPending`、`resolvePending`（猎人开枪 `hunter_shot`） |
| 白天自己发动 | `JudgeService.selfDestruct`、`duel` |
| 警长竞选时能发动 | `explodeOnStage`、`closeStageOut`、`enterDayAnnounce`，见下面「警上」 |

**能复用现有的待办种类和公开事件就复用**（白狼王自爆带人用的就是开枪的 `hunter_shot`：同一种待办、同一条公开事件、同一句公告）。旧版小程序认识它，面板、对局记录、笔记不用等新版就能用，只是文字是旧的；后面「上线顺序」也因此宽松得多。新造一种待办或事件，旧版小程序上这个技能就点不了。

**警上（警长竞选阶段）用的技能要单独推一遍。** 这时昨夜的死讯还没公布，昨夜的死者在库里还是活的（存在 `phase_data.pendingDeaths`），快照里也是活的。三件事规则文件里都要有答案，没有就回阶段一问：

- 目标是昨夜已经死了的人，怎么算。
- 判「最后一只狼」「胜负已定」时，昨夜死的人算不算已出局。
- 技能的公告和昨夜死讯谁先。现有的警上自爆是当场就公布昨夜死讯；要先发动技能、后公布，得自己把这一步排在 `enterDayAnnounce` 前面，状态记进 `phase_data`（先登记键）。

## 后端要动的地方

路径前缀 `backend/src/main/java/com/wolfbook/backend/`。不是每个机制都要动全部，按角色的技能挑；拿不准时看加狼美人和骑士的那次提交：`git show --stat 2c33404`。

| 做什么 | 文件 | 说明 |
|---|---|---|
| 登记机制 | `service/judge/Mechanic.java` | 加一个枚举值：code、中文名、一句简介、夜间类型、能交的动作、默认夜间优先级、是否狼队、是否单人神职、能否开枪、能否自爆。特有能力加一个方法（像 `charms()`、`canDuel()`） |
| 夜里有新的一步 | `service/judge/NightKind.java` | 已有类型够用就不加（空步用 `IDLE`） |
| 排夜间顺序 | `service/judge/NightPlan.java` | 默认排在哪、这一步多长、和狼队的先后约束 |
| 这一步谁能交、能交哪种动作 | `service/judge/NightStepRules.java` | `holders` 和 `check` |
| 目标和次数的限制、夜晚结算 | `service/judge/NightResolver.java` | `validate` 管不能选自己、不能连选、用药次数；结算管死亡、免死、死因 `Outcome.causes` |
| 读座位状态、给提交定类型 | `service/JudgeRoomSupport.java` | `status_json` 读成 `SeatState`；夜间提交属于哪种步骤 |
| 白天技能、出局连锁 | `service/JudgeService.java` | 新接口再加 `controller/api/ApiJudgeController.java` 和 `dto/WolfbookDtos.java` |
| 发言、遗言、投票、胜负受影响 | `service/judge/JudgeDayFlow.java`、`JudgeLastWords.java`、`VoteResolver.java`、`WinJudge.java` | 只在规则碰到时动 |
| 要记状态 | `service/judge/JudgeStateKeys.java` | `phase_data` / `status_json` 的新键**先登记**，否则集成测试会失败 |
| 本人看到的信息 | `service/JudgeSnapshotAssembler.java` | 只给本人；事件的可见性在 `canViewEvent` |
| 已有角色回填机制 | `config/ContentSchemaInitializer.java` 的名字 → 机制表，加 `deploy/sql/<日期>-<机制>-mechanic.sql` | 照 `2026-11-16-wolf-beauty-knight-mechanic.sql`，按**库里的**角色名 |
| 升级前开局的座位按名字兜底 | `service/judge/RoleSkillRegistry.java` 的 `LEGACY_NAMES` | 库里的角色名 → 机制 |
| 测试用的种子 | `support/DatabaseSeeder.java` 的 `seedRoleMechanics` | 种子角色写上机制；没有带这个角色的种子板子就加一个 |
| 板子专属配置 | `domain/JudgeRules.java` + 后台板子编辑页 | 只在第 2 条线的情况下 |

## 后端测试（路径前缀 `backend/src/test/java/com/wolfbook/backend/`）

| 测什么 | 文件 |
|---|---|
| 机制登记、板子支持级别变成 full | `service/judge/RoleSkillRegistryTests.java` |
| 机制总数（后台下拉的选项数，加一个机制就要加一） | `BackendApplicationTests.java` |
| 夜间顺序和约束 | `service/judge/NightPlanTests.java` |
| 能不能这样行动 | `service/judge/NightStepRulesTests.java` |
| 结算，推演表逐条 | `service/judge/NightResolverTests.java` |
| 白天、遗言、胜负 | `JudgeDayFlowTests`、`JudgeLastWordsTests`、`WinJudgeTests`、`VoteResolverTests` |
| 整局流程和接口 | `controller/JudgeFlowIntegrationTests.java` |
| **零场外** | 同上：新的私密字段加进 `assertNoLeak`，并给带这个角色的板子加一条 `noPlayerSeesAnotherPlayersSecrets*`，至少走到第二天 |

跑测试：`powershell -ExecutionPolicy Bypass -File .\scripts\test-backend.ps1`（会连带跑 SNAPSHOT 隔离那一遍）。只跑一部分时在 `backend/` 下 `./mvnw -q test -Dtest='JudgeFlowIntegrationTests#*关键词*'`；`-q` 全过时什么都不打印，条数看 `target/surefire-reports/`。

集成测试里几处是按角色名写的，加了新的狼队角色、新的私密信息要跟着加，不然测试自己会报假问题：

- `WOLF_TEAM`（零场外扫描里「谁本来就该看到狼队」）和 `Game.finishNight` 里出刀的狼。
- `assertNoLeak`：新的私密字段、只发给本人的待办。
- `playAndScan`：夜里有新的一步时让它真的交一次行动。

**角色有了机制以后，原来拿它当「没机制」例子的测试会失败**（`BackendApplicationTests` 的 `boardDetailReportsHowMuchTheElectronicJudgeSupports`、`seededRolesCarryTheirMechanic`，`JudgeFlowIntegrationTests.joinedModeIsOnlyForFullBoards`）。这不是引擎坏了：换成还没有机制的种子角色，种子板子里没有带它的，就在测试里用后台接口现建一个板子、用完删掉。

## 小程序要动的地方（路径前缀 `miniprogram-vue/src/`）

画面上的判断全在 `utils/judge/` 的纯函数里，视图只渲染。

| 做什么 | 文件 | 测试（`miniprogram-vue/tests/`） |
|---|---|---|
| 夜里他的操作面板 | `utils/judge/night-panel.js`、`pages/judge/views/NightView.vue` | `judge-night-panel.test.mjs` |
| 板子详情页的夜间步骤和台词 | `utils/judge/night-order.js` | `judge-night-order.test.mjs` |
| 房主播报 | `utils/judge/voice-cue.js` | `judge-voice-cue.test.mjs` |
| 对局记录里怎么写 | `utils/judge/game-log.js` | `judge-game-log.test.mjs` |
| 法官视角（今晚汇总、狼队名单、步骤排序） | `utils/judge/judge-bar.js`、`judge-desk.js` | `judge-bar.test.mjs`、`judge-desk.test.mjs` |
| 白天技能按钮 | `utils/judge/identity.js`、`day.js`、`pages/judge/room.vue`、`services/api.js` | `judge-identity.test.mjs`、`judge-day.test.mjs` |
| 出局后的选人面板（开枪、带人、移交警徽） | `utils/judge/pending.js`、`pages/judge/views/PendingView.vue` | `judge-pending.test.mjs` |
| 新的公开事件进笔记 | `utils/notes/sync.js` | `notes-sync.test.mjs` |

面板上的字，开发者定的两条规矩（所有板子、所有角色）：

- **不解释引擎已经在走的规则和时长。** 面板只放标题、倒计时、状态和按钮；确认框只问这件事做不做（「确定自爆？」），不写「之后有 60 秒遗言」「先有 20 秒选人」「到点算不带」这类话。玩家需要知道的选择写在按钮上（「不带人」）。
- **带座位号的描述不只写数字。** 句子交给 `utils/judge/seat-face.js` 的 `seatLine(snapshot, text)` 拆成文字和头像，模板照别的视图里 `nt-line` 那一行写（头像自带号码）。按钮上的字和播报台词照旧写号码。新写的每一句带「N 号」的话都要走它。
- **新的出局方式要有标签。** 出局的人座位头像上盖着怎么出局的（放逐 / 死亡 / 自爆 / 带走 …），来自 `utils/judge/stage.js` 的 `seatFates`，只读公开的对局记录。技能带来新的公开出局事件时在那里加一种，`judge-stage.test.mjs` 加一条。

其他：

- 视图里不嵌自定义组件；WXSS 不用 `*` 选择器；样式用全局 `nt-*` 类，不写死色值。
- 改了 WXSS / WXML，用微信开发者工具自带的编译器查一遍，H5 看不出小程序的编译错误。
- 跑测试：在 `miniprogram-vue/` 下 `node --test "tests/*.test.mjs"`。

## 后台要动的地方

`admin/src/utils/board.ts`：机制的中文名、狼队机制名单、没配夜间顺序时的默认顺序和台词，和后端同口径。测试在 `admin/tests/board.test.mjs`，跑 `node --test "tests/*.test.mjs"`，再 `npm run build` 过类型检查。

## 让模拟对局会用这个技能

单测和集成测试过了只是关 2。整局打下来对不对，在阶段四的本地模拟对局里验（board.md 第 5 节），那时板子已经在本地库里。这里先把联调脚本 `miniprogram-vue/scripts/judge-e2e.mjs` 准备好：

- 出局待办（开枪、带人、移交警徽）：脚本已经会处理，有目标的选第一个，狼这边带人挑好人。复用了现有待办的技能不用再教它怎么选，只要教它什么时候发动。
- 夜里的新面板：脚本对不认识的面板只点第一个按钮。要它真的选目标，照 `guard`、`charm` 的写法在 `runGame` 里加一个分支。
- 白天的新技能：照 `duel`、`explode` 的写法加一个选项和一局固定的打法，结束时检查对局记录里有这件事。`board:<板子名>` 模式不带选项，新技能要在这个模式下也会用到：按本人快照里的机制触发（白狼王是「阵容里有他就在第一个白天发言时自爆」），不要只挂在某个固定模式的选项上。
- 新的私密信息：照 `checkMechWolfSecrecy` 加一条「别人的快照里没有它」的检查。

## 文档跟着改（同一次提交）

- 角色文件的「机制」一行；`roles/README.md` 表里的机制；`house-rules/README.md`「引擎还没有的机制」里去掉它。
- `docs/design/world-lore.md` 规则对照表：每条规则在世界里要有原因。改完跑 `python scripts/world-lore-sql.py deploy/sql/<日期>-world-lore.sql`。
- `CLAUDE.md` 和 `AGENTS.md`：机制清单、快照新字段、测试清单、e2e 模式。

## 上线顺序

引擎改了就要发后端，画面改了还要发小程序，顺序不能乱：

1. 后端和后台先上（步骤见 CLAUDE.md「部署」）。
2. 小程序由开发者在微信开发者工具上传、提审、发布。
3. **新版小程序发布之前，带这个角色的板子不能变成玩家开得了无法官的状态**：旧版小程序没有他的操作面板，轮到他时什么都点不了，技能等于没有。
   - 例外：技能完全走现有的面板和待办（见「动手前」的复用），旧版小程序上也点得了，只是文字是旧的、法官视角可能少算他一票。这时把「旧版上会是什么样」逐条列给开发者，由他决定等不等新版。
   - 板子是新建的：保持下架，机制回填 SQL 可以先跑。
   - 板子线上已经上架（原来是 partial）：机制回填 SQL 一跑它立刻变 full。要么等新版发布后再跑回填，要么先问开发者同意把板子下架。
4. 新版发布后：跑机制回填 SQL（还没跑的话），上架板子。

生成迁移时文件名用当天日期；同名文件已经存在就加 `-2`，不覆盖已经提交的迁移（`world-lore-sql.py`、`judge-rules-sql.py` 都一样）。
