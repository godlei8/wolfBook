-- 新增板子前后的只读核对。板子名由 db.py 的第三个参数填进 __BOARD__，不要改这个文件：
--   python .claude/skills/adding-a-board/scripts/db.py local .claude/skills/adding-a-board/scripts/check.sql <板子名>
-- 不带板子名时后面几条查不到东西，只看前两条。

-- 1. 角色在库里叫什么、哪个阵营、有没有机制（阵容里每个角色都要有机制、没有第三方，板子才是 full）
SELECT id, name, camp, mechanic FROM roles ORDER BY camp, id;

-- 2. 现有板子：名字、状态（1 上架 0 下架）、阵容、有没有规则详情
SELECT id, name, status, brief_config, IF(rule_detail IS NULL, '无', '有') AS rule_detail FROM boards ORDER BY id;

-- 3. 这个板子：人数之和要等于 player_count；胜负；有没有在后台配过夜间顺序和法官规则（配过的话引擎按配的走）
SELECT b.id, b.name, b.status, b.player_count, SUM(br.count) AS lineup, b.win_condition, b.difficulty, b.rule_type,
       IFNULL(JSON_LENGTH(b.rule_detail, '$.nightOrder'), 0) AS night_order_steps,
       IF(JSON_EXTRACT(b.rule_detail, '$.judgeRules') IS NULL, '默认', '配过') AS judge_rules,
       GROUP_CONCAT(CONCAT(r.name, 'x', br.count, IF(r.mechanic IS NULL OR r.mechanic = '', '(无机制)', '')) SEPARATOR ' ') AS roles
FROM boards b JOIN board_roles br ON br.board_id = b.id JOIN roles r ON r.id = br.role_id
WHERE b.name = '__BOARD__' GROUP BY b.id;

-- 4. 规则详情：细则组数要等于阵容里的角色种数
SELECT name, JSON_LENGTH(rule_detail, '$.roleRules') AS role_rules,
       LEFT(JSON_UNQUOTE(JSON_EXTRACT(rule_detail, '$.overview')), 40) AS overview
FROM boards WHERE name = '__BOARD__';

-- 5. 细则里找不到角色的条数：必须一行都没有（有就是角色名和库里对不上，去改 judge-rules-sql.py 的 DB_ROLE）
SELECT b.name, COUNT(*) AS missing_role
FROM boards b, JSON_TABLE(b.rule_detail, '$.roleRules[*]' COLUMNS (rid INT PATH '$.roleId')) j
WHERE b.name = '__BOARD__' AND j.rid IS NULL GROUP BY b.name;

-- 6. 阵容里每个角色的图：头像、立绘（「缺」是空的，「占位」是种子数据的随机图，都算没有）和主题色
SELECT r.name,
       IF(r.portrait IS NULL OR r.portrait = '', '缺', IF(r.portrait LIKE '%picsum%', '占位', '有')) AS portrait,
       IF(r.full_illustration IS NULL OR r.full_illustration = '', '缺', IF(r.full_illustration LIKE '%picsum%', '占位', '有')) AS illustration,
       IFNULL(NULLIF(r.theme_color, ''), '缺') AS theme_color
FROM boards b JOIN board_roles br ON br.board_id = b.id JOIN roles r ON r.id = br.role_id
WHERE b.name = '__BOARD__' ORDER BY r.camp, r.id;

-- 7. 板子的图：背景图必须有；封面可选（只在没有背景图时用）
SELECT name,
       IF(background_image IS NULL OR background_image = '', '缺', IF(background_image LIKE '%picsum%', '占位', '有')) AS background_image,
       IF(cover_image IS NULL OR cover_image = '', '缺', IF(cover_image LIKE '%picsum%', '占位', '有')) AS cover_image
FROM boards WHERE name = '__BOARD__';
