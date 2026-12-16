-- MapleStory Guild Management Bot Database Schema
-- UTF-8 (utf8mb4) Encoding & Asia/Seoul (+09:00) Timezone

CREATE DATABASE IF NOT EXISTS maple_guild
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE maple_guild;

-- 1. 봇 전역 설정 테이블 (알림 채널, 공지 채널, 관리자 역할 등)
CREATE TABLE IF NOT EXISTS bot_settings (
    setting_key VARCHAR(64) PRIMARY KEY,
    setting_value TEXT NOT NULL,
    description VARCHAR(255) NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. 길드 기본 정보 테이블 (챌린저스 월드 및 길드 식별)
CREATE TABLE IF NOT EXISTS guild_info (
    guild_id VARCHAR(64) PRIMARY KEY,
    world_name VARCHAR(32) NOT NULL DEFAULT '챌린저스',
    guild_name VARCHAR(32) NOT NULL,
    guild_master_name VARCHAR(32) NOT NULL,
    guild_level INT UNSIGNED NOT NULL DEFAULT 1,
    member_count INT UNSIGNED NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. 길드원 테이블 (캐릭터 정보, 디스코드 계정 매핑, OCID 캐싱)
CREATE TABLE IF NOT EXISTS guild_members (
    character_name VARCHAR(32) PRIMARY KEY,
    ocid VARCHAR(128) NULL,
    discord_user_id VARCHAR(32) NULL,
    character_class VARCHAR(32) NULL,
    character_level INT UNSIGNED NOT NULL DEFAULT 1,
    guild_role VARCHAR(32) NOT NULL DEFAULT '길드원',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_ocid (ocid),
    INDEX idx_discord_user_id (discord_user_id),
    INDEX idx_is_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. 주간 활동 기록 테이블 (지하 수로, 플래그 레이스, 출석 등)
CREATE TABLE IF NOT EXISTS weekly_records (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    character_name VARCHAR(32) NOT NULL,
    week_start_date DATE NOT NULL, -- 해당 주차 KST 월요일 기준 날짜 (YYYY-MM-DD)
    culvert_score INT UNSIGNED NOT NULL DEFAULT 0, -- 수로 점수
    flag_score INT UNSIGNED NOT NULL DEFAULT 0, -- 플래그 점수
    is_participated BOOLEAN GENERATED ALWAYS AS (culvert_score > 0 OR flag_score > 0) STORED,
    memo VARCHAR(255) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_char_week (character_name, week_start_date),
    FOREIGN KEY (character_name) REFERENCES guild_members(character_name) ON DELETE CASCADE,
    INDEX idx_week_start_date (week_start_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
