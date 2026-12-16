# Project Architecture & Navigation

## 1. 기술 스택 요약
- Runtime: Node.js (TypeScript) / Discord.js v14
- Database: MariaDB (Docker 컨테이너 연동)
- External API: Nexon Open API (MapleStory)

## 2. 디렉터리 구조
- `src/commands/` : 슬래시 커맨드 정의 및 입력 파싱
- `src/interactions/` : 버튼, 셀렉트 메뉴, 모달 핸들러
- `src/services/` : 길드 관리, 점수 집계, API 캐싱 비즈니스 로직
- `src/repositories/` : MariaDB 데이터 접근 계층
- `src/clients/` : Nexon Open API HTTP 클라이언트
- `src/schedulers/` : 주간 리셋 및 정기 데이터 수집 크론잡
- `docs/domains/` : 도메인별 상세 규칙 및 제약사항 문서

## 3. 기능 수정 시 빠른 내비게이션
| 기능 / 도메인 | 핵심 코드 경로 | 필독 도메인 문서 |
| :--- | :--- | :--- |
| Nexon API 연동 및 캐싱 | `src/clients/nexon/*`, `src/services/mapleSync*` | `docs/domains/nexon-api.md` |
| 길드원 연동 및 수로·플래그 집계 | `src/services/guild/*`, `src/repositories/guild*` | `docs/domains/guild-management.md` |
| 디스코드 커맨드 및 권한 제어 | `src/commands/*`, `src/interactions/*` | `docs/domains/discord-commands.md` |
| DB 스키마 및 주간 초기화 스케줄 | `src/schedulers/*`, `prisma/` (또는 `sql/`) | `docs/domains/database-scheduler.md` |