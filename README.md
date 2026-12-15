<div align="center">

<img src="docs/design/readme/banner.webp" alt="Wolfbook · 夜镇" width="100%">

<h3>银钟响过，不出家门。</h3>

<p>
一个面向线下面杀玩家的狼人杀平台，基于原创世界观「夜镇」：<br>
<b>电子法官</b>替你主持整局，<b>板子图鉴</b>讲清每个阵容，<b>对局笔记</b>帮你记下每一票，<b>规则速查</b>随问随答。
</p>

<p>
<img alt="Java 21" src="https://img.shields.io/badge/Java-21-E76F00?style=flat-square&logo=openjdk&logoColor=white">
<img alt="Spring Boot 3.5" src="https://img.shields.io/badge/Spring_Boot-3.5-6DB33F?style=flat-square&logo=springboot&logoColor=white">
<img alt="Spring AI" src="https://img.shields.io/badge/Spring_AI-1.1-6DB33F?style=flat-square&logo=spring&logoColor=white">
<img alt="MyBatis-Plus" src="https://img.shields.io/badge/MyBatis--Plus-3.5-1E90FF?style=flat-square">
<img alt="MySQL" src="https://img.shields.io/badge/MySQL-8.4-4479A1?style=flat-square&logo=mysql&logoColor=white">
<img alt="pgvector" src="https://img.shields.io/badge/PostgreSQL-pgvector-336791?style=flat-square&logo=postgresql&logoColor=white">
<br>
<img alt="Vue 3" src="https://img.shields.io/badge/Vue-3.5-42B883?style=flat-square&logo=vuedotjs&logoColor=white">
<img alt="Vite" src="https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white">
<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square&logo=typescript&logoColor=white">
<img alt="uni-app" src="https://img.shields.io/badge/uni--app-Vue_3-2B9939?style=flat-square">
<img alt="WeChat Mini Program" src="https://img.shields.io/badge/微信小程序-07C160?style=flat-square&logo=wechat&logoColor=white">
<img alt="DeepSeek" src="https://img.shields.io/badge/LLM-DeepSeek-4D6BFE?style=flat-square">
<img alt="Docker" src="https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white">
</p>

<p>
<a href="#-一眼看懂">一眼看懂</a> ·
<a href="#-电子法官">电子法官</a> ·
<a href="#-夜镇图鉴">夜镇图鉴</a> ·
<a href="#-规则速查ai-助手">规则速查</a> ·
<a href="#-架构">架构</a> ·
<a href="#-快速开始">快速开始</a> ·
<a href="#-文档地图">文档地图</a>
</p>

</div>

---

## ✦ 一眼看懂

<table>
<tr>
<td width="25%" valign="top">

### 🌙 电子法官
建房、发身份、夜里叫人、白天计时、警长竞选、放逐投票、结算胜负，**全程自动推进**。有法官、无法官两种模式，每部手机只看到自己该看的东西。

</td>
<td width="25%" valign="top">

### 🃏 板子图鉴
**12 个板子 · 19 个角色**，每个都有原创立绘、夜间顺序、角色细则和玩法概述。规则只有一个来源，小程序、后台、法官引擎、AI 都从它来。

</td>
<td width="25%" valign="top">

### 📝 对局笔记
面杀时用座位盘记站边、踩人、金水、查杀和票型；在电子法官房间里，**公开信息自动记进笔记**，私密信息一条都不会进去。

</td>
<td width="25%" valign="top">

### 💬 规则速查
「这个板子女巫能自救吗？」直接问。推荐板子、讲角色、答规则，回答只依据站内资料，**不替玩家做局中决策**。

</td>
</tr>
</table>

<p align="center">
<img src="docs/design/readme/showcase-judge.webp" alt="电子法官对局画面：夜晚狼人、夜晚女巫、票型公布、结算" width="100%">
</p>

## 🌙 电子法官

线下面杀，主持人不用再拿着小本子念台词。房主建房、分享房号，大家用手机入座，开局后系统接管一切。

<table>
<tr><td>

**零场外**　夜里所有手机除操作面板外画面一致，没轮到你的人看到同样大小的「天黑请闭眼」；单人步骤交了也等到点再切，真步骤和假步骤一样长，没人能从节奏里猜出身份。集成测试会在多个板子里一步步走到第二天，**扫描每个玩家的快照**，确认看不到别人的身份、行动和私密信息。

</td></tr>
<tr><td>

**惰性推进，没有定时器**　快照轮询和每次提交时先把到期的步骤推过去。状态切换走带条件的更新（当前状态、阶段、夜间步骤都要对得上），并发重复操作会拿到 4002 并回滚，MySQL 的 `REPEATABLE READ` 下也有专门的回归测试。

</td></tr>
<tr><td>

**结算引擎是纯函数**　`Mechanic` 描述技能机制而不看角色名：狼王开枪、白狼王自爆带人、机械狼学技能、狼美人魅惑殉情、骑士白天决斗、守卫只挡刀不挡毒……夜间计划、夜晚结算、投票、胜负判定、遗言排序各自独立、各有单测。

</td></tr>
<tr><td>

**完整的一局**　夜晚 → 警长竞选（上警、退水、警上自爆、双爆吞警徽）→ 公布死讯 → 警长定发言方向 → 发言 → 放逐投票（警长 1.5 票、PK）→ 出局技能与遗言 → 下一夜，直到屠边或屠城。房主手机还会**语音播报**台词，夜里放背景音乐。

</td></tr>
</table>

<details>
<summary><b>引擎目前认识的技能机制</b></summary>

<br>

| 机制 | 角色 | 要点 |
|---|---|---|
| `wolf` | 狼人 | 狼队一起刀，按多数定刀口，平票随机；可以自爆 |
| `wolf_king` | 狼王 | 出局时开枪带走一人（被毒、自爆不能开） |
| `white_wolf_king` | 白狼王 | 自爆后 20 秒内带走一人 |
| `wolf_beauty` | 狼美人 | 狼刀之后单独魅惑，她死时被魅惑者殉情 |
| `mech_wolf` | 机械狼人 | 不在狼队里，整局学一次技能，狼队全灭后接刀 |
| `seer` / `psychic` | 预言家 / 通灵师 | 验阵营 / 验具体身份 |
| `witch` | 女巫 | 一晚一瓶药，全程不能自救 |
| `guard` | 守卫 | 不能连守，挡狼刀不挡毒 |
| `hunter` | 猎人 | 出局开枪，被毒不能开 |
| `idiot` | 白痴 | 被放逐出局时翻牌公开身份 |
| `knight` | 骑士 | 白天决斗一次：对方是狼则狼死，否则骑士死 |
| `villager` | 平民 | — |

</details>

## 🃏 夜镇图鉴

所有角色、名字和故事都是原创的。这座小镇叫**灰铃镇**：月亮是活的、一直在睡，它的梦落进黑松林，长成了狼；钟楼里的银钟每晚响一声，哄月亮沉沉睡去。每个角色都有真名、称号、身世和人物关系，收录在[夜镇编年史](docs/design/world-lore.md)里。

<p align="center">
<img src="docs/design/readme/showcase-content.webp" alt="小程序画面：板子详情、角色图鉴、角色详情、夜镇编年史" width="100%">
</p>

### 角色

<table>
<tr><th colspan="7" align="left">🐺 狼人阵营</th></tr>
<tr>
<td align="center"><a href="docs/judge/house-rules/roles/狼人.md"><img src="docs/design/readme/cards/wolf.webp" width="104"><br><b>狼人</b></a><br><sub>卢西安·格雷</sub></td>
<td align="center"><a href="docs/judge/house-rules/roles/狼王.md"><img src="docs/design/readme/cards/black_wolf_king.webp" width="104"><br><b>黑狼王</b></a><br><sub>莫德雷德·黑鬃</sub></td>
<td align="center"><a href="docs/judge/house-rules/roles/白狼王.md"><img src="docs/design/readme/cards/white_wolf_king.webp" width="104"><br><b>白狼王</b></a><br><sub>弗罗斯特</sub></td>
<td align="center"><a href="docs/judge/house-rules/roles/狼美人.md"><img src="docs/design/readme/cards/wolf_beauty.webp" width="104"><br><b>狼美人</b></a><br><sub>塞拉菲娜·罗丝</sub></td>
<td align="center"><a href="docs/judge/house-rules/roles/机械狼人.md"><img src="docs/design/readme/cards/mech_wolf.webp" width="104"><br><b>机械狼</b></a><br><sub>伊莱亚斯·科格</sub></td>
<td align="center"><a href="docs/judge/house-rules/roles/梦魇.md"><img src="docs/design/readme/cards/nightmare.webp" width="104"><br><b>梦魇之影</b></a><br><sub>无名</sub></td>
<td align="center"><a href="docs/judge/house-rules/roles/石像鬼.md"><img src="docs/design/readme/cards/gargoyle.webp" width="104"><br><b>石像鬼</b></a><br><sub>格里姆</sub></td>
</tr>
<tr><th colspan="7" align="left">✨ 神职</th></tr>
<tr>
<td align="center"><a href="docs/judge/house-rules/roles/预言家.md"><img src="docs/design/readme/cards/seer.webp" width="104"><br><b>预言家</b></a><br><sub>奥菲莉亚·霍恩</sub></td>
<td align="center"><a href="docs/judge/house-rules/roles/女巫.md"><img src="docs/design/readme/cards/witch.webp" width="104"><br><b>女巫</b></a><br><sub>薇洛·艾许</sub></td>
<td align="center"><a href="docs/judge/house-rules/roles/猎人.md"><img src="docs/design/readme/cards/hunter.webp" width="104"><br><b>猎人</b></a><br><sub>加雷斯·布兰</sub></td>
<td align="center"><a href="docs/judge/house-rules/roles/守卫.md"><img src="docs/design/readme/cards/guard.webp" width="104"><br><b>守卫</b></a><br><sub>罗兰·维斯特</sub></td>
<td align="center"><a href="docs/judge/house-rules/roles/白痴.md"><img src="docs/design/readme/cards/idiot.webp" width="104"><br><b>白痴</b></a><br><sub>汤姆·芬奇</sub></td>
<td align="center"><a href="docs/judge/house-rules/roles/骑士.md"><img src="docs/design/readme/cards/knight.webp" width="104"><br><b>骑士</b></a><br><sub>塞德里克·诺斯</sub></td>
<td align="center"><a href="docs/judge/house-rules/roles/通灵师.md"><img src="docs/design/readme/cards/psychic.webp" width="104"><br><b>通灵师</b></a><br><sub>艾琳</sub></td>
</tr>
<tr>
<td align="center"><a href="docs/judge/house-rules/roles/守墓人.md"><img src="docs/design/readme/cards/gravekeeper.webp" width="104"><br><b>守墓人</b></a><br><sub>埃德加·霍洛</sub></td>
<td align="center"><a href="docs/judge/house-rules/roles/魔术师.md"><img src="docs/design/readme/cards/magician.webp" width="104"><br><b>魔术师</b></a><br><sub>马库斯·瓦伦丁</sub></td>
<td align="center"><a href="docs/judge/house-rules/roles/摄梦人.md"><img src="docs/design/readme/cards/dream_catcher.webp" width="104"><br><b>摄梦人</b></a><br><sub>艾薇·莫斯</sub></td>
<td align="center"><a href="docs/judge/house-rules/roles/平民.md"><img src="docs/design/readme/cards/villager.webp" width="104"><br><b>🌾 平民</b></a><br><sub>本·贝克 &amp; 梅·索恩</sub></td>
<td colspan="3" valign="middle"><sub>平民阵营共用一张立绘。另有<a href="docs/judge/house-rules/roles/混血儿.md">混血儿</a>（规则已定，立绘未定稿）。<br>点角色名看技能、结算和待定问题。</sub></td>
</tr>
</table>

### 板子

<sub>🟢 已接入电子法官全自动流程，可以开<b>无法官</b>房间；其余板子可以开有法官房间。</sub>

<table>
<tr>
<td width="50%"><a href="docs/judge/house-rules/01-预女猎白.md"><img src="docs/design/readme/boards/yunvliebai.webp" width="100%"></a><br><b>预女猎白</b> 🟢 <sub>12 人</sub><br><sub>四狼四神四民的标准局，没有特殊狼。</sub></td>
<td width="50%"><a href="docs/judge/house-rules/10-守卫九人局.md"><img src="docs/design/readme/boards/shouwei_9.webp" width="100%"></a><br><b>守卫九人局</b> 🟢 <sub>9 人</sub><br><sub>三狼三神三民的短局，发言轮次短，更看票型。</sub></td>
</tr>
<tr>
<td><a href="docs/judge/house-rules/03-狼王守卫.md"><img src="docs/design/readme/boards/langwang_shouwei.webp" width="100%"></a><br><b>狼王守卫</b> 🟢 <sub>12 人</sub><br><sub>狼王出局能开枪；守卫挡得住刀，挡不住毒。</sub></td>
<td><a href="docs/judge/house-rules/08-狼美人骑士.md"><img src="docs/design/readme/boards/langmeiren_qishi.webp" width="100%"></a><br><b>狼美人骑士</b> 🟢 <sub>12 人</sub><br><sub>狼美人每晚魅惑一人，她死时那人殉情；骑士白天决斗。</sub></td>
</tr>
<tr>
<td><a href="docs/judge/house-rules/11-白狼王骑士.md"><img src="docs/design/readme/boards/bailangwang_qishi.webp" width="100%"></a><br><b>白狼王骑士</b> 🟢 <sub>12 人</sub><br><sub>白狼王自爆时带走一人，骑士白天决斗。</sub></td>
<td><a href="docs/judge/house-rules/06-通灵师机械狼人.md"><img src="docs/design/readme/boards/jixielang_tonglingshi.webp" width="100%"></a><br><b>机械狼通灵师</b> 🟢 <sub>12 人</sub><br><sub>通灵师验具体身份；机械狼整局学一次技能。</sub></td>
</tr>
<tr>
<td><a href="docs/judge/house-rules/07-狼王魔术师.md"><img src="docs/design/readme/boards/langwang_moshushi.webp" width="100%"></a><br><b>狼王魔术师</b> <sub>12 人</sub><br><sub>魔术师每晚交换两个号码，落在两人身上的刀、毒、救、验互换。</sub></td>
<td><a href="docs/judge/house-rules/09-狼王摄梦人.md"><img src="docs/design/readme/boards/langwang_shemeng.webp" width="100%"></a><br><b>狼王摄梦</b> <sub>12 人</sub><br><sub>摄梦人让一人梦游，梦游者不被刀，药也对他无效。</sub></td>
</tr>
<tr>
<td><a href="docs/judge/house-rules/12-梦魇摄梦.md"><img src="docs/design/readme/boards/mengyan_shemeng.webp" width="100%"></a><br><b>梦魇摄梦</b> <sub>12 人</sub><br><sub>梦魇最先睁眼恐惧一人，让他当晚技能失效。</sub></td>
<td><a href="docs/judge/house-rules/04-石像鬼守墓人.md"><img src="docs/design/readme/boards/shixianggui_shoumuren.webp" width="100%"></a><br><b>石像鬼守墓人</b> <sub>12 人</sub><br><sub>石像鬼独狼验身份，守墓人得知昨天放逐的是好是狼。</sub></td>
</tr>
</table>

<sub>另有 <a href="docs/judge/house-rules/02-预女猎白混.md">预女猎白混</a>、<a href="docs/judge/house-rules/05-梦魇守卫.md">梦魇守卫</a> 两个板子的规则已定，背景图未定稿。立绘和背景图的出图提示词见 <a href="docs/design/art-prompts.md">art-prompts.md</a>。</sub>

## 💬 规则速查（AI 助手）

```mermaid
flowchart LR
    Q([玩家提问]) --> R{分流<br/>纯规则路由}
    R -- 命中拦截词 --> X[婉拒]
    R -- 在挑板子 --> B[板子打分推荐<br/>人数 · 难度 · 角色]
    R -- 问具体规则 --> K[结构化资料全文<br/>+ 知识库检索]
    K -.站内没有.-> W[联网搜索兜底]
    B --> L[[对话模型]]
    K --> L
    W --> L
    L -- SSE 流式 --> A([started → stage → delta → done])
```

- **先分流再回答**：推荐、按资料回答、婉拒由一个有单测的纯规则路由决定，模型只负责组织语言。
- **页面上下文**：在板子详情、角色详情、法官房里打开，助手知道「这个板子」「她」指的是谁。
- **资料跟着数据走**：板子、角色、世界观一改，结构化资料就重建，不必等发布。
- **模型可切换**：后台登记多个 OpenAI 兼容模型，编排页用草稿试答，点「发布」才对玩家生效，每次发布都留版本快照，可以回滚。
- **检索可降级**：pgvector 语义检索；没开时退回中文二元切词的关键词检索。

## 🏛 架构

```mermaid
flowchart TB
    subgraph Client["客户端"]
        MP["📱 微信小程序<br/>uni-app · Vue 3"]
        AD["🖥 管理后台<br/>Vue 3 · Vite · TS"]
    end

    subgraph API["backend · Spring Boot 3.5 / Java 21"]
        direction TB
        C1["/api/** 小程序接口"]
        C2["/admin/** 后台接口"]
        J["电子法官<br/>JudgeService + 纯函数引擎"]
        AI["AI 助手<br/>Router · Recommender · Pipeline"]
        S["板子 · 角色 · 世界观 · 笔记 · 玩家统计"]
        C1 --> J & AI & S
        C2 --> AI & S
    end

    MP -- "HTTPS · SSE" --> C1
    AD --> C2
    J & S --> DB[("MySQL")]
    AI --> PG[("PostgreSQL<br/>pgvector")]
    AI --> LLM["OpenAI 兼容对话模型<br/>DeepSeek 等"]
    S --> COS[("对象存储<br/>立绘 · 背景图")]
```

<details>
<summary><b>几条贯穿全项目的约定</b></summary>

<br>

- **规则唯一来源**：电子法官规则只写在 [`docs/judge/house-rules/`](docs/judge/house-rules/README.md)，由脚本生成小程序的通用规则弹窗和板子规则详情的迁移 SQL。
- **机制跟角色走**：引擎按角色的 `mechanic` 结算，不看角色名；没有机制的角色只播报，带它的板子只能开有法官房间。
- **视角裁剪只有一处**：`JudgeSnapshotAssembler` 是唯一拼快照的地方，事件按 `public` / `system` / `judge_only` / `actor_only` 过滤。
- **统一响应**：所有接口返回 `{ code, msg, data }`，业务错误抛 `ApiException`，未知异常不把内部信息透给前端。
- **签名 token**：`base64url(kind:subject:expiresAt).HmacSHA256`，鉴权在每个 service 调用里逐个执行。
- **开局固化板子**：开局时把板子和阵容存进房间，之后后台改板子不影响进行中的对局。

完整说明见 [`CLAUDE.md`](CLAUDE.md) 和 [`PRINCIPLES.md`](PRINCIPLES.md)。

</details>

<details>
<summary><b>目录结构</b></summary>

<br>

```text
wolfbook/
├── backend/            Spring Boot 后端：REST API、电子法官、AI 助手
│   └── src/main/java/com/wolfbook/backend/
│       ├── controller/     api/（小程序）· admin/（后台）
│       ├── service/judge/  纯函数结算引擎（NightPlan · NightResolver · VoteResolver · WinJudge …）
│       ├── service/assistant/  分流 · 推荐 · 检索 · 提示词 · 流式回答
│       └── service/stats/  玩家统计
├── admin/              管理后台：板子编辑与实时预览、角色设定、世界观、AI 编排、玩家统计
├── miniprogram-vue/    微信小程序：板子、笔记、开局、图鉴、我的
├── docs/
│   ├── judge/house-rules/  电子法官规则（通用流程 · 角色 · 板子）
│   └── design/             夜镇编年史、出图提示词、设计文档
├── design/             画稿与出图脚本
├── deploy/             compose 用的环境模板、SQL 迁移、Caddy 片段
└── scripts/            联调对局、规则进库、发版截图、AI 评测
```

</details>

## 🚀 快速开始

> 开发环境面向 **Windows + PowerShell**。需要 JDK 21、Node 23+、本地 MySQL；pgvector 可选。

**1. 配置密钥**　在 `backend/src/main/resources/` 下新建 `application-local.yml`（已在 `.gitignore` 里），写入本地 MySQL 密码和模型 Key。`application.yml` 里这些项的默认值都是空的。

**2. 启动后端**（端口 8088，Mock 登录，任意 code 都能登录）

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-backend-dev.ps1
```

**3. 启动管理后台**

```powershell
cd admin; npm install; npm run dev
```

**4. 构建小程序**，再用微信开发者工具打开 `miniprogram-vue/dist/dev/mp-weixin`

```powershell
cd miniprogram-vue; npm install; npm run dev:mp-weixin
```

<details>
<summary><b>在浏览器里打一局电子法官</b></summary>

<br>

```powershell
cd miniprogram-vue; npm run dev:h5
```

在「我的」里点微信登录（H5 开发模式会用模拟 code），建房后让机器人坐满其余座位：

```powershell
node scripts/judge-bots.mjs <房号> [人数]
```

或者让脚本对本地后端整局模拟，检查零场外和请求格式：

```powershell
node scripts/judge-e2e.mjs http://127.0.0.1:8088 both
```

</details>

<details>
<summary><b>AI 助手配置</b></summary>

<br>

对话模型在后台「AI 助手 → 模型管理」里登记（任何 OpenAI 兼容接口），没登记时退回 `application-local.yml` 里的 DeepSeek 配置：

```yaml
wolfbook:
  assistant:
    deep-seek:
      base-url: https://api.deepseek.com
      model: deepseek-v4-flash
      default-api-key: ${DEEPSEEK_API_KEY}
    pg-vector:
      enabled: false   # 打开后需要 PostgreSQL + pgvector
```

Key 只存在服务端，接口一律返回打码值。

</details>

## 🧪 测试

| 范围 | 命令 | 覆盖 |
|---|---|---|
| 后端 | `.\scripts\test-backend.ps1` | H2 上跑完整法官流程、零场外扫描、REPEATABLE READ 回归、安全、社区；引擎每个纯函数都有单测 |
| 小程序 | `node --test "tests/*.test.mjs"` | 法官房每个视图的判断、夜间面板、票型、笔记同步、播报台词、弹窗、动效 |
| 管理后台 | `node --test "tests/*.test.mjs"` | 和后端同口径的夜间顺序、AI 编排草稿、玩家统计 |
| 联调 | `node scripts/judge-e2e.mjs <后端> board:<板子名>` | 用 Mock 账号真打一局，新板子上线前必跑 |

## 🗺 文档地图

| 想了解 | 看这里 |
|---|---|
| 开发理念 | [PRINCIPLES.md](PRINCIPLES.md) |
| 架构与约定全集 | [CLAUDE.md](CLAUDE.md) |
| 角色、板子和素材的对应关系 | [夜镇内容索引](docs/README.md) |
| 电子法官规则 | [通用流程](docs/judge/house-rules/00-通用流程.md) · [角色](docs/judge/house-rules/roles/README.md) · [板子](docs/judge/house-rules/README.md) |
| 世界观 | [夜镇编年史](docs/design/world-lore.md) |
| 立绘与背景图提示词 | [art-prompts.md](docs/design/art-prompts.md) · [画稿预览](design/art/夜镇画稿.html) |
| 加一个新板子 | `.claude/skills/adding-a-board/`（规则对话 → 引擎机制 → 进库 → 模拟对局 → 上线） |

## 🙏 致谢

- 夜晚背景音乐：Kevin MacLeod《Myst on the Moor》（[incompetech.com](https://incompetech.com)），CC BY 4.0。
- 夜镇的人物、地名和故事均为原创，不使用任何商业作品的人名和故事。

<div align="center">
<br>
<sub>钟还在响，约就还在。</sub>
</div>
