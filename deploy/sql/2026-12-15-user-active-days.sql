-- 后台「玩家」页：记玩家哪天打开过小程序（每人每天一行）。后端 ContentSchemaInitializer 启动时也会建，这里给手动迁移用，可重复执行。
CREATE TABLE IF NOT EXISTS `user_active_days` (
  `openid` VARCHAR(100) NOT NULL,
  `active_date` DATE NOT NULL,
  `first_time` DATETIME NOT NULL,
  `last_time` DATETIME NOT NULL,
  PRIMARY KEY (`openid`, `active_date`)
);
