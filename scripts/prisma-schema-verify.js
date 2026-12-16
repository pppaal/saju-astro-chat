/**
 * Schema verification — prisma migrate deploy 후 critical 컬럼이 실제로
 * 존재하는지 확인. 없으면 SQL 을 직접 실행해 자동 복구.
 *
 * 배경: _prisma_migrations 에 finished_at 만 set 된 채 실제 SQL 은
 * 적용 안 된 "phantom apply" 케이스가 production 에서 종종 관찰됨
 * (legal_consent migration 이 그 사례 — Sentry 에 매 요청 P2022 로그).
 * Prisma migrate deploy 는 _prisma_migrations 만 보고 "applied" 라
 * 판단해서 재실행 안 함 → phantom 상태 영영 안 풀림.
 *
 * 이 스크립트는 우리 마이그레이션이 모두 IF NOT EXISTS 패턴이라는
 * 점을 활용해, 알려진 critical 컬럼 목록을 직접 ALTER TABLE 로
 * 재시도. 이미 있으면 no-op, 없으면 추가. 안전.
 *
 * vercel-build 에서 `prisma migrate deploy` 직후 1회 실행.
 */

const { Client } = require('pg')

function buildDirectUrl() {
  const u = process.env.DATABASE_URL
  if (!u) throw new Error('DATABASE_URL not set')
  // pooler :6543 (transaction mode) → :5432 (session mode, DDL OK)
  return u
    .replace(':6543/', ':5432/')
    .replace(/[?&]pgbouncer=true/, '')
    .replace(/[?&]$/, '')
}

// :5432 session-mode 직결을 우선 시도하되 실패하면 원본 URL(pooler :6543)로
// 폴백한다. Supabase 일부 환경은 IPv4 로 :5432 직결이 막혀 connect 자체가
// 실패하는데, 그러면 이 스크립트가 아래 catch → exit 0 으로 조용히 죽어
// 자동복구가 영영 안 돈다(phantom 테이블 누적의 실제 원인으로 의심). 단순
// CREATE TABLE/INDEX/DO 블록은 pooler transaction mode 에서도 정상 실행되므로
// 폴백이 안전하다.
async function connect() {
  const candidates = []
  try {
    candidates.push(buildDirectUrl())
  } catch {
    // DATABASE_URL 미설정 — candidates 가 비면 아래서 throw.
  }
  if (process.env.DATABASE_URL) candidates.push(process.env.DATABASE_URL)
  let lastErr = null
  for (const connectionString of candidates) {
    const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } })
    try {
      await client.connect()
      return client
    } catch (e) {
      lastErr = e
      console.error(
        `[schema-verify] connect 실패 (${connectionString.replace(/:[^:@/]+@/, ':***@')}): ${e.message}`
      )
      try {
        await client.end()
      } catch {
        /* noop */
      }
    }
  }
  throw lastErr ?? new Error('DATABASE_URL not set')
}

// 통째 missing 테이블 — phantom apply 로 CREATE TABLE 자체가 안 된 케이스.
// 각 항목: { table, migration, createSql: 전체 SQL 문 (idempotent IF NOT EXISTS) }
const REQUIRED_TABLES = [
  {
    table: 'CalendarBuildCache',
    migration: '20260528120000_add_calendar_build_cache',
    createSql: `
      CREATE TABLE IF NOT EXISTS "CalendarBuildCache" (
        "id" TEXT NOT NULL,
        "birthKey" TEXT NOT NULL,
        "monthKey" TEXT NOT NULL,
        "data" JSONB NOT NULL,
        "builtAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "CalendarBuildCache_pkey" PRIMARY KEY ("id")
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "CalendarBuildCache_birthKey_monthKey_key"
        ON "CalendarBuildCache"("birthKey", "monthKey");
      CREATE INDEX IF NOT EXISTS "CalendarBuildCache_builtAt_idx"
        ON "CalendarBuildCache"("builtAt");
    `,
  },
  {
    table: 'RequestIdempotencyLog',
    migration: '20260528120300_add_request_idempotency_log',
    createSql: `
      CREATE TABLE IF NOT EXISTS "RequestIdempotencyLog" (
        "scopedKey" TEXT NOT NULL,
        "expiresAt" TIMESTAMP(3) NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "RequestIdempotencyLog_pkey" PRIMARY KEY ("scopedKey")
      );
      CREATE INDEX IF NOT EXISTS "RequestIdempotencyLog_expiresAt_idx"
        ON "RequestIdempotencyLog" ("expiresAt");
    `,
  },
  {
    // Decision Tracker. phantom-apply 로 prod 누락 관찰됨 (2026-05-30).
    table: 'UserDecision',
    migration: '20260501_add_user_decision',
    createSql: `
      CREATE TABLE IF NOT EXISTS "UserDecision" (
        "id" TEXT NOT NULL,
        "userId" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,
        "decisionType" TEXT NOT NULL,
        "context" TEXT NOT NULL,
        "recommendedAction" TEXT,
        "tookAction" BOOLEAN,
        "decidedAt" TIMESTAMP(3),
        "reviewAt" TIMESTAMP(3),
        "outcome" TEXT,
        "outcomeNote" TEXT,
        "evaluatedAt" TIMESTAMP(3),
        "signalAtDecision" JSONB,
        CONSTRAINT "UserDecision_pkey" PRIMARY KEY ("id")
      );
      CREATE INDEX IF NOT EXISTS "UserDecision_userId_createdAt_idx"
        ON "UserDecision"("userId", "createdAt");
      CREATE INDEX IF NOT EXISTS "UserDecision_userId_outcome_idx"
        ON "UserDecision"("userId", "outcome");
      DO $$ BEGIN
        ALTER TABLE "UserDecision" ADD CONSTRAINT "UserDecision_userId_fkey"
          FOREIGN KEY ("userId") REFERENCES "User"("id")
          ON DELETE CASCADE ON UPDATE CASCADE;
      EXCEPTION WHEN duplicate_object THEN null; END $$;
    `,
  },
  {
    // Stripe webhook out-of-order 방어 테이블. phantom-apply 로 prod 누락 관찰됨.
    table: 'PendingCreditRevocation',
    migration: '20260528120223_add_pending_credit_revocation',
    createSql: `
      CREATE TABLE IF NOT EXISTS "PendingCreditRevocation" (
        "id" TEXT NOT NULL,
        "stripePaymentIntentId" TEXT NOT NULL,
        "refundAmountCents" INTEGER,
        "currency" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "expiresAt" TIMESTAMP(3) NOT NULL,
        CONSTRAINT "PendingCreditRevocation_pkey" PRIMARY KEY ("id")
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "PendingCreditRevocation_stripePaymentIntentId_key"
        ON "PendingCreditRevocation" ("stripePaymentIntentId");
      CREATE INDEX IF NOT EXISTS "PendingCreditRevocation_expiresAt_idx"
        ON "PendingCreditRevocation" ("expiresAt");
    `,
  },
  {
    // 본명 차트 영구 캐시. phantom-apply 로 prod 누락 관찰됨.
    table: 'NatalContextCache',
    migration: '20260529100000_add_natal_context_cache',
    createSql: `
      CREATE TABLE IF NOT EXISTS "NatalContextCache" (
        "id" TEXT NOT NULL,
        "birthKey" TEXT NOT NULL,
        "engineSignature" TEXT NOT NULL,
        "data" JSONB NOT NULL,
        "builtAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "NatalContextCache_pkey" PRIMARY KEY ("id")
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "NatalContextCache_birthKey_key"
        ON "NatalContextCache"("birthKey");
      CREATE INDEX IF NOT EXISTS "NatalContextCache_builtAt_idx"
        ON "NatalContextCache"("builtAt");
      CREATE INDEX IF NOT EXISTS "NatalContextCache_engineSignature_idx"
        ON "NatalContextCache"("engineSignature");
    `,
  },
  {
    // 방문 스트릭("N일째 확인 중" 칩의 서버 영속본). prod 에서 phantom-apply 로
    // CREATE TABLE 이 누락돼 로그인 사용자가 /calendar 열 때마다 /api/me/streak
    // 이 P2021("table VisitStreak does not exist")로 죽었다(관찰 2026-07-21).
    // FK 는 ADD CONSTRAINT 가 idempotent 하지 않아 DO 블록(duplicate_object 무시)으로.
    table: 'VisitStreak',
    migration: '20260704000000_visit_streak',
    createSql: `
      CREATE TABLE IF NOT EXISTS "VisitStreak" (
        "userId" TEXT NOT NULL,
        "last" TEXT NOT NULL,
        "count" INTEGER NOT NULL DEFAULT 1,
        "longest" INTEGER NOT NULL DEFAULT 1,
        "updatedAt" TIMESTAMP(3) NOT NULL,
        CONSTRAINT "VisitStreak_pkey" PRIMARY KEY ("userId")
      );
      DO $$ BEGIN
        ALTER TABLE "VisitStreak" ADD CONSTRAINT "VisitStreak_userId_fkey"
          FOREIGN KEY ("userId") REFERENCES "User"("id")
          ON DELETE CASCADE ON UPDATE CASCADE;
      EXCEPTION WHEN duplicate_object THEN null; END $$;
    `,
  },
  {
    // 크레딧 감사 테이블. prod (Supabase) 에서 phantom-apply 로 CREATE TABLE
    // 이 누락됐다 — 매 결제마다 addBonusCredits → creditTransaction.create 가
    // "table does not exist" 로 죽어 트랜잭션 전체 롤백("결제 됐는데 크레딧 0
    // + 영수증 메일 안 감"). enum 두 개는 Postgres 에 `CREATE TYPE IF NOT
    // EXISTS` 가 없어 DO 블록(duplicate_object 무시)으로, FK 도 ADD CONSTRAINT
    // 가 idempotent 하지 않아 DO 블록으로 감싼다. 전부 재실행 안전.
    table: 'CreditTransaction',
    migration: '20260529000000_add_credit_transaction',
    createSql: `
      DO $$ BEGIN
        CREATE TYPE "CreditTxnType" AS ENUM (
          'GRANT', 'CONSUME', 'REFUND', 'EXPIRE', 'REVOKE', 'SIGNUP_BONUS'
        );
      EXCEPTION WHEN duplicate_object THEN null; END $$;

      DO $$ BEGIN
        CREATE TYPE "CreditPool" AS ENUM (
          'BONUS', 'MONTHLY', 'COMPATIBILITY', 'FOLLOWUP'
        );
      EXCEPTION WHEN duplicate_object THEN null; END $$;

      CREATE TABLE IF NOT EXISTS "CreditTransaction" (
        "id"        TEXT NOT NULL,
        "userId"    TEXT NOT NULL,
        "type"      "CreditTxnType" NOT NULL,
        "pool"      "CreditPool" NOT NULL,
        "amount"    INTEGER NOT NULL,
        "reason"    TEXT NOT NULL,
        "sourceRef" TEXT,
        "metadata"  JSONB,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "CreditTransaction_pkey" PRIMARY KEY ("id")
      );

      DO $$ BEGIN
        ALTER TABLE "CreditTransaction"
          ADD CONSTRAINT "CreditTransaction_userId_fkey"
          FOREIGN KEY ("userId") REFERENCES "User"("id")
          ON DELETE CASCADE ON UPDATE CASCADE;
      EXCEPTION WHEN duplicate_object THEN null; END $$;

      CREATE INDEX IF NOT EXISTS "CreditTransaction_userId_createdAt_idx"
        ON "CreditTransaction" ("userId", "createdAt" DESC);
      CREATE INDEX IF NOT EXISTS "CreditTransaction_sourceRef_idx"
        ON "CreditTransaction" ("sourceRef");
      CREATE INDEX IF NOT EXISTS "CreditTransaction_type_createdAt_idx"
        ON "CreditTransaction" ("type", "createdAt");
    `,
  },
  {
    // 익명 방문 로그. phantom-apply 로 prod 누락 시 '방문자' 탭이 500.
    table: 'PageView',
    migration: '20260611000000_add_pageview',
    createSql: `
      CREATE TABLE IF NOT EXISTS "PageView" (
        "id" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "visitorId" TEXT NOT NULL,
        "path" TEXT NOT NULL,
        "referrerHost" TEXT,
        "isLoggedIn" BOOLEAN NOT NULL DEFAULT false,
        "userId" TEXT,
        "country" TEXT,
        "device" TEXT,
        "utmSource" TEXT,
        "utmMedium" TEXT,
        "utmCampaign" TEXT,
        "inApp" TEXT,
        CONSTRAINT "PageView_pkey" PRIMARY KEY ("id")
      );
      CREATE INDEX IF NOT EXISTS "PageView_createdAt_idx" ON "PageView"("createdAt");
      CREATE INDEX IF NOT EXISTS "PageView_visitorId_createdAt_idx"
        ON "PageView"("visitorId", "createdAt");
      CREATE INDEX IF NOT EXISTS "PageView_isLoggedIn_createdAt_idx"
        ON "PageView"("isLoggedIn", "createdAt");
      CREATE INDEX IF NOT EXISTS "PageView_path_createdAt_idx"
        ON "PageView"("path", "createdAt");
    `,
  },
  {
    // 결제 길목·무료 퍼널 이벤트 로그. phantom-apply 로 빠지면 어드민 무료 퍼널 화면
    // (funnelEventStore.ts loadFunnelEventDaily)이 런타임 self-heal 로 만들지만, 공개 비콘
    // /api/track/event 는 DDL 없이 건너뛰므로 빌드타임에 먼저 맞춰 둔다.
    table: 'FunnelEvent',
    migration: '20261210114000_funnel_event',
    createSql: `
      CREATE TABLE IF NOT EXISTS "FunnelEvent" (
        "id" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "type" TEXT NOT NULL,
        "visitorId" TEXT,
        "userId" TEXT,
        "path" TEXT,
        "source" TEXT,
        "meta" JSONB,
        CONSTRAINT "FunnelEvent_pkey" PRIMARY KEY ("id")
      );
      CREATE INDEX IF NOT EXISTS "FunnelEvent_createdAt_idx" ON "FunnelEvent"("createdAt");
      CREATE INDEX IF NOT EXISTS "FunnelEvent_type_createdAt_idx"
        ON "FunnelEvent"("type", "createdAt");
    `,
  },
  {
    // 신년 리포트(2027, 1회 유료). phantom-apply 로 빠지면 /api/year-report 가 P2021 로 죽는다 —
    // 라우트 쪽 self-heal(src/lib/destiny/yearReport/store.ts)과 같은 DDL.
    table: 'YearReport',
    migration: '20261210120000_year_report',
    createSql: `
      CREATE TABLE IF NOT EXISTS "YearReport" (
        "id" TEXT NOT NULL,
        "userId" TEXT NOT NULL,
        "year" INTEGER NOT NULL,
        "inputHash" TEXT NOT NULL,
        "locale" TEXT NOT NULL DEFAULT 'en',
        "birthSnapshot" JSONB NOT NULL,
        "content" TEXT NOT NULL DEFAULT '',
        "status" TEXT NOT NULL DEFAULT 'pending',
        "chargedCredits" INTEGER NOT NULL DEFAULT 0,
        "failReason" TEXT,
        "idempotencyKey" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "completedAt" TIMESTAMP(3),
        "refundedAt" TIMESTAMP(3),
        CONSTRAINT "YearReport_pkey" PRIMARY KEY ("id")
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "YearReport_idempotencyKey_key"
        ON "YearReport"("idempotencyKey");
      CREATE INDEX IF NOT EXISTS "YearReport_userId_year_inputHash_idx"
        ON "YearReport"("userId", "year", "inputHash");
      CREATE INDEX IF NOT EXISTS "YearReport_createdAt_idx" ON "YearReport"("createdAt");
      CREATE UNIQUE INDEX IF NOT EXISTS "YearReport_active_input_key"
        ON "YearReport"("userId", "year", "inputHash")
        WHERE "status" IN ('pending', 'generating', 'completed');
      DO $$ BEGIN
        ALTER TABLE "YearReport" ADD CONSTRAINT "YearReport_userId_fkey"
          FOREIGN KEY ("userId") REFERENCES "User"("id")
          ON DELETE CASCADE ON UPDATE CASCADE;
      EXCEPTION WHEN duplicate_object THEN null; END $$;
    `,
  },
  {
    // 이메일 6자리 코드 로그인(AUTH_EMAIL_CODE=on 일 때만 사용). phantom-apply 로 빠지면
    // 코드 요청/확인이 P2021 로 죽는다 — 앱 쪽(src/lib/auth/emailCode/store.ts)도 같은 DDL 로 self-heal.
    table: 'EmailLoginCode',
    migration: '20261210143000_email_login_code',
    createSql: `
      CREATE TABLE IF NOT EXISTS "EmailLoginCode" (
        "id" TEXT NOT NULL,
        "emailHash" TEXT NOT NULL,
        "codeHash" TEXT NOT NULL,
        "expiresAt" TIMESTAMP(3) NOT NULL,
        "attempts" INTEGER NOT NULL DEFAULT 0,
        "consumedAt" TIMESTAMP(3),
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "EmailLoginCode_pkey" PRIMARY KEY ("id")
      );
      CREATE INDEX IF NOT EXISTS "EmailLoginCode_emailHash_idx" ON "EmailLoginCode"("emailHash");
      CREATE INDEX IF NOT EXISTS "EmailLoginCode_expiresAt_idx" ON "EmailLoginCode"("expiresAt");
    `,
  },
]

// 각 항목: { table, columns: [{ name, ddl, postSql? }] } — DDL 은 ALTER TABLE
// 뒤 붙는 ADD COLUMN 조각. IF NOT EXISTS 필수. postSql 은 컬럼이 새로 추가됐을
// 때만 실행 (backfill + 보조 인덱스 등). 이미 있던 컬럼이면 ddl·postSql 둘 다
// 스킵 — 운영 데이터 덮어쓰기 방지.
const REQUIRED_SCHEMA = [
  {
    table: 'UserSettings',
    migration: '20260527000000_add_legal_consent',
    columns: [
      // referralCode 는 split_user_profile_settings(2026-02-08) 가 만든 컬럼인데,
      // 그 migration 이 phantom-apply 되면 referral 코드 발급/조회가 P2022 로 죽는다
      // (prod Sentry: prisma.userSettings.upsert → "column (not available) does not
      // exist", /api/me referral stats 매 요청 500). 컬럼 + 스키마의 @unique·@@index
      // 둘 다 재생성해 복구. (옛 PR #1010 이 stale 해서 fresh 재적용.)
      {
        name: 'referralCode',
        ddl: `ADD COLUMN IF NOT EXISTS "referralCode" TEXT`,
        postSql: `
          CREATE UNIQUE INDEX IF NOT EXISTS "UserSettings_referralCode_key"
            ON "UserSettings"("referralCode");
          CREATE INDEX IF NOT EXISTS "UserSettings_referralCode_idx"
            ON "UserSettings"("referralCode");
        `,
      },
      { name: 'legalAcceptedAt', ddl: `ADD COLUMN IF NOT EXISTS "legalAcceptedAt" TIMESTAMP(3)` },
      {
        name: 'legalAcceptedVersion',
        ddl: `ADD COLUMN IF NOT EXISTS "legalAcceptedVersion" TEXT`,
      },
      { name: 'ageConfirmedAt', ddl: `ADD COLUMN IF NOT EXISTS "ageConfirmedAt" TIMESTAMP(3)` },
    ],
  },
  {
    table: 'TarotReading',
    migration: '20260528000000_tarot_clarifier_and_followup',
    columns: [
      { name: 'clarifierCard', ddl: `ADD COLUMN IF NOT EXISTS "clarifierCard" JSONB` },
      { name: 'followupTurns', ddl: `ADD COLUMN IF NOT EXISTS "followupTurns" JSONB` },
      // 아래 컬럼들은 20260130 마이그레이션이 "CREATE TABLE IF NOT EXISTS" 로만
      // 정의 → _init 으로 이미 만들어진 prod 테이블엔 실제로 추가가 안 돼(no-op),
      // 저장 INSERT 가 P2022 ("column does not exist") 로 죽던 원인. 모두 nullable
      // 또는 DEFAULT 가 있어 기존 행에도 안전하게 ADD COLUMN 가능.
      { name: 'overallMessage', ddl: `ADD COLUMN IF NOT EXISTS "overallMessage" TEXT` },
      { name: 'cardInsights', ddl: `ADD COLUMN IF NOT EXISTS "cardInsights" JSONB` },
      { name: 'guidance', ddl: `ADD COLUMN IF NOT EXISTS "guidance" TEXT` },
      { name: 'affirmation', ddl: `ADD COLUMN IF NOT EXISTS "affirmation" TEXT` },
      {
        name: 'source',
        ddl: `ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'standalone'`,
      },
      { name: 'counselorSessionId', ddl: `ADD COLUMN IF NOT EXISTS "counselorSessionId" TEXT` },
      {
        name: 'isSharedReading',
        ddl: `ADD COLUMN IF NOT EXISTS "isSharedReading" BOOLEAN NOT NULL DEFAULT false`,
      },
      { name: 'sharedWithUserId', ddl: `ADD COLUMN IF NOT EXISTS "sharedWithUserId" TEXT` },
      { name: 'matchConnectionId', ddl: `ADD COLUMN IF NOT EXISTS "matchConnectionId" TEXT` },
      { name: 'paidByUserId', ddl: `ADD COLUMN IF NOT EXISTS "paidByUserId" TEXT` },
      { name: 'locale', ddl: `ADD COLUMN IF NOT EXISTS "locale" TEXT NOT NULL DEFAULT 'ko'` },
    ],
  },
  {
    // 출생지 좌표(진태양시·하우스 보정용). 20260604 마이그레이션이 prod 에서
    // phantom-apply 돼 latitude/longitude 가 실제로는 누락 → /api/me/profile 의
    // findUnique(select profile.latitude/longitude) 가 "column does not exist"
    // (PrismaClientKnownRequestError) 로 죽어 프로필 조회·저장이 전부 실패했다.
    // tzId 는 오래전부터 있었지만 같은 select 에 포함돼 함께 가드(idempotent).
    table: 'UserProfile',
    migration: '20260604000000_add_userprofile_coords',
    columns: [
      { name: 'latitude', ddl: `ADD COLUMN IF NOT EXISTS "latitude" DOUBLE PRECISION` },
      { name: 'longitude', ddl: `ADD COLUMN IF NOT EXISTS "longitude" DOUBLE PRECISION` },
      { name: 'tzId', ddl: `ADD COLUMN IF NOT EXISTS "tzId" TEXT` },
      // 20260709 마이그레이션(birth_time_unknown_flag)이 prod 에서 phantom-apply
      // 돼 PATCH /api/me/profile 의 userProfile.upsert 가 P2022 ("column
      // birthTimeUnknown does not exist") 로 죽던 원인 (2026-07-11 Sentry).
      // DEFAULT 백필 금지 — NULL 이어야 레거시 행이 '00:00'=미상 휴리스틱으로
      // 폴백한다 (마이그레이션 SQL 의 주석 참조).
      { name: 'birthTimeUnknown', ddl: `ADD COLUMN IF NOT EXISTS "birthTimeUnknown" BOOLEAN` },
    ],
  },
  {
    // UserProfile.birthTimeUnknown 과 같은 마이그레이션의 쌍둥이 컬럼 —
    // 같은 phantom-apply 로 궁합 SavedPerson 저장/조회가 P2022 로 죽는 것 방지.
    table: 'SavedPerson',
    migration: '20260709000000_birth_time_unknown_flag',
    columns: [
      { name: 'birthTimeUnknown', ddl: `ADD COLUMN IF NOT EXISTS "birthTimeUnknown" BOOLEAN` },
    ],
  },
  {
    // 방문 출처(UTM 3개 + 인앱 표시). phantom-apply 로 빠지면 방문 기록이 컬럼 없는
    // INSERT 로 떨어지고(/api/track/visit 는 옛 컬럼만으로 재시도) 출처 집계가 비게 된다.
    table: 'PageView',
    migration: '20261210071500_pageview_utm_inapp',
    columns: [
      { name: 'utmSource', ddl: `ADD COLUMN IF NOT EXISTS "utmSource" TEXT` },
      { name: 'utmMedium', ddl: `ADD COLUMN IF NOT EXISTS "utmMedium" TEXT` },
      { name: 'utmCampaign', ddl: `ADD COLUMN IF NOT EXISTS "utmCampaign" TEXT` },
      { name: 'inApp', ddl: `ADD COLUMN IF NOT EXISTS "inApp" TEXT` },
    ],
  },
  {
    table: 'BonusCreditPurchase',
    migration: '20260528123217_add_bonus_credit_acknowledged_at',
    columns: [
      {
        name: 'acknowledgedAt',
        ddl: `ADD COLUMN IF NOT EXISTS "acknowledgedAt" TIMESTAMP(3)`,
        // backfill: 기존 row 는 "이미 본 것" 처리. 안 그러면 모든 기존 사용자에게
        // "보너스 받았어요" 모달이 한꺼번에 뜬다.
        postSql: `
          UPDATE "BonusCreditPurchase"
          SET "acknowledgedAt" = "createdAt"
          WHERE "acknowledgedAt" IS NULL;
          CREATE INDEX IF NOT EXISTS "BonusCreditPurchase_userId_acknowledgedAt_idx"
            ON "BonusCreditPurchase" ("userId", "acknowledgedAt");
        `,
      },
    ],
  },
]

// 3) 테이블은 있는데 빠진 인덱스 — 돈 잠금이 걸린 부분 unique 인덱스는 schema.prisma 로 못 적어
//    (Prisma 가 부분 인덱스를 모른다) `prisma db push` 로 만든 DB 나 손으로 만든 테이블에는 없다.
//    테이블이 있으면 매번 확인한다. 있으면 DDL 을 보내지 않는다 — IF NOT EXISTS 라도 CREATE INDEX 는
//    확인 전에 테이블 ShareLock 을 기다려, 열린 트랜잭션 하나가 빌드와 앱의 YearReport 쓰기를 함께 세운다.
//    없을 때만 lock_timeout · statement_timeout 을 건 한 트랜잭션으로 만든다. 실패해도(잠금 대기 초과 ·
//    이미 중복 행) 빌드는 막지 않고 경고만.
const REQUIRED_INDEXES = [
  {
    // 신년 리포트 입력 잠금 — 다른 탭·다른 멱등 키로 같은 출생 입력을 동시에 사도 한 번만 차감.
    // src/lib/destiny/yearReport/store.ts 의 YEAR_REPORT_ACTIVE_INPUT_INDEX_DDL 과 같은 DDL.
    table: 'YearReport',
    index: 'YearReport_active_input_key',
    sql: `CREATE UNIQUE INDEX IF NOT EXISTS "YearReport_active_input_key"
      ON "YearReport"("userId", "year", "inputHash")
      WHERE "status" IN ('pending', 'generating', 'completed')`,
  },
]

async function tableExists(client, table) {
  const res = await client.query(
    `SELECT 1
     FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_name = $1
     LIMIT 1`,
    [table]
  )
  return res.rowCount > 0
}

async function indexExists(client, index) {
  const res = await client.query(
    `SELECT 1
     FROM pg_indexes
     WHERE schemaname = 'public'
       AND indexname = $1
     LIMIT 1`,
    [index]
  )
  return res.rowCount > 0
}

/**
 * 인덱스 DDL 한 번 — 한 쿼리 문자열 안의 한 트랜잭션(SET LOCAL 은 그 트랜잭션에만 걸린다). :6543
 * transaction-mode pooler 로 붙었을 때 SET 과 DDL 이 다른 백엔드로 갈 수 없게 문장을 나누지 않는다.
 */
function guardedIndexSql(sql) {
  return `BEGIN; SET LOCAL lock_timeout = '5s'; SET LOCAL statement_timeout = '60s'; ${sql}; COMMIT;`
}

async function columnExists(client, table, column) {
  const res = await client.query(
    `SELECT 1
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = $1
       AND column_name = $2
     LIMIT 1`,
    [table, column]
  )
  return res.rowCount > 0
}

async function main() {
  const client = await connect()
  try {
    let totalFixed = 0

    // 1) 통째 missing 테이블 검증·생성 — phantom apply 가 CREATE TABLE 자체를 막은 케이스.
    for (const entry of REQUIRED_TABLES) {
      const exists = await tableExists(client, entry.table)
      if (exists) {
        console.log(`[schema-verify] ${entry.table}: table present`)
        continue
      }
      console.log(
        `[schema-verify] ${entry.table}: table MISSING (migration ${entry.migration} phantom-applied)`
      )
      console.log(`  - executing CREATE TABLE + indexes`)
      await client.query(entry.createSql)
      totalFixed += 1
    }

    // 2) 컬럼-레벨 검증·추가 — ALTER TABLE ADD COLUMN phantom-applied.
    for (const entry of REQUIRED_SCHEMA) {
      const missing = []
      for (const col of entry.columns) {
        const exists = await columnExists(client, entry.table, col.name)
        if (!exists) missing.push(col)
      }
      if (missing.length === 0) {
        console.log(`[schema-verify] ${entry.table}: all ${entry.columns.length} columns present`)
        continue
      }
      console.log(
        `[schema-verify] ${entry.table}: ${missing.length} missing columns (migration ${entry.migration} may be phantom-applied)`
      )
      for (const col of missing) {
        const sql = `ALTER TABLE "${entry.table}" ${col.ddl}`
        console.log(`  - executing: ${sql}`)
        await client.query(sql)
        if (col.postSql) {
          console.log(`  - executing postSql for ${col.name} (backfill / indexes)`)
          await client.query(col.postSql)
        }
        totalFixed += 1
      }
    }
    // 3) 필수 인덱스(테이블이 있을 때만) — 있으면 잠금 없이 넘어가고, 없을 때만 시간 제한을 걸어 만든다.
    for (const entry of REQUIRED_INDEXES) {
      if (!(await tableExists(client, entry.table))) continue
      try {
        if (await indexExists(client, entry.index)) {
          console.log(`[schema-verify] ${entry.table}: index ${entry.index} present`)
          continue
        }
        await client.query(guardedIndexSql(entry.sql))
        console.log(`[schema-verify] ${entry.table}: index ${entry.index} created`)
      } catch (e) {
        await client.query('ROLLBACK').catch(() => {})
        console.warn(
          `[schema-verify] ${entry.table}: could not ensure index ${entry.index}: ${e.message}`
        )
      }
    }

    if (totalFixed === 0) {
      console.log('[schema-verify] all critical columns present — no-op')
    } else {
      console.log(`[schema-verify] fixed ${totalFixed} missing columns`)
    }
  } finally {
    await client.end()
  }
}

main().catch((e) => {
  console.error('[schema-verify] failed:', e.message)
  // 빌드 막지 않음 — application 자체 P2022 fallback 으로 사용자 진입은 가능.
  process.exit(0)
})
