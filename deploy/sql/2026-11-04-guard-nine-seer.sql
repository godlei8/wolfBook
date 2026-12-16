-- 守卫九人局：把阵容里的魔术师换回预言家（标准九人局是 预言家 / 女巫 / 守卫 + 3 平民 + 3 狼人）。
-- 原来的阵容没有查验位，而且魔术师没有引擎机制，板子一直是 partial 开不了无法官模式。
-- 按名字找 id，本地库和生产库都能跑；可以重复执行。板子规则见 docs/judge/house-rules/
SET @board := (SELECT id FROM boards WHERE name = '守卫九人局');
SET @seer := (SELECT id FROM roles WHERE name = '预言家');
SET @magician := (SELECT id FROM roles WHERE name = '魔术师');

-- 板子里已经有预言家时就只删掉魔术师，避免主键 (board_id, role_id) 冲突
DELETE FROM board_roles
WHERE board_id = @board AND role_id = @magician
  AND EXISTS (SELECT 1 FROM (SELECT 1 FROM board_roles WHERE board_id = @board AND role_id = @seer) AS has_seer);
UPDATE board_roles SET role_id = @seer WHERE board_id = @board AND role_id = @magician;

-- 详细规则里引用了魔术师的话一并改成预言家（线上现在是空的，这里只是兜底）
UPDATE boards
SET rule_detail = REPLACE(REPLACE(rule_detail, CONCAT('"roleId":', @magician, ','), CONCAT('"roleId":', @seer, ',')),
                          CONCAT('"roleId":', @magician, '}'), CONCAT('"roleId":', @seer, '}'))
WHERE id = @board AND rule_detail IS NOT NULL;

-- 阵容简介和 BoardService.buildBriefConfig 的格式一致
UPDATE boards SET brief_config = '预言家x1 女巫x1 守卫x1 狼人x3 平民x3', update_time = NOW() WHERE id = @board;
