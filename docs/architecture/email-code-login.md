---
title: 이메일 6자리 코드 로그인 (Email code sign-in)
tags: [architecture, auth, security]
status: living
---

# 이메일 6자리 코드 로그인

인스타그램·스레드·틱톡 인앱 브라우저는 구글 로그인을 막는다(`disallowed_useragent`).
iOS 에서는 링크를 Safari 로 복사해 가야 하는데, 그러면 인앱 브라우저의 localStorage 에
있던 생년월일·보내려던 질문이 사라진다. 이 기능은 **같은 인앱 브라우저 안에서** 이메일 +
6자리 코드로 로그인하게 해, 그 정보가 그대로 남게 한다.

## 켜고 끄기

`isEmailCodeLoginEnabled()` ([`src/lib/auth/emailCode/config.ts`](../../src/lib/auth/emailCode/config.ts))
하나로 판단한다. 아래가 **모두** 있어야 켜진다(기본은 꺼짐).

| env                                  | 뜻                                                       |
| ------------------------------------ | -------------------------------------------------------- |
| `AUTH_EMAIL_CODE=on`                 | 기능 스위치                                              |
| `RESEND_API_KEY`                     | Resend 발송 키                                           |
| `AUTH_EMAIL_FROM`                    | 보내는 사람 `Name <address>` — Resend 에서 인증된 도메인 |
| `AUTH_SECRET` 또는 `NEXTAUTH_SECRET` | 코드·이메일 해시의 HMAC 키(Auth.js 와 같은 비밀키)       |

꺼져 있으면: provider 가 등록되지 않아 `/api/auth/providers` 에 없고 → 로그인 패널에
이메일 UI 가 없으며, `POST /api/auth/email-code/request` 와 `POST /api/auth/callback/email-code`
는 404.

**운영에는 Upstash 가 필요하다.** 이 기능의 모든 한도는 fail-closed(`rateLimitFailClosed()`) —
Upstash 가 없거나 죽으면 인스턴스별 메모리 카운터로 떨어지지 않고 요청을 거절한다(코드 요청은
429, 확인은 `rate_limited`). 로컬 개발(`NODE_ENV=development`)만 예외.

| env (선택)                           | 기본 | 뜻                                        |
| ------------------------------------ | ---- | ----------------------------------------- |
| `AUTH_EMAIL_CODE_MAX_SENDS_PER_HOUR` | 200  | 사이트 전체 코드 메일 발송 상한(시간당)   |
| `AUTH_EMAIL_CODE_MAX_SENDS_PER_DAY`  | 1000 | 사이트 전체 코드 메일 발송 상한(24시간당) |

## 흐름

1. **요청** — `POST /api/auth/email-code/request { email }`
   ([route](../../src/app/api/auth/email-code/request/route.ts), `withApiMiddleware` CSRF + zod).
   - 이메일 정규화(trim·소문자·형식 검사). 형식이 틀리면 422, IP 한도면 429(`rate_limited` —
     계정·이메일과 무관해 열거 통로가 아니고, 숨기면 공유 IP 사용자가 오지 않을 코드를 기다린다),
     그 밖에는 **항상 같은 성공 응답**(계정 유무·이메일/받은편지함/전체 한도·발송 실패와 무관 →
     계정 존재를 캐낼 수 없다). 회원 테이블은 보지 않는다.
   - 한도(`@/lib/rateLimit`, 키는 해시, fail-closed): IP 20/시간 → 같은 이메일 30초 1회 → 같은 이메일
     5/시간 → 같은 받은편지함(+태그·gmail 점 무시) 8/시간 → 사이트 전체 발송 상한(위 env). 걸리면
     보내지 않고 지표 `auth.email_code.request{result=limited_*}`. 전체 상한에 걸리면 추가로
     `auth.email_code.global_cap` + 오류 로그(인스턴스당 10분에 한 번) — 운영자 경보.
   - 코드: `crypto.randomInt` 6자리. DB(`EmailLoginCode`)에는 HMAC-SHA256 해시만, 10분 만료,
     새 코드가 그 이메일의 이전 코드를 지운다.
   - 메일: Resend, 영/한(`enabledLocale()`), 텍스트 + 간단 HTML, 링크·추적 이미지 없음,
     수신자·발신자 헤더 주입 차단, 5초 제한. 실패해도 응답은 같다(로그에는 오류 이름만).
2. **확인** — Auth.js Credentials provider `email-code`
   ([authorize](../../src/lib/auth/emailCode/authorize.ts), 클라이언트는 `signIn('email-code', { redirect: false })`).
   - IP 당 15분 30회 한도 → **같은 이메일 24시간 10회 한도**(새 코드를 받아도 줄지 않는다 —
     코드당 5회 한도는 새 코드마다 다시 시작하므로, 없으면 시간당 5코드 × 5회씩 무한히 맞혀 볼 수 있다).
   - `verifyAndConsumeLoginCode` ([store](../../src/lib/auth/emailCode/store.ts)): 최신 유효 코드의
     `attempts` 를 `updateMany(... attempts < 5)` 로 **원자적으로** 먼저 올리고(서버리스 인스턴스가
     여러 개여도 정확), 상수 시간 비교, 5번 틀리면 그 코드는 소각. 맞으면
     `updateMany(where consumedAt null)` → `count === 1` 일 때만 성공(한 번만 쓰임, 경쟁 안전).
   - 실패 코드(`?code=`): `invalid_code` · `too_many_attempts` · `attempts_exhausted` · `rate_limited` ·
     `signup_limited` · `account_conflict` · `mailbox_in_use`. 마지막 둘은 코드를 맞힌(받은편지함을
     가진) 사람에게만 가므로 계정 유무를 캐는 통로가 아니다.
3. **회원** — [`user.ts`](../../src/lib/auth/emailCode/user.ts)
   - 이메일로 회원을 찾는다. 그 행의 이메일이 **로그인 수단이 증명한** 주소일 때만(= `google` 또는
     `email-code` Account 가 있는 행) 그 회원으로 로그인한다. 카카오만 있는 행(카카오 이메일은
     미검증), 로그인 수단 없는 옛 껍데기 행, passwordHash 만 있는 옛 행은 `account_conflict` 로
     거절(구글 연결 가드와 같은 정책 — 남이 이메일을 써 넣은 행으로 들여보내지 않는다).
     [`PATCH /api/me/email`](../../src/app/api/me/email/route.ts) 은 **비어 있는 이메일만** 채우고
     구글·이메일 코드 계정 행은 건드리지 못하므로, 위 두 계정이 있는 행의 이메일은 사용자가 직접 써
     넣은 값일 수 없다.
   - 없으면 [`createAuthUser`](../../src/lib/auth/createAuthUser.ts) — 구글 신규 가입(어댑터
     `createUser`)과 **같은 함수**(+ 같은 트랜잭션으로 `email-code` Account). 새 계정은 IP 당 하루 10개,
     그리고 **받은편지함당 1개**: `email-code` Account 의 `providerAccountId` 가 받은편지함 키
     (`hashEmail(canonicalMailbox(email))`)이고 `(provider, providerAccountId)` 가 unique 라서,
     `jane+x@`·`j.ane@gmail.com` 같은 변형으로는 새 계정(가입 보너스)이 생기지 않는다(`mailbox_in_use`;
     catch-all 도메인에서는 다른 사람 받은편지함일 수 있어 기존 계정으로 로그인시키지도 않는다).
   - 가입 보너스·추천 연결은 두 경로 모두 기존 lazy 경로 그대로: 첫 크레딧 조회 때
     `initializeUserCredits`(1회), 로그인 직후 `ReferralLinker` → `/api/referral/link`(가입 24시간 이내, 1회).
   - `Account(provider='email-code', type='email', providerAccountId=받은편지함 키)` 행을 하나 둔다 —
     어드민 실회원 집계에 잡히고, 나중 구글 연결 판단과 받은편지함 중복 가입 차단에 쓴다.
   - 남는 한계: 같은 받은편지함으로 **구글 계정 하나 + 이메일 코드 계정 하나**는 생길 수 있다(구글
     이메일 `jane.doe@gmail.com` 과 코드로 쓴 `janedoe@gmail.com` 은 정확히 같은 문자열이 아니라 연결되지
     않는다). 받은편지함당 최대 2개라 파밍은 막히지만 계정이 둘로 나뉠 수 있다.
4. **세션** — JWT 콜백이 구글과 같은 토큰(`id`·`email`·`name`)을 만든다. 성공하면 클라이언트가
   `callbackUrl`(쿼리 포함)로 전체 이동 → 구글 로그인 복귀와 같은 방식으로 대기 중인 질문·생년월일 흐름이 이어진다.

## 구글과의 계정 연결

구글 provider 에 `allowDangerousEmailAccountLinking: true` 를 켜고, 실제 연결은
[`checkGoogleEmailLinking`](../../src/lib/auth/googleEmailLinking.ts)(signIn 콜백)이 좁게 허용한다:
기존 계정의 로그인 수단이 **이메일 코드뿐**이고 구글 프로필 `email_verified === true` 일 때만.
그 밖의 연결 상황(다른 구글 계정, 카카오, 로그인 수단 없는 옛 행)은 예전과 같은
`/auth/signin?error=OAuthAccountNotLinked`.

## UI

[`GoogleLoginPanel`](../../src/components/auth/GoogleLoginPanel.tsx) → [`EmailCodeLogin`](../../src/components/auth/EmailCodeLogin.tsx).
인앱 브라우저(`detectInAppBrowser`)면 이메일이 먼저 펼쳐져 있고 구글 "브라우저로 열기" 안내는 보조,
상단 외부 브라우저 배너 신호는 보내지 않는다. 일반 브라우저는 구글 아래 "Continue with email".
코드 입력은 `autocomplete="one-time-code"`, 6자리면 자동 제출, 재전송은 30초 뒤.

## 데이터

`EmailLoginCode(id, emailHash, codeHash, expiresAt, attempts, consumedAt?, createdAt)` —
추가 전용 마이그레이션 `20261210143000_email_login_code`, 테이블이 없으면 첫 사용 때 만드는
self-heal(`store.ts`) + `scripts/prisma-schema-verify.js`. 원문 이메일·코드는 저장·로그하지 않는다
(로그에는 이메일 해시 앞 12자 태그만).
