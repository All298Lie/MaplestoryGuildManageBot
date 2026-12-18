-- MapleStory Guild Management Bot Database Schema
-- UTF-8 (utf8mb4) Encoding & Asia/Seoul (+09:00) Timezone

CREATE DATABASE IF NOT EXISTS maple_guild
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE maple_guild;

-- 1. 메이플 길드 기본 정보 테이블
CREATE TABLE IF NOT EXISTS maple_guilds (
    oguild_id VARCHAR(64) PRIMARY KEY,
    guild_name VARCHAR(32) NOT NULL,
    world_name VARCHAR(32) NOT NULL DEFAULT '챌린저스1',
    guild_master_name VARCHAR(32) NOT NULL,
    member_count INT UNSIGNED NOT NULL DEFAULT 0,
    last_updated_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_guild_name_world (guild_name, world_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. 디스코드 서버별 설정 테이블
CREATE TABLE IF NOT EXISTS discord_guilds (
    guild_id VARCHAR(32) PRIMARY KEY, -- 디스코드 서버 ID
    oguild_id VARCHAR(64) NULL, -- OpenAPI 길드 ID
    broadcast_channel_id VARCHAR(32) NULL, -- 선데이 메이플, 공식 공지 채널 ID
    guild_manage_channel_id VARCHAR(32) NULL, -- 길드 관리(가입/탈퇴/닉변) 알림 채널 ID
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (oguild_id) REFERENCES maple_guilds(oguild_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. 메이플 캐릭터 마스터 테이블
CREATE TABLE IF NOT EXISTS maple_characters (
    ocid VARCHAR(128) PRIMARY KEY, -- OpenAPI 캐릭터 ID
    character_nickname VARCHAR(32) NOT NULL,
    level INT UNSIGNED NOT NULL DEFAULT 1,
    character_class VARCHAR(32) NULL,
    last_updated_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_nickname (character_nickname)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. 메이플 캐릭터 일자별 경험치 히스토리 테이블 (1NF 정규화)
CREATE TABLE IF NOT EXISTS maple_character_exp_history (
    ocid VARCHAR(128) NOT NULL,
    recorded_date DATE NOT NULL, -- 기준 일자 (YYYY-MM-DD, KST)
    level INT UNSIGNED NOT NULL,
    exp BIGINT UNSIGNED NOT NULL DEFAULT 0,
    exp_rate DECIMAL(6, 3) NOT NULL DEFAULT 0.000, -- 경험치 퍼센트 (예: 45.123%)
    is_confirmed BOOLEAN NOT NULL DEFAULT FALSE, -- 익일 02시 이후 조회된 최종 확정 데이터 여부
    last_updated_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (ocid, recorded_date),
    FOREIGN KEY (ocid) REFERENCES maple_characters(ocid) ON DELETE CASCADE,
    INDEX idx_recorded_date (recorded_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. 길드원 소속 매핑 테이블
CREATE TABLE IF NOT EXISTS maple_guild_members (
    oguild_id VARCHAR(64) NOT NULL,
    ocid VARCHAR(128) NOT NULL,
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (oguild_id, ocid),
    FOREIGN KEY (oguild_id) REFERENCES maple_guilds(oguild_id) ON DELETE CASCADE,
    FOREIGN KEY (ocid) REFERENCES maple_characters(ocid) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. 공지사항 및 썬데이 메이플 발송 이력 테이블 (중복 알림 방지)
CREATE TABLE IF NOT EXISTS maple_notice_logs (
    notice_id BIGINT PRIMARY KEY, -- 넥슨 공지/이벤트 고유 notice_id
    notice_type VARCHAR(32) NOT NULL, -- 'notice'(공지사항) / 'event'(이벤트/썬데이메이플)
    title VARCHAR(255) NOT NULL,
    url VARCHAR(512) NOT NULL,
    published_at DATETIME NOT NULL,
    sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_type_published (notice_type, published_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. 길드원 변동 히스토리 테이블 (가입 / 탈퇴 / 닉네임 변경 이력)
CREATE TABLE IF NOT EXISTS maple_guild_member_logs (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    oguild_id VARCHAR(64) NOT NULL,
    ocid VARCHAR(128) NOT NULL,
    event_type ENUM('JOIN', 'LEAVE', 'RENAME') NOT NULL,
    before_value VARCHAR(64) NULL, -- 이전 닉네임 등
    after_value VARCHAR(64) NULL,  -- 변경된 닉네임 등
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (oguild_id) REFERENCES maple_guilds(oguild_id) ON DELETE CASCADE,
    FOREIGN KEY (ocid) REFERENCES maple_characters(ocid) ON DELETE CASCADE,
    INDEX idx_oguild_created (oguild_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. 대한민국 공휴일 캐싱 테이블 (Hudy API 연동, 연 1회 갱신)
CREATE TABLE IF NOT EXISTS korean_holidays (
    holiday_date DATE PRIMARY KEY, -- 기준 일자 ('YYYY-MM-DD')
    holiday_name VARCHAR(64) NOT NULL, -- '성탄절', '어린이날 대체공휴일' 등
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
