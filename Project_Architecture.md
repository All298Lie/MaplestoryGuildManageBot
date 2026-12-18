# Project Architecture & Navigation

## 1. 기술 스택 요약
- Runtime: Node.js (TypeScript) / Discord.js v14
- Database: MariaDB 11.4 (Docker 컨테이너 연동, 정규화 스키마)
- External API: Nexon Open API (MapleStory), Hudy Holiday Open API (대한민국 공휴일)

## 2. 디렉터리 구조
- `src/commands/` : 슬래시 커맨드 정의 및 입력 파싱
- `src/interactions/` : 버튼, 셀렉트 메뉴, 모달 핸들러
- `src/services/` : 길드 변동 감지, 경험치 통계, 공지/썬데이 메이플 알리미 비즈니스 로직
- `src/repositories/` : MariaDB 정규화 테이블 데이터 접근 계층
- `src/clients/` : Nexon Open API 전용 엔드포인트 요청 및 JSON 파싱 클라이언트
- `src/schedulers/` : 매 시간 정시 인원 점검, 02시 경험치 확정, 5분 주기 공지 폴링, 썬데이 메이플 스마트 폴링 크론잡
- `docs/domains/` : 도메인별 상세 규칙 및 제약사항 문서
- `sql/` : MariaDB 초기화 스키마 (`init.sql`)
- `logs/` : 일자별 Nexon Open API 에러 로그 파일 저장 디렉터리 (`nexon-error-YYYY-MM-DD.log`)

## 3. 기능 수정 시 빠른 내비게이션
| 기능 / 도메인 | 핵심 코드 경로 | 필독 도메인 문서 |
| :--- | :--- | :--- |
| Nexon API 연동, 파싱 및 에러 파일 로깅 | `src/clients/nexon/*` | `docs/domains/nexon-api.md` |
| 길드원 상태 변경(가입/탈퇴/닉변) & 경험치 히스토리 | `src/services/guildService.ts`, `src/repositories/guildRepository.ts`, `src/commands/characterExp.ts` | `docs/domains/guild-management.md` |
| 공지사항 및 썬데이 메이플 알리미 | `src/services/notice/*`, `src/schedulers/*` | `docs/domains/database-scheduler.md` |
| 디스코드 커맨드 및 채널 설정 | `src/commands/*`, `src/interactions/*` | `docs/domains/discord-commands.md` |
| DB 스키마 및 정기 스케줄 | `src/schedulers/*`, `sql/init.sql` | `docs/domains/database-scheduler.md` |
