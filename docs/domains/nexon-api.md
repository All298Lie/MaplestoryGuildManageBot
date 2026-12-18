# Nexon Open API 도메인 규칙 및 제약사항

## 1. 개요
Nexon Open API를 활용하여 메이플스토리(챌린저스1~4 및 일반 월드) 캐릭터 정보, 길드 정보, 공지사항 및 이벤트를 조회/동기화합니다.

## 2. API 엔드포인트 및 정책
- **Base URL**: `https://open.api.nexon.com/maplestory/v1/`
- **인증 헤더**: `x-nxopen-api-key: {process.env.NEXON_API_KEY}`
- **주요 엔드포인트**:
  - 캐릭터 식별자 조회 (OCID): `/id?character_name={name}`
  - 캐릭터 기본 정보: `/character/basic?ocid={ocid}&date={YYYY-MM-DD}` (date 생략 시 최신, `{ character_name, world_name, character_class, character_level, character_exp, ... }`)
  - 길드 식별자 조회 (OGID): `/guild/id?guild_name={name}&world_name={world_name}`
  - 길드 기본 정보: `/guild/basic?ogid={ogid}&date={YYYY-MM-DD}` (date 생략 시 최신, `{ guild_name, world_name, guild_master_name, guild_member_count, guild_member: string[], ... }`)
  - 메이플 공지사항 목록: `/notice` (파라미터 없음, `notice: [{ title, url, notice_id, date }]`)
  - 메이플 이벤트(썬데이메이플) 목록: `/notice-event`
  - 공지사항 상세 조회: `/notice/detail?notice_id={notice_id}` (`{ title, url, contents, date }`)
  - 이벤트 상세 조회: `/notice-event/detail?notice_id={id}`

## 3. 데이터 갱신 기준 및 시간 정책 (중요)
1. **당일 실시간 데이터**:
   - 게임 플레이 데이터는 평균 약 15분 후 API에 반영됩니다.
   - 캐릭터별 무분별한 잦은 갱신 요청을 방지하기 위해 최소 15분~30분의 캐릭별 갱신 쿨타임을 적용합니다.
2. **과거 및 전일 데이터 확정 시점**:
   - `date` 파라미터(YYYY-MM-DD)를 지정하여 과거 데이터를 조회할 수 있습니다.
   - **전일(어제) 데이터는 다음 날 오전 02:00 이후**에 최종 확정 데이터로 제공됩니다.
   - 따라서 어제 일자의 데이터는 익일 02:00 이후 조회 시 `is_confirmed = TRUE`로 마킹하여 추가 불필요한 API 조회를 방지합니다.
3. **데이터 보존 정책 (30일 TTL 및 갱신/파기 의무)**:
   - 넥슨 Open API 약관에 따라 수집한 데이터는 **30일 이내에 재조회하여 최신화(갱신)**하거나, **30일 경과 시 파기(삭제)**해야 합니다.
   - **주간 정기 재동기화**: 매주 월요일 00:05 KST에 모든 길드원 정보를 갱신하여 30일 이내 최신성을 보장합니다.
   - **자동 파기 (Purge)**: 매일 04:00 KST에 30일이 지난 경험치 히스토리 및 30일 이상 무소속인 캐릭터 정보를 DB에서 자동 삭제합니다.
4. **공식 출처 표기 (Attribution)**:
   - 넥슨 오픈 API 데이터를 활용한 모든 디스코드 임베드 하단(Footer)에 `Data based on NEXON Open API` 표준 문구를 명시합니다.
   - 봇 프로필 소개(About Me)에도 출처를 함께 기재하여 정책을 완벽히 준수합니다.

## 4. 핵심 방어 설계 (Guardrails)
1. **API Key 보안**:
   - `process.env.NEXON_API_KEY`로만 참조하며 코드/로그 노출을 엄격히 금지합니다.
2. **호출 빈도 제한 (Rate Limit - 429)**:
   - 넥슨 오픈 API 호출 제한을 초과하지 않도록 큐잉 및 지수 백오프(Exponential Backoff)를 적용합니다.
3. **목요일 정기점검 대응 (503 / 400)**:
   - 점검 중이거나 데이터 미갱신 시 사용자 친화적인 점검 안내 메시지를 반환합니다.

## 5. 에러 파일 로깅 정책 (A안: 일자별 단일 로그)
- **저장 위치**: 프로젝트 루트 `logs/nexon-error-YYYY-MM-DD.log` (KST 날짜 기준)
- **동작 방식**: 
  - Axios 응답 인터셉터에서 HTTP 실패(4xx, 5xx) 또는 네트워크 타임아웃 감지 시 비동기로 파일에 Append 기록.
  - 디렉터리가 없을 경우 자동 생성(`fs.mkdir(..., { recursive: true })`).
- **기록 항목**:
  - 일시 (`[YYYY-MM-DD HH:mm:ss KST]`)
  - 요청 메서드 및 URL 엔드포인트
  - 요청 파라미터 (Params)
  - HTTP 상태 코드 (Status & StatusText)
  - 에러 메시지 (Error Message)
  - 넥슨 에러 응답 바디 (Response Data, 예: 에러 코드 및 넥슨 안내 문구)
- **보안 수칙**:
  - `x-nxopen-api-key` 등 인증 헤더는 로그 파일에 절대 출력하지 않음.
  - `logs/` 디렉터리는 `.gitignore` 및 `.dockerignore`에 등록되어 Git 저장소에 커밋되지 않음.

## 6. 썬데이 메이플 이벤트 조회 및 이미지 파싱 정책
- **이벤트 목록 조회 (`/notice-event`)**:
  - 응답 JSON의 최상위 배열 키는 **`event_notice`** (또는 호환용 `notice_event`, `notice`).
  - 각 이벤트 객체는 `notice_id`, `title`, `url`, `thumbnail_url`, `date`, `date_event_start`, `date_event_end` 포함.
  - 응답 배열에서 `item.title`에 "썬데이메이플" 또는 "선데이메이플" 포함 조건을 검사하여 대상 `notice_id` 추출.
- **이벤트 상세 조회 (`/notice-event/detail?notice_id={id}`)**:
  - `url` (공식 홈페이지 링크) 및 `contents` (HTML 본문) 수신.
- **이미지 파싱**:
  - 상세 `contents` HTML에서 정규식 `/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i`로 대표 이미지 추출하며, 본문 이미지가 없을 경우 목록의 `thumbnail_url`을 안전하게 폴백 사용.
- **디스코드 임베드 구성**:
  - `embed.setTitle(`🎁 [썬데이 메이플] ${title}`)`
  - `embed.setURL(url)`: 클릭 시 공식 공지 페이지로 이동
  - `embed.setImage(imageUrl)`: 파싱된 배너 이미지를 임베드 메인 이미지로 렌더링
  - `embed.setColor(0xF58220)`: 메이플 시그니처 오렌지 테마 적용
