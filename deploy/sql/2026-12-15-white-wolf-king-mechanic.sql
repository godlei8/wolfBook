-- 白狼王的技能机制（电子法官按机制结算，规则见 docs/judge/house-rules/roles/白狼王.md）。按名字匹配，可重复执行。
-- 跑完后阵容里的角色都有机制的板子（白狼王骑士）自动变成「全自动」，可以开无法官。
-- 旧版小程序也能用（自爆后的带人和开枪是同一种待办），只是面板上写的是「开枪带走一人」。
UPDATE roles SET mechanic = 'white_wolf_king' WHERE name = '白狼王' AND (mechanic IS NULL OR mechanic = '');
