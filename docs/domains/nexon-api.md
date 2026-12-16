# Nexon Open API 도메인 규칙 및 제약사항

## 1. 개요
Nexon Open API를 활용하여 메이플스토리(특히 챌린저스 월드) 캐릭터 및 길드 정보를 동기화하고 캐싱합니다.

## 2. API 엔드포인트 및 정책
- **Base URL**: `https://open.api.nexon.com/maplestory/v1/`
- **인증 헤더**: `x-nxopen-api-key: {process.env.NEXON_API_KEY}`
- **주요 엔드포인트**:
  - 캐릭터 식별자 조회 (OCID): `/id?character_name={name}`
  - 캐릭터 기본 정보: `/character/basic?ocid={ocid}&date={YYYY-MM-DD}`
  - 길드 식별자 조회 (OGID): `/guild/id?guild_name={name}&world_name=챌린저스`
  - 길드 기본 정보: `/guild/basic?ogid={ogid}&date={YYYY-MM-DD}`

## 3. 핵심 방어 설계 (Guardrails)
1. **API Key 보안**:
   - `process.env.NEXON_API_KEY`로만 참조하며, 코드 내 하드코딩 또는 로그 출력은 절대 금지합니다.
2. **호출 빈도 제한 (Rate Limit - 429)**:
   - 넥슨 오픈 API 공식 분당/초당 호출 제한을 초과하지 않도록 큐잉 및 지수 백오프(Exponential Backoff)를 적용합니다.
   - 단시간 대량 조회가 발생하지 않도록 길드원 목록 동기화 시 인터벌(예: 200ms)을 두고 순차 조회합니다.
3. **OCID 캐싱**:
   - 메이플 캐릭터의 OCID는 이름이 바뀌지 않는 한 고유하므로, DB `guild_members.ocid`에 저장하여 불필요한 `/id` 호출을 방지합니다.
   - 캐릭터명을 찾을 수 없거나 닉네임 변경이 감지되면 캐시 무효화 후 재조회합니다.
4. **목요일 정기점검 대응 (503 / 400)**:
   - 점검 중이거나 데이터 미갱신 시 사용자에게 '메이플스토리 점검 중 또는 넥슨 API 점검 중' 에러 메시지를 친절히 반환합니다.
5. **조회 날짜 기준 (KST)**:
   - 넥슨 API는 당일 실시간 데이터가 아닌 `전일 기준(KST 00:00~23:59)` 데이터로 갱신되는 경우가 많으므로 조회 기준일(`date` 파라미터)을 `dayjs().tz('Asia/Seoul')`로 정밀 계산합니다.
