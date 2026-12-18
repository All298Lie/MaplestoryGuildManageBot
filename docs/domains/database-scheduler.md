# 데이터베이스 및 스케줄러 도메인 규칙

## 1. 개요
MariaDB 11.4 정규화 스키마와 KST(Asia/Seoul) 기반 `node-cron` 스케줄러 정책을 정의합니다.

## 2. 정규화 테이블 정의
1. `discord_guilds`: 디스코드 서버 ID 매핑 및 공지/관리 채널 설정
2. `maple_guilds`: 메이플스토리 길드 고유 ID(oguild_id), 길드명, 월드, 길마 정보
3. `maple_characters`: 캐릭터 마스터(ocid, 최신 닉네임, 레벨, 직업)
4. `maple_character_exp_history`: 일자별 경험치 히스토리(1NF 정규화, 복합 PK: ocid + recorded_date, is_confirmed 플래그)
5. `maple_guild_members`: 길드 소속 매핑(oguild_id + ocid 복합 PK)
6. `maple_notice_logs`: 공지사항/이벤트 디스코드 중복 발송 방지 로그
7. `maple_guild_member_logs`: 길드원 상태 변동(가입/탈퇴/닉변) 이력 로그

## 3. 스케줄러 (Cron Jobs) 타임라인
1. **신규 공지/썬데이 메이플 폴링 (5분 주기)**:
   - 크론 표현식: `*/5 * * * *`
   - `/notice`, `/notice-event`를 호출하여 최신 공지를 가져오고, `maple_notice_logs`에 없는 신규 공지가 발견되면 `broadcast_channel_id`로 디스코드 알림 발송 후 DB 기록.
2. **길드원 상태 변동 정기 점검 (매 시간 정시 / 매시 00분 KST)**:
   - 크론 표현식: `0 * * * *`
   - 등록된 모든 메이플 길드의 인원 변동(가입/탈퇴/닉변)을 매 시간 정시마다 추적하고, 변동 발생 시 `guild_manage_channel_id`로 변동 내역 안내. (변동이 없을 경우 불필요한 캐릭터 API 호출을 생략하는 Fast-Path 적용)
3. **전일 경험치 최종 확정 동기화 (매일 02:05 KST)**:
   - 크론 표현식: `5 2 * * *`
   - 넥슨 API의 전일 데이터가 확정(오전 2시 이후)되는 시점에 어제 일자 데이터를 조회하여 `is_confirmed = TRUE`로 일괄 저장.
