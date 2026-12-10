-- 방문 출처 — PageView 에 링크 꼬리표(UTM) 3개 + 소셜 앱 인앱 브라우저 표시.
-- utm* 는 허용 문자만 남긴 최대 64자 라벨(src/lib/analytics/utm.ts), inApp 은
-- instagram | threads | facebook | none (UA 토큰). 모두 nullable — 기존 행은 null(기록 전).
-- 쿠키·개인정보 없음(visitorId 는 기존과 같은 일별 회전 해시).
-- IF NOT EXISTS — phantom-apply 재실행 안전(레포 마이그레이션 관례). 같은 DDL 이
-- scripts/prisma-schema-verify.js 와 /api/admin/visitors self-heal 에도 있다.

-- AlterTable
ALTER TABLE "PageView" ADD COLUMN IF NOT EXISTS "utmSource" TEXT;
ALTER TABLE "PageView" ADD COLUMN IF NOT EXISTS "utmMedium" TEXT;
ALTER TABLE "PageView" ADD COLUMN IF NOT EXISTS "utmCampaign" TEXT;
ALTER TABLE "PageView" ADD COLUMN IF NOT EXISTS "inApp" TEXT;
