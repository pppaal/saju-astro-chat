-- 이메일 6자리 코드 로그인 — AUTH_EMAIL_CODE=on 일 때만 쓰인다(src/lib/auth/emailCode).
-- 원문 이메일·코드는 저장하지 않는다. emailHash/codeHash 는 서버 비밀키 HMAC-SHA256.
-- attempts 는 시도 횟수(비교 전에 원자적으로 +1, 5회면 소각), consumedAt 은 1회 사용 완료 시각.
-- 새 테이블만 추가(additive). IF NOT EXISTS — phantom-apply 재실행 안전(레포 마이그레이션 관례).
-- 같은 DDL 이 scripts/prisma-schema-verify.js 와 src/lib/auth/emailCode/store.ts self-heal 에도 있다.

-- CreateTable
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

-- CreateIndex
CREATE INDEX IF NOT EXISTS "EmailLoginCode_emailHash_idx" ON "EmailLoginCode"("emailHash");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "EmailLoginCode_expiresAt_idx" ON "EmailLoginCode"("expiresAt");
