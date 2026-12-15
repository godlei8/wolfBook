-- 线上从 UTC 改成北京时间（2026-12-15）：后端容器 TZ=Asia/Shanghai，JDBC 连接把会话时区设成 Asia/Shanghai，
-- 之后新写的时间都是北京时间；这份把之前按 UTC 存的时间统一加 8 小时。
-- 只能执行一次（再跑会再加 8 小时）。执行时先停后端，执行完再用新配置起后端。
-- user_active_days 一开始就按北京时间写，不动。update_time 列带 ON UPDATE，所以同一条 UPDATE 里把它显式写成新值，免得被改成当前时间。

UPDATE `admin_users` SET `create_time` = `create_time` + INTERVAL 8 HOUR;
UPDATE `assistant_config` SET `create_time` = `create_time` + INTERVAL 8 HOUR, `update_time` = `update_time` + INTERVAL 8 HOUR;
UPDATE `assistant_config_versions` SET `create_time` = `create_time` + INTERVAL 8 HOUR;
UPDATE `assistant_documents` SET `create_time` = `create_time` + INTERVAL 8 HOUR, `update_time` = `update_time` + INTERVAL 8 HOUR;
UPDATE `assistant_messages` SET `create_time` = `create_time` + INTERVAL 8 HOUR;
UPDATE `assistant_models` SET `create_time` = `create_time` + INTERVAL 8 HOUR, `update_time` = `update_time` + INTERVAL 8 HOUR;
UPDATE `assistant_publish_versions` SET `create_time` = `create_time` + INTERVAL 8 HOUR;
UPDATE `assistant_query_logs` SET `create_time` = `create_time` + INTERVAL 8 HOUR;
UPDATE `assistant_sessions` SET `create_time` = `create_time` + INTERVAL 8 HOUR, `update_time` = `update_time` + INTERVAL 8 HOUR;
UPDATE `boards` SET `create_time` = `create_time` + INTERVAL 8 HOUR, `update_time` = `update_time` + INTERVAL 8 HOUR;
UPDATE `comments` SET `create_time` = `create_time` + INTERVAL 8 HOUR, `update_time` = `update_time` + INTERVAL 8 HOUR;
UPDATE `judge_action_events` SET `create_time` = `create_time` + INTERVAL 8 HOUR;
UPDATE `judge_room_players` SET `create_time` = `create_time` + INTERVAL 8 HOUR, `update_time` = `update_time` + INTERVAL 8 HOUR;
UPDATE `judge_rooms` SET `create_time` = `create_time` + INTERVAL 8 HOUR, `update_time` = `update_time` + INTERVAL 8 HOUR, `step_deadline` = `step_deadline` + INTERVAL 8 HOUR;
UPDATE `likes` SET `create_time` = `create_time` + INTERVAL 8 HOUR;
UPDATE `posts` SET `create_time` = `create_time` + INTERVAL 8 HOUR, `update_time` = `update_time` + INTERVAL 8 HOUR;
UPDATE `reports` SET `create_time` = `create_time` + INTERVAL 8 HOUR, `process_time` = `process_time` + INTERVAL 8 HOUR;
UPDATE `roles` SET `create_time` = `create_time` + INTERVAL 8 HOUR;
UPDATE `user_favorite_boards` SET `create_time` = `create_time` + INTERVAL 8 HOUR;
UPDATE `user_favorite_posts` SET `create_time` = `create_time` + INTERVAL 8 HOUR;
UPDATE `user_note_records` SET `create_time` = `create_time` + INTERVAL 8 HOUR, `update_time` = `update_time` + INTERVAL 8 HOUR;
UPDATE `user_note_sessions` SET `create_time` = `create_time` + INTERVAL 8 HOUR, `update_time` = `update_time` + INTERVAL 8 HOUR;
UPDATE `users` SET `create_time` = `create_time` + INTERVAL 8 HOUR;
UPDATE `world_lore` SET `update_time` = `update_time` + INTERVAL 8 HOUR;
