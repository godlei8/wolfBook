# 资源同步：角色立绘、头像、主题色、板子背景图

板子上架时，玩家在列表、详情页、建房页、法官房里看到的都是这些图。

这一阶段分两段：**本地备图**（第 1 到 3 节，关 4）在上线之前做完；**上传和线上核对**（第 4、5 节）在阶段六里、线上建好板子之后做。

图由开发者自己在天禧AI 里出。你负责写提示词、收图、去水印、裁切、核对，**不操作他的电脑，不调用付费出图接口**。

出图要等人，所以**关 1 一过就把提示词交给开发者**，他出图的同时你做引擎和板子进库；收图、裁切、上传在上架之前做完。

## 这个板子要哪些图

| 图 | 本地文件 | 库里的字段 | 用在哪 |
|---|---|---|---|
| 角色立绘 | `design/art/roles/<键>.png`（3∶4 原图）→ `design/art/cards/<键>.webp`（900×1200） | `roles.full_illustration` | 图鉴、角色详情、夜里铺满牌桌的立绘、没背景图时列表卡片上的三张阵容立绘 |
| 角色头像 | `design/art/avatars/<键>.webp`（512×512）。平民是一男一女同图，头像有 `villager_male`、`villager_female` 两张，用哪张问开发者 | `roles.portrait` | 阵容、座位、对局记录里的圆头像 |
| 角色主题色 | 取立绘的底色 | `roles.theme_color`（`#RRGGBB`） | 角色详情和板子规则里的配色 |
| 板子背景图 | `design/art/boards/<文件名>.png`（16∶9 原图）→ `design/art/boards/web/<文件名>.webp`（1600×900） | `boards.background_image` | 详情页顶部、列表卡片、首页推荐、分享图、法官房兜底背景 |
| 板子封面 | 可选，不用专门出 | `boards.cover_image` | 只在没有背景图时当分享图 |

## 缺图时

- **角色缺头像或立绘**：不上架。座位、阵容和夜里铺满牌桌的画面都靠它。
- **只缺板子背景图**：默认不上架。没有背景图时列表卡片摆三张阵容立绘、详情页顶部是月亮加阵容卡，能用但不完整。开发者明说先上，就空着上；不借别的板子的图（会撞图，`check.sql` 也查不出是借的）。欠的图在 `docs/README.md` 板子表里写「尚无定稿」，并在收尾的汇报里列出来。

`<键>` 是 `design/prompts/build_prompts.py` 里这个角色的 `file`（比如 `wolf_beauty`），`<文件名>` 是板子那一条的 `file`（拼音，比如 `shouwei_9`）。

## 1. 盘点缺什么

```bash
python .claude/skills/adding-a-board/scripts/db.py local .claude/skills/adding-a-board/scripts/check.sql <板子名>
python .claude/skills/adding-a-board/scripts/db.py prod  .claude/skills/adding-a-board/scripts/check.sql <板子名>
ls design/art/roles design/art/cards design/art/avatars design/art/boards design/art/boards/web
```

`check.sql` 最后两条列出阵容里每个角色的头像、立绘、主题色，和板子的背景图、封面：「缺」是空的，「占位」是种子数据里的随机图（`picsum`），都算没有。这两条按板子名关联：线上还没建这个板子时查不到东西，这时角色的图看第 1 条查出的角色名，对着线上 `roles` 表另写一条查询。

把结果列给开发者：哪些角色要新出图、板子背景图要不要出、已有的图要不要重画。

## 2. 写提示词

改 `design/prompts/build_prompts.py`，不直接改 `docs/design/art-prompts.md`（它是生成的）：

- 新角色：`ROLES` 加一条，照已有条目的字段写（`file`、`name`、`color`、`camp`、`persona`、`look`、`pose`、`expr`、`feel`、`bg`、`rim`）。
- 新板子：`BOARDS` 加一条（`file`、`name`、`roles`、`framing`、`scene`、`tone`）。`roles` 是画面里出现的角色的键，出图时按这个顺序给参考图。

写法上开发者定过的规矩：

- 开头先说阵营，让图一眼看得出是好人还是狼人；不靠「禁止某某特征」来控制。
- 人物的身份、真名、称号、身世取自 `docs/design/world-lore.md`，不用任何商业作品的人名和故事。新角色还没写进世界观的，先把世界观补上（真名、称号、身世、关系、编年史出场）。
- 人物正面、睁眼。平民是一男一女各提一盏灯。
- 每个条目是一段完整的话，单独拿出来就能用。

生成并把这几段交给开发者：

```bash
python -I design/prompts/build_prompts.py
```

告诉他存到哪：立绘存 `design/art/roles/<键>.png`，板子图存 `design/art/boards/<文件名>.png`。

## 3. 收图和处理

1. **去水印**：天禧AI 的图右下角有「AI生成」水印。1776×2368 的图用：

   ```bash
   python -I design/prompts/remove_watermark.py apply design/prompts/watermark_model.npz <原图> <输出.png>
   ```

   别的尺寸（包括 1672×941 的板子图）水印位置不同，这个脚本不适用：图上有水印就告诉开发者，由他处理或重出。
2. **裁头像和卡面**：在 `design/prompts/crop_roles.py` 的 `AVATARS` 字典给新角色加一项，坐标按原图像素：

   ```python
   '<键>': [('<头像文件名，一般同键>', 脸中心 x, 脸中心 y, 正方形边长)],
   ```

   然后：

   ```bash
   python -I design/prompts/crop_roles.py
   ```

   它会重出所有角色的 `cards/` 和 `avatars/`。
3. **看图核对**：用 Read 打开新出的头像和卡面看一眼。脸要在头像正中、没被裁掉；不对就改坐标重跑。换了立绘的旧角色也要重新标坐标。
4. **板子背景图**：把 16∶9 原图转成 1600×900 的 WebP 放进 `design/art/boards/web/`：

   ```bash
   python -I -c "from PIL import Image; Image.open('design/art/boards/<文件名>.png').convert('RGB').resize((1600, 900), Image.LANCZOS).save('design/art/boards/web/<文件名>.webp', quality=90)"
   ```

   宽高比和 16∶9 差在 1% 以内（比如 1672×941）直接缩放；差得多就先告诉开发者，不要硬拉伸。
5. **主题色**：取立绘背景那块纯色，写成 `#RRGGBB`，给开发者确认。

## 4. 传到线上（阶段六里做）

线上建好板子之后做。上传要管理员登录，由开发者在后台做，你把要传的文件列清楚：

| 在后台哪里 | 传什么 |
|---|---|
| 角色 → 编辑 → 立绘 | `design/art/cards/<键>.webp` |
| 角色 → 编辑 → 头像 | `design/art/avatars/<键>.webp`（上传立绘后后台会自动裁一张，裁得不好再手动传这张） |
| 角色 → 编辑 → 主题色 | 确认过的 `#RRGGBB` |
| 板子 → 编辑 → 背景图 | `design/art/boards/web/<文件名>.webp` |

保存板子时**先刷新页面**，否则旧表单会把刚写进库的规则详情盖掉。这次保存同时会重建问问的资料。

本地库想看到同样的图：线上图在公开的 COS 上，把线上那几行的图片地址写成一份按名字更新的 SQL 在本地跑就行（照 `deploy/sql/2026-11-05-role-art-2.sql`）。

## 5. 线上核对（阶段六里做）

1. `check.sql` 对线上再跑一遍：阵容里每个角色的头像、立绘都是「有」，主题色不为空；板子背景图是「有」。
   库里「有」只说明填了地址。板子上架后再跑 `python .claude/skills/adding-a-board/scripts/check_images.py <板子名>`，它按接口下发的地址逐张打开，最后一行是「N 张图都正常」才算过（下架的板子接口不给，只能先查库）。
2. 抽一张图确认地址打得开（返回 200）。
3. 上架后看 `https://wolfbook.godlei8.top/api/boards/<id>`：`backgroundImage` 有值，`roles` 里每个角色都有 `portrait`。请开发者在手机上看一眼列表卡片和详情页。

## 6. 文档跟着改

- `docs/README.md`：角色表、板子表里图片那几列（存在这个文件的话）。
- `docs/design/art-prompts.md` 由脚本重新生成，和 `build_prompts.py` 一起提交。
- `design/art/` 下的图片文件要不要进 git，问开发者（现在没进）。
