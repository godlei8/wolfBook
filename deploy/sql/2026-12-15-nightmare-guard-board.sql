-- 新增板子「梦魇守卫」（规则见 docs/judge/house-rules/05-梦魇守卫.md）：平民 ×4、预言家、女巫、猎人、守卫、狼人 ×3、梦魇之影。
-- 先建成下架状态：后台配好封面 / 背景图后再上架。梦魇之影还没有引擎机制，只能开有法官房。
-- 按名字找角色，本地库和生产库都能跑；可以重复执行（已有同名板子时什么都不做）。
INSERT INTO boards (name, player_count, difficulty, tags, brief_config, special_rules, tips, faqs, win_condition, rule_type, status)
SELECT '梦魇守卫', 12, '烧脑', JSON_ARRAY('经典', '高配'),
       '狼人x3 梦魇之影x1 预言家x1 女巫x1 猎人x1 守卫x1 平民x4',
       JSON_ARRAY(), JSON_ARRAY(), JSON_ARRAY(), '屠边', '功能板', 0
WHERE NOT EXISTS (SELECT 1 FROM boards WHERE name = '梦魇守卫');

SET @board := (SELECT id FROM boards WHERE name = '梦魇守卫' LIMIT 1);
INSERT IGNORE INTO board_roles (board_id, role_id, count)
SELECT @board, r.id, x.cnt
FROM (SELECT '平民' AS name, 4 AS cnt UNION ALL SELECT '预言家', 1 UNION ALL SELECT '女巫', 1 UNION ALL SELECT '猎人', 1
      UNION ALL SELECT '守卫', 1 UNION ALL SELECT '狼人', 3 UNION ALL SELECT '梦魇之影', 1) x
JOIN roles r ON r.name = x.name;
