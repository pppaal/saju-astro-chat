-- 신년 리포트(2027 丁未 · Fire Goat) — 1회 유료 장문 리포트 저장(추가 전용 새 테이블).
-- 한 행 = 한 번의 구매 시도(pending → generating → completed | failed). 실패 행은 환불 후
-- idempotencyKey 를 NULL 로 비운다(같은 키의 재시도가 새 행으로 시작). birthSnapshot 은 다시
-- 보여주기·계산에 필요한 출생 값만 — 이름·도시 이름 없음.
-- IF NOT EXISTS / DO 블록 — phantom-apply 재실행 안전(레포 마이그레이션 관례). 같은 DDL 이
-- scripts/prisma-schema-verify.js 와 src/lib/destiny/yearReport/store.ts self-heal 에도 있다.

-- CreateTable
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

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "YearReport_idempotencyKey_key" ON "YearReport"("idempotencyKey");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "YearReport_userId_year_inputHash_idx" ON "YearReport"("userId", "year", "inputHash");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "YearReport_createdAt_idx" ON "YearReport"("createdAt");

-- 입력 잠금 — 한 사용자·한 해·한 출생 입력의 살아 있는(pending|generating|completed) 행은 하나.
-- 다른 탭·다른 멱등 키로 같은 입력을 동시에 사도 두 번째 행 생성이 unique 충돌(P2002)로 막혀
-- 차감되지 않는다. failed 행은 빠진다(실패 뒤 재구매 가능). Prisma 스키마로 적을 수 없는 부분
-- 인덱스라 여기와 self-heal(store.ts YEAR_REPORT_ACTIVE_INPUT_INDEX_DDL) · schema-verify 에만 있다.
CREATE UNIQUE INDEX IF NOT EXISTS "YearReport_active_input_key" ON "YearReport"("userId", "year", "inputHash") WHERE "status" IN ('pending', 'generating', 'completed');

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "YearReport" ADD CONSTRAINT "YearReport_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
