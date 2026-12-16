# 길드 관리 도메인 규칙 및 제약사항

## 1. 개요
디스코드를 통해 메이플스토리(챌린저스 등) 길드원 명부, 경험치 히스토리, 가입/탈퇴/닉변 상태 변경을 관리하는 편의 시스템입니다.

## 2. 길드원 상태 변경 (가입 / 탈퇴 / 닉네임 변경) 판별 알고리즘
매일 00시(또는 관리자의 수동 갱신 요청 시) 넥슨 API를 호출하여 다음과 같은 프로세스로 인원 변동을 검출합니다.

1. **길드원 최신 닉네임 목록 수신**:
   - 넥슨 `/guild/basic` 호출 ➔ 현재 길드원 닉네임 배열 `[List_API_Nicknames]` 수신
2. **기존 DB 길드원 목록 조회**:
   - `maple_guild_members`에서 해당 길드의 기존 `[List_DB_OCIDs]` 조회
   - `maple_characters`에서 해당 OCID들의 기존 닉네임 조회
3. **1차 필터링 (기존 유지 인원 제외)**:
   - 기존 닉네임이 `[List_API_Nicknames]`에 그대로 존재하는 인원은 변동 없음으로 간주하여 양쪽 목록에서 제외
4. **2차 판별 (닉네임 변경 vs 탈퇴)**:
   - 남은 `[List_DB_OCIDs]` (이름이 사라진 유저들) 각각에 대해 넥슨 최신 캐릭터 정보 조회
   - 해당 OCID의 현재 닉네임이 `[List_API_Nicknames]`(새로 나타난 이름들)에 포함되어 있는 경우:
     ➔ **닉네임 변경 (RENAME)**: `maple_characters.character_nickname` 갱신, `maple_guild_member_logs` 기록, 디스코드 알림, 양쪽 목록에서 제외
   - 해당 OCID가 여전히 나타나지 않고 소속 길드가 변경/해제된 경우:
     ➔ **길드 탈퇴 (LEAVE)**: `maple_guild_members`에서 제거, `maple_guild_member_logs` 기록, 디스코드 알림
5. **3차 판별 (신규 가입)**:
   - 모든 검증 후 여전히 `[List_API_Nicknames]`에 남아 있는 닉네임들:
     ➔ **신규 가입 (JOIN)**: `/id`로 OCID 발급 및 캐릭터 정보 저장, `maple_guild_members` 추가, `maple_guild_member_logs` 기록, 디스코드 알림

## 3. 경험치 히스토리 추적
- 매일 `maple_character_exp_history`에 일자별 경험치를 단일 Row로 기록합니다.
- 최근 7일간의 경험치 추이를 조회할 때 이전 일자와의 차이(경험치 획득량)를 산출하여 디스코드 임베드로 시각화합니다.
