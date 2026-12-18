# 길드 관리 도메인 규칙 및 제약사항

## 1. 개요
디스코드를 통해 메이플스토리(챌린저스 등) 길드원 명부, 경험치 히스토리, 가입/탈퇴/닉변 상태 변경을 관리하는 편의 시스템입니다.

## 2. 초기 길드 지정 및 동기화 (Initial Sync)
관리자가 `/길드지정 [길드명] (월드명)` 커맨드를 실행하면 다음 단계로 초기 동기화가 진행됩니다.

1. **길드 식별자(OGID) 및 기본 정보 조회**:
   - 넥슨 `/guild/id` ➔ `oguild_id` 발급
   - 넥슨 `/guild/basic` ➔ 길드 마스터, 레벨, 인원수, 길드원 닉네임 목록 수신
2. **디스코드 서버 및 길드 정보 DB 매핑**:
   - `maple_guilds` 및 `discord_guilds` 테이블 저장
3. **청크 기반 동시성 제어 및 길드원 동기화**:
   - 넥슨 API Rate Limit 방어를 위해 5명 단위 청크(Chunk)로 병렬 처리 (청크 간 50ms 미세 딜레이 적용)
   - 각 길드원에 대해 OCID 조회 (`/id`) 및 캐릭터 기본 상세 정보 (`/character/basic`) 수신
   - `maple_characters` (캐릭터 마스터) 테이블 저장/갱신
   - `maple_character_exp_history` (당일 KST 일자 기준) 히스토리 저장
   - `maple_guild_members` (소속 매핑) 등록
4. **기존 소속 누락 인원 처리**:
   - 재지정 또는 동기화 시 기존 DB 소속 멤버 중 이번 API 명단에서 제외된 유저는 매핑 해제 및 `LEAVE` 로그 기록

## 3. 길드원 상태 변경 (가입 / 탈퇴 / 닉네임 변경) 판별 알고리즘
매 시간 정시(또는 관리자의 수동 갱신 요청 시) 넥슨 API를 호출하여 다음과 같은 프로세스로 인원 변동을 검출합니다.

1. **1단계: 길드 기본 정보 수신 및 1차 필터링**:
   - 넥슨 `/guild/basic` 호출 ➔ 현재 길드원 닉네임 배열 `[List_API_Nicknames]` 수신 (길드당 단 1회 호출)
   - DB `maple_guild_members` 및 `maple_characters`에서 해당 길드의 기존 길드원 목록 `[List_DB_Members: { ocid, nickname }]` 조회
   - 양쪽 명단에 동일하게 존재하는 닉네임은 변동 없음으로 간주하여 양쪽에서 모두 제외
   - **Fast-Path**: 남은 인원이 양쪽 모두 0명이면 **추가 API 호출 0건으로 즉시 점검 종료**

2. **2단계: 남은 명단 분류**:
   - `[Removed_DB_Members]`: 기존 DB에는 있었으나 API 명단에서 사라진 멤버들 (탈퇴 또는 닉네임 변경 이전)
   - `[New_API_Names]`: API에는 새로 나타났으나 기존 DB에 없던 닉네임들 (신규 가입 또는 닉네임 변경 이후)
   - 만약 `[New_API_Names]`가 0명이고 `[Removed_DB_Members]`만 있다면:
     ➔ 닉네임 변경이 발생할 수 없으므로, 추가 API 호출 없이 `[Removed_DB_Members]` 전원 즉시 **길드 탈퇴 (LEAVE)** 확정

3. **3단계: 신규 닉네임 OCID 대조 (닉네임 변경 vs 신규 가입 판별)**:
   - `[New_API_Names]`의 각 닉네임에 대해 넥슨 `/id?character_name={name}`을 호출하여 `ocid` 확인 (가입/닉변자 수만큼만 최소 호출)
   - 발급된 `ocid`가 `[Removed_DB_Members]`의 `ocid`와 일치하는 경우:
     ➔ **닉네임 변경 (RENAME)**: `maple_characters.character_nickname` 갱신, `maple_guild_member_logs` 기록, `[Removed_DB_Members]`에서 제외
   - 발급된 `ocid`가 기존 길드원 목록에 없는 경우:
     ➔ **신규 가입 (JOIN)**: `/character/basic` 호출로 상세 정보 수신 후 `maple_characters`, 당일 `maple_character_exp_history`, `maple_guild_members` 저장 및 `maple_guild_member_logs` 기록

4. **4단계: 최종 탈퇴 확정 및 알림 발송**:
   - 닉변 처리 후에도 `[Removed_DB_Members]`에 남아 있는 인원:
     ➔ **길드 탈퇴 (LEAVE)**: `maple_guild_members`에서 삭제 및 `maple_guild_member_logs` 기록
   - 검출된 모든 변동 내역(가입/탈퇴/닉변)을 해당 길드가 연결된 디스코드 서버의 `guild_manage_channel_id`로 자동 전송

## 4. 경험치 히스토리 추적
- **1NF 정규화 테이블 구조**: `maple_character_exp_history`에 `(ocid, recorded_date)` 복합 PK로 일자별 레벨, 경험치, 경험치율(%), 확정 여부(`is_confirmed`)를 단일 Row로 기록합니다.
- **성장량 계산 공식 (버닝 이벤트 레벨업 완벽 대응)**:
  - 이전 일자와 동일 레벨: `gainedRate = curr.exp_rate - prev.exp_rate`
  - 레벨업 발생: `gainedRate = (levelDiff * 100) + curr.exp_rate - prev.exp_rate` (1레벨당 +100% 가산 후 차이 계산)
  - 뱃지 표기: 1레벨업 시 `(🆙 +1 Lv)`, 2레벨 이상 버닝 급성장 시 `(🔥 +N Lv)`
- **오전 02:00 확정 시점 정책**:
  - 넥슨 오픈 API의 전일 데이터는 익일 오전 02:00 이후에 최종 확정됩니다.
  - 어제(D-1) 일자 데이터는 02:00 이후 조회 시 `is_confirmed = FALSE`인 경우 넥슨 API를 호출하여 최종 확정 데이터로 갱신하고 `is_confirmed = TRUE`로 마킹합니다.
- **과거 데이터 미존재 시 예외 처리**:
  - 과거 날짜(D-1 ~ D-6)에 캐릭터가 아직 생성되지 않아 넥슨 API 응답이 없거나 null인 경우, 에러 없이 `• MM/DD (N일전) : -` 형태로 깔끔하게 결측 처리합니다.
- **캐릭터 아바타 썸네일**:
  - 넥슨 `/character/basic`의 `character_image` (투명 배경 PNG)를 디스코드 임베드 썸네일로 렌더링합니다.

## 5. 30일 데이터 보존 및 정기 재동기화 (넥슨 약관 준수)
- **주간 길드원 전체 재동기화 (매주 월요일 00:05 KST)**:
  - 장기 잔류 길드원의 상세 정보(레벨, 직업 등)가 30일 이상 미갱신 상태로 방치되지 않도록 주 1회 일괄 최신화.
- **30일 초과 만료 데이터 자동 정리 (매일 04:00 KST / 봇 기동 시)**:
  - 30일 초과 과거 경험치 히스토리 데이터 삭제 (`recorded_date < D-30`).
  - 어떤 길드에도 소속되지 않고 30일 이상 경과한 무소속 캐릭터(`maple_characters`) 및 연관 로그 영구 파기.

