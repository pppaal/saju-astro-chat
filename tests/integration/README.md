# Integration Tests

`tests/integration/` 는 Prisma 를 목 없이 **실제 Postgres** 에 붙여 도는 테스트다. 기본
`npm test` 에서는 빠지고(`vitest.config.ts` 의 exclude), `npm run test:integration` 일 때만 돈다.

## 파일

| 파일                         | 내용                                                                                                                                                       |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setup.ts`                   | 테스트 DB 연결(`testPrisma`), 연결 확인, 테스트 유저 · 크레딧 행 팩토리, 정리 헬퍼                                                                         |
| `credits.test.ts`            | `UserCredits` · `BonusCreditPurchase` 행 — 생성, 사용량 카운터(궁합 · 후속질문 따로), 보너스 구매 행의 차감 · 만료 · 유효분 조회, 기간 리셋, 트랜잭션 롤백 |
| `referral-system.test.ts`    | `ReferralReward` — 추천인 · 피추천인 보상 행, 상태 전이(pending → completed), 합계, 크레딧 지급 연동                                                       |
| `session-management.test.ts` | `Session` 행 — 생성 · 만료 · 토큰 조회 · 연장 · 만료분 정리                                                                                                |
| `verification-token.test.ts` | `VerificationToken` 행 — 생성 · 만료 · 조회 · 사용 후 삭제(재사용 방지)                                                                                    |
| `security.test.ts`           | DB 없이 도는 순수 로직 — 공개 토큰 검증 규칙, 입력 정제 · 이메일 · 생년 범위, 레이트리밋 헤더, 에러 응답에 스택/민감정보 미노출                            |

범위 메모: 제품은 일회성 **크레딧 팩**만 판다(구독 없음). 이 폴더의 크레딧 테스트는 Prisma 로
행을 직접 만들고 고치는 스키마 수준 검증이다. `createTestUserCredits(userId, plan)` 의
`free/starter/pro/premium` 프리셋은 `UserCredits` 에 남아 있는 옛 컬럼(`plan`,
`monthlyCredits`, `compatibilityLimit` …, 스키마 주석상 동결)을 채우기 위한 값일 뿐 판매
상품이 아니다. 돈 경로(차감 · 환불 · 멱등 · Stripe 웹훅)는 목 Prisma 단위 테스트
(`tests/lib/credits/`, `tests/app/api/webhook/stripe/`)와 `e2e/critical-flows/` 가 맡는다.

## 실행

```bash
npm run test:integration                      # tests/integration 전체
npm run test:integration -- credits.test.ts   # 파일 하나
```

- 통합 모드는 `npm_lifecycle_event === 'test:integration'` 이거나 `VITEST_INTEGRATION=1` 일 때
  켜진다. 이때 setup 파일은 `tests/setup.ts` 대신 `tests/integration/setup.ts` 다.
- DB 주소: `TEST_DATABASE_URL` → 없으면 `DATABASE_URL` → 둘 다 없으면
  `postgresql://test:test@localhost:5432/test`. `.env.local`, `.env` 순으로 읽는다.
  연결 타임아웃은 `TEST_DB_CONNECT_TIMEOUT_MS`(기본 3000ms).
- DB 에 못 붙으면 로컬에선 경고를 남기고 DB 스위트를 건너뛴다. `CI` 가 설정돼 있으면 연결
  실패가 그대로 에러다(조용히 통과하지 않게).

### 테스트 DB 준비

로컬 Postgres 는 `docker compose up db` 로 띄울 수 있다(`docker-compose.yml`, postgres:16).
스키마는 둘 중 하나로 맞춘다.

```bash
# 마이그레이션 적용 (TEST_DATABASE_URL 필요)
bash scripts/setup-test-db.sh        # Windows: .\scripts\setup-test-db.ps1

# 또는 CI 와 같은 방식
DATABASE_URL=$TEST_DATABASE_URL npx prisma db push --accept-data-loss
```

## 헬퍼 (`setup.ts`)

```typescript
import {
  testPrisma, // 테스트 DB 전용 PrismaClient (pg 어댑터)
  checkTestDbConnection, // SELECT 1 — 스위트 시작 전에 await
  connectTestDb,
  disconnectTestDb,
  generateTestUser, // id 가 test_ 로 시작하는 유저 데이터(저장 안 함)
  createTestUserInDb, // 유저 저장 + 정리 대상으로 추적
  createTestUserCredits, // UserCredits 행 (plan 프리셋은 위 '범위 메모' 참고)
  trackTestUser,
  cleanupTestUser, // FK 순서대로 그 유저의 행 삭제
  cleanupAllTestUsers, // 이번 실행에서 추적한 유저 전부 정리
} from './setup'
```

각 DB 스위트는 `checkTestDbConnection()` 결과로 건너뛸지 정하고, `afterEach`/`afterAll` 에서
`cleanupAllTestUsers()` 로 자기가 만든 행만 지운다. 유저 id 가 매번 고유(`test_<시각>_<난수>`)라
병렬 실행에서도 서로 겹치지 않는다. `cleanupTestUser` 는 지금 스키마에 있는 모델만 지운다
(`TarotReading`, `ReferralReward`, `BonusCreditPurchase`, `CounselorChatSession`,
`UserCredits`, `UserInteraction`, `Session`, `Account` → `User`).

## CI

`.github/workflows/pr-checks.yml`(test-matrix 의 `integration`)과
`.github/workflows/deploy-production.yml` 이 postgres:16 서비스 컨테이너를 띄우고
`npx prisma db push --accept-data-loss` 로 스키마를 만든 뒤 `npm run test:integration` 을
돌린다. 별도 시크릿은 필요 없다(서비스 컨테이너 주소를 `TEST_DATABASE_URL` 로 넘긴다).

## 주의

- **운영 DB 로 절대 돌리지 않는다.** 테스트는 행을 만들고 지운다. `TEST_DATABASE_URL` 을
  명시하고, `DATABASE_URL` 이 운영을 가리키는 셸에서는 실행하지 않는다.
- 실패 후 남은 행은 id 접두사로 지운다: `DELETE FROM "User" WHERE id LIKE 'test_%';`
  (FK 가 걸린 자식 행이 있으면 `cleanupTestUser` 와 같은 순서로 먼저 지운다).

## 관련 문서

- [E2E critical flows](../../e2e/critical-flows/README.md)
- [Performance tests](../performance/README.md)
- [Testing & guardrails](../../docs/TESTING_AND_GUARDRAILS.md)
