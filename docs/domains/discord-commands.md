# 디스코드 커맨드 및 인터랙션 도메인 규칙

## 1. 개요
Discord.js v14 기반의 슬래시 커맨드(`ChatInputCommandInteraction`), 컴포넌트(`ButtonInteraction`, `StringSelectMenuInteraction` 등) 및 권한 제어를 정의합니다.

## 2. 필수 수칙 (Interaction Guardrails)
1. **타임아웃 방지 (deferReply 필수)**:
   - 외부 API(Nexon) 조회나 DB 조회가 수반되는 모든 커맨드는 핸들러 진입 즉시 최상단에서 `await interaction.deferReply({ ephemeral: isPrivate })`를 호출해야 합니다. 디스코드 API는 3초 이내 응답이 없을 경우 인터랙션을 만료시킵니다.
2. **개인정보 및 관리자 전용 커맨드**:
   - 인증, 개인 스펙 조회, 설정 변경 등은 `ephemeral: true`를 적용하여 다른 유저에게 노출되지 않도록 합니다.
3. **권한 검증 계층 분리**:
   - 관리자 전용 명령어(길드원 강퇴, 설정 변경, 수동 동기화 등)는 디스코드 길드 관리자 권한(`PermissionsBitField.Flags.Administrator`) 또는 DB에 설정된 관리자 역할을 보유했는지 공통 가드 함수를 통해 검증합니다.
4. **일관된 임베드(Embed) 스타일**:
   - 성공 메시지: 초록색/청록색 계열 (`#2ECC71`, `#00B4D8`)
   - 경고/주의: 주황색 (`#F39C12`)
   - 오류/점검 안내: 빨간색 (`#E74C3C`)
   - 푸터(Footer)에 기준 일시(KST) 및 안내 문구 표기

## 3. 구현된 슬래시 커맨드 목록
1. `/ping`: 봇 응답 속도, 웹소켓 핑, MariaDB 연결 상태 점검
2. `/공지채널지정 [채널]`:
   - 권한: `ManageGuild` (서버 관리자 전용)
   - 파라미터: `채널` (선택, 텍스트/공지 채널)
   - 동작: 지정된 채널이 없으면 신규 지정, 이미 지정된 채널이면 해제(토글), 다른 채널이면 변경 처리 (`ephemeral: true` 응답)
