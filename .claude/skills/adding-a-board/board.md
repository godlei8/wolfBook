# 板子进库、本地模拟对局和上线

前提：规则已经被开发者确认（rules-interview.md），阵容里要做的机制已经做完并通过测试（engine.md）。

只用现有机制的板子不改引擎、不改表；规则文件就是设计稿，不用另写 `docs/superpowers/specs/`。

## 1. 规则文件

新建 `docs/judge/house-rules/<编号>-<板子名>.md`，照 `10-守卫九人局.md` 写五节：玩法概述、阵容、胜负、夜间顺序、板子配置。

- **编号**连续排，新板子用现有最大编号加一（`ls docs/judge/house-rules/`）。脚本只认文件名前两位数字，所以最多到 99。
- **阵容**写成一行：`平民 ×4、预言家、女巫、守卫、狼人 ×4`，用文档里的角色名。脚本按这个格式解析。
- **角色规则**一节不手写，脚本生成。角色的行为写在角色文件里，不写进板子文件。
- **夜间顺序**：守卫、机械狼人在狼人前，女巫在狼人后；狼队合成一步；平民不写。
- **新互动**：看这次阵容里有没有哪两个角色从没同场过。列出现有各板的阵容对比：

  ```bash
  grep -h -A2 "^## 阵容" docs/judge/house-rules/[0-9]*.md
  ```

  没同场过的每一对都要在规则对话里问过，答案写进角色文件。

索引也要改：

- `docs/judge/house-rules/README.md`：索引表加一行（第一列写编号）；full 的板子再把编号加进「进库」和「已对齐」两处。
- `docs/README.md`（存在的话）：板子表加一行，还没有图的列写「尚无定稿」。

## 2. 生成规则详情

1. full 的板子：`scripts/judge-rules-sql.py` 的 `SQL_BOARDS` 加 `"<编号>": "<库里的板子名>"`。partial 的不加（还没拍板或系统不结算的规则不写给玩家看）。
2. 文档里的角色名和库里不一样（狼王 / 黑狼王）：在 `DB_ROLE` 加一条映射。
3. 生成，文件名用当天日期；同名文件已经存在就加 `-2`，不覆盖：

   ```bash
   python scripts/judge-rules-sql.py deploy/sql/<日期>-board-rule-detail.sql
   ```

4. 输出里不能有「没有角色文件」。
5. 脚本每次都会重写全部板子文件和 `miniprogram-vue/src/utils/judge/common-rules.data.js`，生成的 SQL 也包含 `SQL_BOARDS` 里的所有板子。跑完看 `git status`：
   - 别的板子文件变了：说明有角色文件改过，确认是这次要的改动。
   - `common-rules.data.js` 变了：通用规则变了，**小程序要发版**才生效，告诉开发者。

## 3. 建板 SQL

新建 `deploy/sql/<日期>-<拼音或英文名>-board.sql`，照 `2026-12-15-nightmare-guard-board.sql`：

- 按名字找角色，可重复执行（已有同名板子时什么都不做），`status` 0（下架）。
- `brief_config` 是 `角色名x数量`，空格分隔，用**库里的**角色名。
- 各角色数量之和等于 `player_count`。
- `win_condition` 里有「屠城」才是屠城，其余都按屠边。
- `difficulty`（入门 / 进阶 / 烧脑）、`tags`、`rule_type`（标准板 / 功能板 / 短局…，库默认「标准板」）用规则对话里问到的。
- 不写 `nightOrder` 和 `judgeRules`：不配时引擎按机制排顺序、用默认节奏。只有规则文件的夜间顺序和默认不同，或有板子专属配置，才去后台板子编辑页配。

板子名不要包含另一个板子的名字，也不要被别的板子名包含（联调脚本先找名字全等的，找不到才按「包含」找；它的旧模式都是按关键词找的）。

**库里已经有同名板子时**，建板 SQL 什么都不做，要自己对齐。拿 `check.sql` 第 3 条的结果和规则文件比：阵容、人数、胜负、状态、有没有在后台配过夜间顺序（`night_order_steps` 不是 0 就是配过，引擎按配的走，不按机制自动排）。有差别就列给开发者，问改库还是改规则文件；改库另写一份按名字 `UPDATE` 的迁移，不改已经提交的 SQL。

## 4. 本地库

1. 先跑建板 SQL，再跑规则详情 SQL（它按名字 `UPDATE`，板子不存在时一行都不改，也不报错）。各跑两遍，确认可重复：

   ```bash
   python .claude/skills/adding-a-board/scripts/db.py local deploy/sql/<建板>.sql
   python .claude/skills/adding-a-board/scripts/db.py local deploy/sql/<规则详情>.sql
   ```

2. 核对：

   ```bash
   python .claude/skills/adding-a-board/scripts/db.py local .claude/skills/adding-a-board/scripts/check.sql <板子名>
   ```

   阵容人数对；细则组数等于阵容里的角色种数；第 5 条没有结果；每个角色都有机制（没有的会标「(无机制)」）。

## 5. 本地模拟对局

单测只证明每条规则各自对。板子能不能从建房一路打到结果页，要真打一局才知道。**这一步没过不上线。**

1. 本地把板子上架。模拟脚本从板子列表里找它，下架的找不到：

   ```sql
   UPDATE boards SET status = 1 WHERE name = '<板子名>';
   ```

   写成 `.sql` 文件用 `db.py local` 跑。只改本地库，线上的上架由开发者在后台做。
2. 起后端：`powershell -ExecutionPolicy Bypass -File .\scripts\start-backend-dev.ps1`。已经在跑、并且这次没改过后端代码，就不用重启；改过后端代码必须重启，旧进程跑的还是旧代码。
3. 在 `miniprogram-vue/` 下跑。真实计时，9 人板两局约 9 分钟，人多的更久，放后台跑，不要中途打断。输出全部留着，不要只截最后几行（开头那行有支持级别）：

   ```bash
   node scripts/judge-e2e.mjs http://127.0.0.1:8088 "board:<板子名>"
   ```

   它按名字找板子，用模拟账号坐满，打两局：

   | 局 | 怎么打 | 验什么 |
   |---|---|---|
   | 无法官（只有 full 的板子有） | 每个人按自己手机上的面板正常行动，白天投狼 | 系统自己能把一局推到底，胜负判得对 |
   | 有法官 | 所有人都投好人 | 狼人能赢，胜负判断两个方向都对 |

   每一轮它把每个人的快照交给小程序的视图逻辑，检查零场外（别人的身份、别人的夜间信息不出现在你手机上）和每个请求的格式。

4. **过关的标准，四条都要**：
   - 最后一行是「没有发现问题」。
   - 开头那行的支持级别和预期一致（要做无法官的板子必须是 `full`）。
   - 每局打印的「第一夜顺序」和规则文件「夜间顺序」一节逐步对得上（规则文件里的空步、假步骤也算一步）。后面带「有 N 步没采到」不算过：短的步骤没被轮询到，重跑。
   - 两局都打到「对局结束」。有法官那局必须是「狼人阵营胜利」（脚本会查）；无法官那局一般是好人胜，胜方和原因（「结束：」那一行）要和板子的胜负条件对得上，比如屠边的板子不能出现要屠城才赢的结果。

5. 没过：
   - 输出里有「✖」开头的行（比如「夜里画面不一致」「视图不一致」「非房主拿到了播报台词」「15 分钟内没跑完一局」「所有人都投好人，应该狼人赢」）：先查清是谁错了，再动手。日志第二行有房号，在本地库按房号把这一局的 `judge_action_events`（`action_type`、`payload_json`）按 `create_time, seq` 列出来，对着规则文件推一遍：
     - 引擎或小程序按规则算错了：回阶段二，写一条能复现的测试再修。
     - 规则就是这么算的，是机器人的打法碰巧让检查落空（比如守卫和狼队挑人的办法一样，每晚守中刀口，一整局没有夜里的死因，就报「对局记录没有死因」）：改 `scripts/judge-e2e.mjs` 里机器人的打法，在旁边写一句为什么。不要删检查。
     - 身份是随机发的，同一个板子这次过了、下次可能碰上这种情况，所以一次过了也不说明打法没毛病。
   - 第一夜顺序不对：先查板子在后台有没有配过夜间顺序，再查机制的优先级（`NightPlan`）。以规则文件为准。
   - 修完从头再跑一遍，不接着上次的跑。

6. 有新机制的板子，脚本只会按 engine.md「让模拟对局会用这个技能」里加的打法用新技能。跑完再对着推演表看这一局的对局记录：新技能至少真的发动过一次，结果和推演表一致。还要在浏览器里看一眼新面板（模拟对局只验逻辑，不看画面）：

   1. 起 H5：`.claude/launch.json` 里的 `miniprogram-h5`（或在 `miniprogram-vue/` 下 `npm run dev:h5`），手机尺寸打开 `#/pages/user/index` 点「微信登录」（本地后端认模拟登录）。
   2. 打开 `#/pages/judge/create?boardId=<板子 id>` 建无法官房（你坐 1 号），在 `miniprogram-vue/` 下 `node scripts/judge-bots.mjs <房号> <人数减一>` 派机器人坐满，准备、开局。
   3. 身份是随机发的。开局后马上把自己换成要看的角色（只改本地库）：`python .claude/skills/adding-a-board/scripts/play_as.py <房号> <角色名>`，刷新房间页。
   4. 走到新技能那一步，截图：本人的面板、确认框、发动之后全场看到的那一句。文字和规则文件对一遍。再对两条画面规矩（engine.md「面板上的字」）：有没有在解释规则和时长、有没有只写号码没有头像的句子。
   5. 看完停掉机器人和 H5。

   看画面和模拟对局不要同时进行：模拟对局的结果要干净，跑的时候本地后端和本地库上不做别的事（不跑别的房间、不跑改库的脚本、不跑后端测试）。

7. partial 的板子只有有法官那一局，没机制的角色系统不结算。这一局过了只说明流程不卡，不说明规则对。

把这一局的输出（支持级别、第一夜顺序、两局结果、最后一行）贴给开发者。

## 6. 上线

改线上之前问开发者，每次都问。问的时候写清要做什么：备份、跑哪几份 SQL、要不要发后端。

顺序：

1. **备份**：`python .claude/skills/adding-a-board/scripts/db.py backup <说明>`，它打印备份目录。要发后端时，再把服务器上正在用的 `deploy/runtime/backend/app.jar` 和打包好的 `deploy/runtime/admin/dist` 拷进这个目录，并给现在的两个镜像打标签：`wolfbook-backend:before-<时间>`、`wolfbook-admin:before-<时间>`（部署步骤见 CLAUDE.md「部署」）。
2. **有新机制**：先发后端和后台，再跑机制回填 SQL（见 engine.md「上线顺序」）。
   - 本地打包：后端 `./mvnw -q -DskipTests package`，后台 `npm run build`；拷进 `deploy/runtime/` 后只把 `backend/app.jar` 和 `admin/dist` 打成一个包上传，在服务器上确认包在了再删旧的 `admin/dist`、解包。
   - 服务器上 `docker compose -f docker-compose.caddy.yml --env-file deploy/.env.prod up -d --build wolfbook-backend wolfbook-admin`。
   - 发完确认：`docker logs wolfbook-backend --since 3m` 里有新的 `Started BackendApplication`、没有 ERROR；`https://wolfbook.godlei8.top/console/` 引用的 `assets/index-*.js` 和本地 `admin/dist` 里的同名（后台在 `/console/`，不在 `/admin/`）。
3. **跑 SQL**：先建板，再规则详情。线上已经有这个板子时不跑建板 SQL（不会更新它，见下面「常见错误」）。规则详情 SQL 会重写**所有已对齐的板子**，跑完把这些板子的 `/api/boards/<id>` 都查一遍：支持级别没变、`roleRules` 条数对。

   ```bash
   python .claude/skills/adding-a-board/scripts/db.py prod deploy/sql/<建板>.sql
   python .claude/skills/adding-a-board/scripts/db.py prod deploy/sql/<规则详情>.sql
   ```

4. **查库核对**：`check.sql` 带板子名对线上跑一遍，标准同本地。板子下架时公开接口查不到它（4004），这一步只能查库。
5. **请开发者在后台做**（要管理员登录，替不了）：
   - 传图：角色的立绘、头像、主题色，板子的背景图（要传哪些文件见 assets.md 第 4 节）；
   - **刷新页面后**保存一次板子。保存才会重建问问的资料，只切上下架不会；不刷新就保存，旧表单会把刚写进去的规则详情盖掉；
   - 上架。有新机制的板子，等新版小程序发布后再上架。
6. **上架后验证**：
   - `https://wolfbook.godlei8.top/api/boards/<id>`：`judgeSupportLevel` 是 `full`，规则详情在。
   - 图：照 assets.md 第 5 节核对（`check.sql` 第 6、7 条都是「有」，抽一张图能打开）。
   - 共用服务器的另一个项目没受影响：`https://safe.godlei8.top` 返回 200。
   - 请开发者用手机建一间无法官房，能进大厅就解散。有新机制的板子，请他约人真打一局。

## 7. 收尾

- `CLAUDE.md` 和 `AGENTS.md` 两份都改：已对齐的板子编号；给联调脚本加了新打法的话，模式名和局数也改。
- 图和提示词的文档见 assets.md 第 6 节。
- 提交时只暂存这次的文件，工作区里别的改动不带上。提交和推送等开发者说。

## 常见错误

| 错误 | 后果 |
|---|---|
| 只查了本地库的角色 | 线上角色名或机制不同，板子变 partial 或细则找不到角色 |
| 规则详情 SQL 跑在建板 SQL 前面 | 一行都没更新，也不报错 |
| 把角色行为写进板子文件 | 同一角色在两个板子里规则不一样 |
| partial 的板子加进 `SQL_BOARDS` | 系统不结算的规则被写给玩家看 |
| 没看 `git status` 就说「小程序不用发版」 | 通用规则其实变了，线上弹窗还是旧的 |
| 以为上架就会重建问问资料 | 问问答的还是旧内容 |
| 后台没刷新就保存 | 规则详情被旧表单盖掉 |
| 板子没在本地上架就跑模拟对局 | 脚本找不到板子 |
| 模拟对局只看最后一行 | 夜间顺序和规则文件不一样也会「没有发现问题」 |
| 线上已有同名板子，以为建板 SQL 会更新它 | 阵容、胜负还是旧的 |
