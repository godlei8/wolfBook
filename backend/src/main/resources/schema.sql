CREATE TABLE `boards` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `name` VARCHAR(100) NOT NULL,
  `player_count` TINYINT NOT NULL,
  `difficulty` VARCHAR(20) NOT NULL,
  `tags` JSON DEFAULT NULL,
  `cover_image` VARCHAR(500),
  `background_image` VARCHAR(500),
  `card_description` VARCHAR(255),
  `brief_config` VARCHAR(500) NOT NULL,
  `special_rules` JSON,
  `tips` JSON,
  `faqs` JSON,
  `rule_detail` JSON,
  `win_condition` VARCHAR(100) DEFAULT '屠边',
  `rule_type` VARCHAR(50) DEFAULT '标准板',
  `status` TINYINT DEFAULT 1,
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `update_time` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE `roles` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `name` VARCHAR(50) NOT NULL UNIQUE,
  `alias` VARCHAR(50),
  `title` VARCHAR(40),
  `relations` JSON,
  `faction` VARCHAR(30) NOT NULL,
  `role_type` VARCHAR(30) NOT NULL,
  `camp` VARCHAR(60) NOT NULL,
  `skill` TEXT NOT NULL,
  `background` TEXT,
  `faqs` JSON,
  `portrait` VARCHAR(500),
  `full_illustration` VARCHAR(500),
  `theme_color` VARCHAR(16),
  `mechanic` VARCHAR(40),
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 世界观（夜镇编年史）：只有一行，content 是整份 JSON
CREATE TABLE `world_lore` (
  `id` INT PRIMARY KEY,
  `content` TEXT,
  `update_time` DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE `board_roles` (
  `board_id` INT NOT NULL,
  `role_id` INT NOT NULL,
  `count` TINYINT DEFAULT 1,
  PRIMARY KEY (`board_id`, `role_id`)
);

CREATE TABLE `users` (
  `openid` VARCHAR(100) PRIMARY KEY,
  `nickname` VARCHAR(50),
  `avatar` VARCHAR(500),
  `status` TINYINT DEFAULT 1,
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE `user_active_days` (
  `openid` VARCHAR(100) NOT NULL,
  `active_date` DATE NOT NULL,
  `first_time` DATETIME NOT NULL,
  `last_time` DATETIME NOT NULL,
  PRIMARY KEY (`openid`, `active_date`)
);
CREATE TABLE `user_favorite_boards` (
  `id` BIGINT PRIMARY KEY AUTO_INCREMENT,
  `openid` VARCHAR(100) NOT NULL,
  `board_id` INT NOT NULL,
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_user_favorite_board` (`openid`, `board_id`)
);

CREATE TABLE `user_note_sessions` (
  `session_id` VARCHAR(64) PRIMARY KEY,
  `openid` VARCHAR(100) NOT NULL,
  `board_mode` VARCHAR(20) NOT NULL DEFAULT 'library',
  `board_id` INT,
  `board_name` VARCHAR(100) NOT NULL,
  `player_count` TINYINT NOT NULL,
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `update_time` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE `user_note_records` (
  `record_id` VARCHAR(64) PRIMARY KEY,
  `session_id` VARCHAR(64) NOT NULL,
  `openid` VARCHAR(100) NOT NULL,
  `record_type` VARCHAR(20) NOT NULL,
  `day_no` TINYINT DEFAULT 1,
  `content` TEXT NOT NULL,
  `player` VARCHAR(255),
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE `posts` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `openid` VARCHAR(100) NOT NULL,
  `content` TEXT NOT NULL,
  `title` VARCHAR(60),
  `category` VARCHAR(16),
  `board_id` INT,
  `board_name` VARCHAR(100),
  `images` JSON,
  `like_count` INT DEFAULT 0,
  `comment_count` INT DEFAULT 0,
  `status` TINYINT DEFAULT 1,
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `update_time` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE `comments` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `post_id` INT NOT NULL,
  `openid` VARCHAR(100) NOT NULL,
  `content` VARCHAR(200) NOT NULL,
  `like_count` INT DEFAULT 0,
  `status` VARCHAR(20) DEFAULT 'VISIBLE',
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE `likes` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `target_type` VARCHAR(20) NOT NULL,
  `target_id` INT NOT NULL,
  `openid` VARCHAR(100) NOT NULL,
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_like` (`target_type`, `target_id`, `openid`)
);

CREATE TABLE `reports` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `target_type` VARCHAR(20) NOT NULL,
  `target_id` INT NOT NULL,
  `openid` VARCHAR(100),
  `reason` VARCHAR(200),
  `process_status` VARCHAR(20) DEFAULT 'OPEN',
  `process_by` VARCHAR(100),
  `process_time` DATETIME,
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE `admin_users` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `username` VARCHAR(50) NOT NULL UNIQUE,
  `password` VARCHAR(255) NOT NULL,
  `display_name` VARCHAR(100) NOT NULL,
  `status` TINYINT DEFAULT 1,
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE `assistant_config` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `base_config` JSON,
  `provider_config` JSON,
  `volcengine_config` JSON,
  `prompt_config` JSON,
  `retrieval_config` JSON,
  `search_config` JSON,
  `safety_config` JSON,
  `ui_config` JSON,
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `update_time` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE `assistant_documents` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `name` VARCHAR(150) NOT NULL,
  `file_name` VARCHAR(255),
  `source_type` VARCHAR(30) NOT NULL,
  `source_key` VARCHAR(100) NOT NULL,
  `source_id` VARCHAR(100),
  `file_path` VARCHAR(500),
  `summary` VARCHAR(500),
  `content_text` LONGTEXT,
  `metadata_json` JSON,
  `chunk_count` INT DEFAULT 0,
  `processing_status` VARCHAR(20) DEFAULT 'READY',
  `review_status` VARCHAR(20) DEFAULT 'PENDING',
  `publish_version_id` INT,
  `last_error` VARCHAR(500),
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `update_time` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_assistant_documents_source_key` (`source_key`)
);

CREATE TABLE `assistant_publish_versions` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `version_name` VARCHAR(100) NOT NULL,
  `notes` VARCHAR(500),
  `document_ids` JSON,
  `is_current` TINYINT DEFAULT 0,
  `published_by` VARCHAR(100),
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- AI 助手设置的发布版本：每次在后台「发布」记一份完整配置快照（Key 一律存空串，不存密钥）
CREATE TABLE `assistant_config_versions` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `config_json` JSON,
  `model_id` INT NULL,
  `model_name` VARCHAR(120) NULL,
  `notes` VARCHAR(500) NULL,
  `published_by` VARCHAR(100) NULL,
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE `assistant_sessions` (
  `session_id` VARCHAR(64) PRIMARY KEY,
  `openid` VARCHAR(100) NOT NULL,
  `title` VARCHAR(120),
  `scene` VARCHAR(50),
  `page_context` JSON,
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `update_time` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE `assistant_messages` (
  `id` BIGINT PRIMARY KEY AUTO_INCREMENT,
  `session_id` VARCHAR(64) NOT NULL,
  `role` VARCHAR(20) NOT NULL,
  `content` LONGTEXT NOT NULL,
  `answer_type` VARCHAR(40),
  `citations` JSON,
  `recommended_boards` JSON,
  `suggested_questions` JSON,
  `used_web_search` TINYINT DEFAULT 0,
  `trace_id` VARCHAR(64),
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE `assistant_query_logs` (
  `id` BIGINT PRIMARY KEY AUTO_INCREMENT,
  `openid` VARCHAR(100),
  `session_id` VARCHAR(64),
  `user_message` VARCHAR(1000),
  `answer_type` VARCHAR(40),
  `hit_sources` JSON,
  `used_web_search` TINYINT DEFAULT 0,
  `latency_ms` BIGINT DEFAULT 0,
  `success` TINYINT DEFAULT 1,
  `failure_type` VARCHAR(50),
  `trace_id` VARCHAR(64),
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE `judge_rooms` (
  `room_id` VARCHAR(64) PRIMARY KEY,
  `room_code` VARCHAR(8),
  `board_id` INT NOT NULL,
  `board_name` VARCHAR(100) NOT NULL,
  `player_count` TINYINT NOT NULL,
  `judge_mode` VARCHAR(20) NOT NULL DEFAULT 'observer',
  `judge_support_level` VARCHAR(20) NOT NULL DEFAULT 'manual_only',
  `owner_user_id` VARCHAR(100) NOT NULL,
  `owner_player_id` VARCHAR(64),
  `owner_seat_no` TINYINT,
  `room_status` VARCHAR(20) NOT NULL DEFAULT 'lobby',
  `current_day` TINYINT DEFAULT 1,
  `current_phase` VARCHAR(30) DEFAULT 'lobby',
  `auto_judge_enabled` TINYINT DEFAULT 0,
  `can_rollback` TINYINT DEFAULT 1,
  `winner_camp` VARCHAR(30),
  `latest_announcement` VARCHAR(500),
  `sheriff_enabled` TINYINT DEFAULT 0,
  `night_step` TINYINT,
  `step_deadline` DATETIME,
  `phase_data` JSON,
  `rules_json` JSON,
  `board_snapshot` JSON,
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `update_time` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE `judge_room_players` (
  `player_id` VARCHAR(64) PRIMARY KEY,
  `room_id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(100) NOT NULL,
  `nickname` VARCHAR(50) NOT NULL,
  `avatar` VARCHAR(500),
  `seat_no` TINYINT,
  `is_room_owner` TINYINT DEFAULT 0,
  `is_judge_observer` TINYINT DEFAULT 0,
  `is_playing` TINYINT DEFAULT 1,
  `ready` TINYINT DEFAULT 0,
  `alive` TINYINT DEFAULT 1,
  `role_id` INT,
  `role_name` VARCHAR(50),
  `faction` VARCHAR(30),
  `mechanic` VARCHAR(40),
  `death_day` TINYINT,
  `death_phase` VARCHAR(30),
  `is_sheriff` TINYINT DEFAULT 0,
  `sheriff_candidate` TINYINT DEFAULT 0,
  `sheriff_withdrew` TINYINT DEFAULT 0,
  `can_vote` TINYINT DEFAULT 1,
  `status_json` JSON,
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `update_time` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_judge_room_user` (`room_id`, `user_id`),
  UNIQUE KEY `uk_judge_room_seat` (`room_id`, `seat_no`)
);

CREATE TABLE `judge_action_events` (
  `event_id` VARCHAR(64) PRIMARY KEY,
  `room_id` VARCHAR(64) NOT NULL,
  `day_no` TINYINT DEFAULT 1,
  `phase` VARCHAR(30) NOT NULL,
  `actor_player_id` VARCHAR(64),
  `target_player_ids_json` JSON,
  `action_type` VARCHAR(50) NOT NULL,
  `payload_json` JSON,
  `result_payload_json` JSON,
  `visibility` VARCHAR(20) NOT NULL DEFAULT 'public',
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `seq` BIGINT NOT NULL AUTO_INCREMENT UNIQUE
);

CREATE INDEX `idx_boards_status` ON `boards` (`status`);
CREATE INDEX `idx_roles_faction_type` ON `roles` (`faction`, `role_type`);
CREATE INDEX `idx_user_favorite_openid` ON `user_favorite_boards` (`openid`, `create_time`);
CREATE INDEX `idx_user_note_sessions_openid` ON `user_note_sessions` (`openid`, `update_time`);
CREATE INDEX `idx_user_note_records_session` ON `user_note_records` (`session_id`, `create_time`);
CREATE INDEX `idx_posts_openid_status` ON `posts` (`openid`, `status`);
CREATE INDEX `idx_comments_post_status` ON `comments` (`post_id`, `status`);
CREATE INDEX `idx_reports_process_status` ON `reports` (`process_status`);
CREATE INDEX `idx_assistant_documents_publish` ON `assistant_documents` (`publish_version_id`, `review_status`);
CREATE INDEX `idx_assistant_sessions_openid` ON `assistant_sessions` (`openid`, `update_time`);
CREATE INDEX `idx_assistant_messages_session` ON `assistant_messages` (`session_id`, `create_time`);
CREATE INDEX `idx_assistant_logs_openid` ON `assistant_query_logs` (`openid`, `create_time`);
CREATE INDEX `idx_judge_rooms_owner_update` ON `judge_rooms` (`owner_user_id`, `update_time`);
CREATE INDEX `idx_judge_rooms_status_update` ON `judge_rooms` (`room_status`, `update_time`);
CREATE INDEX `idx_judge_room_players_room` ON `judge_room_players` (`room_id`, `seat_no`);
CREATE INDEX `idx_judge_room_players_user` ON `judge_room_players` (`user_id`, `update_time`);
CREATE INDEX `idx_judge_events_room_phase` ON `judge_action_events` (`room_id`, `day_no`, `phase`, `create_time`);

-- AI 助手可切换的对话模型（OpenAI 兼容接口）；active = 1 的那一个是当前使用的
CREATE TABLE `assistant_models` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `name` VARCHAR(60) NOT NULL,
  `base_url` VARCHAR(300) NOT NULL,
  `model` VARCHAR(120) NOT NULL,
  `api_key` VARCHAR(500),
  `enabled` TINYINT DEFAULT 1,
  `active` TINYINT DEFAULT 0,
  `disable_thinking` TINYINT DEFAULT 0,
  `remark` VARCHAR(200),
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `update_time` DATETIME DEFAULT CURRENT_TIMESTAMP
);
