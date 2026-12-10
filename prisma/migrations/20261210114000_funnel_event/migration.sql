-- 결제 길목·무료 퍼널 이벤트 로그 — FunnelEvent (추가 전용, 기존 테이블 변경 없음).
-- type: login_prompt_shown | inapp_google_blocked | credits_depleted_shown | starter_offer_shown
--       | starter_offer_clicked | checkout_started | checkout_returned_success
--       + 무료 퍼널 비콘 이벤트('compat_free.counselor_cta' 등, src/lib/metrics/trackFunnel.ts).
-- 개인정보 없음: 사람은 userId 또는 일별 회전 익명 해시(visitorId), path 는 pathname 만,
-- source·meta 는 고정 라벨만. FK 없음(경량 로그 — PageView 와 같은 방식).
-- IF NOT EXISTS — phantom-apply 재실행 안전(레포 마이그레이션 관례). 같은 DDL 이
-- scripts/prisma-schema-verify.js 와 src/lib/funnel/funnelEventStore.ts self-heal 에도 있다.

-- CreateTable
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

-- CreateIndex
CREATE INDEX IF NOT EXISTS "FunnelEvent_createdAt_idx" ON "FunnelEvent"("createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "FunnelEvent_type_createdAt_idx" ON "FunnelEvent"("type", "createdAt");
