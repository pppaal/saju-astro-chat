import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const repoRoot = path.resolve(__dirname, '..')

const apiRoot = path.join(repoRoot, 'src', 'app', 'api')
const docsDir = path.join(repoRoot, 'docs')
const reportPath = path.join(docsDir, 'API_AUDIT_REPORT.md')

const routeExts = new Set(['.ts', '.tsx', '.js', '.mjs'])
const ignoredRoutes = new Set()

// --check: 사유 없는 플래그나 낡은 예외가 있으면 비-0 종료. --dry: 리포트 파일을 쓰지 않는다.
// (tests/scripts/auditApiRoutes.test.ts 가 `--check --dry` 로 돌린다.)
const args = new Set(process.argv.slice(2))
const CHECK = args.has('--check')
const DRY = args.has('--dry')

/**
 * 손검사(D29, 2026-11)로 의도/안전이 확인된 정적 플래그 — 라우트 · 플래그별 사유.
 * 정적 스캔은 패턴만 보므로 오탐/의도된 예외가 남는다. 여기 사유가 있는 플래그는 리포트에
 * 사유와 함께 찍히고, 없으면 UNDOCUMENTED 로 찍힌다(--check 실패). 라우트가 사라지거나 더는
 * 그 플래그에 걸리지 않으면 '낡은 예외'로 실패하니, 고친 라우트의 항목은 지운다.
 * 키: missingMiddleware · missingValidation · publicMutation.
 */
const TURN_RESULT_POLL =
  'Reconnect poll for a dropped stream: session required (401), the cache key is scoped to the ' +
  "session userId so another user's turnId finds nothing (ownership test with the real key " +
  'function), turnId is zod-validated; read-only cache lookup.'
const NEXTAUTH =
  'Auth.js (NextAuth v5) handlers: Auth.js runs its own CSRF token and OAuth state/PKCE checks ' +
  '(the proxy skips CSRF for /api/auth on purpose). Sign-in is Google OAuth only, so there is ' +
  'no password endpoint to brute-force.'
const SOCIAL_CARD =
  'Public OG card image for social posts (no auth by design): direct IP rate limit 60/min, ' +
  'query is whitelisted (v) or length-capped (t, h, g), bg must be our own Blob store URL ' +
  '(isAllowedCardBg, no SSRF).'
const documentedExceptions = {
  'src/app/api/auth/[...nextauth]/route.ts': {
    missingMiddleware: NEXTAUTH,
    publicMutation: NEXTAUTH,
  },
  'src/app/api/compatibility/counselor/result/route.ts': { missingMiddleware: TURN_RESULT_POLL },
  'src/app/api/counselor/realtime/result/route.ts': { missingMiddleware: TURN_RESULT_POLL },
  'src/app/api/tarot/interpret-stream/result/route.ts': { missingMiddleware: TURN_RESULT_POLL },
  'src/app/api/social/card/route.tsx': {
    missingMiddleware: SOCIAL_CARD,
    missingValidation: SOCIAL_CARD,
  },
  'src/app/api/admin/reconcile-activity/route.ts': {
    missingValidation:
      'Admin-only (createAdminGuard). days/limit are parsed as numbers and clamped to 1..90 / ' +
      '1..20000 (pinned by adminReconcileActivity.route.test.ts); read-only report.',
  },
  'src/app/api/webhook/sentry/route.ts': {
    missingValidation:
      'The HMAC-SHA256 of the raw body (sentry-hook-signature, timing-safe) is the check; ' +
      'parseSentryIssue reads the signed payload and skips hooks without an issue.',
    publicMutation:
      'Server-to-server webhook: authenticated by the raw-body HMAC, 200 skipped when not ' +
      'configured, listed in the proxy CSRF skip list (tests/app/api/webhook/sentry).',
  },
  'src/app/api/webhook/stripe/route.ts': {
    missingValidation:
      'stripe.webhooks.constructEvent verifies the signature and timestamp over the raw body; ' +
      'the signed event is the input. Event handling is a money path and is not changed by audits.',
    publicMutation:
      'Server-to-server webhook: Stripe signature over the raw body, livemode check in ' +
      'production, eventId idempotency log (StripeEventLog).',
  },
  'src/app/api/csp-report/route.ts': {
    publicMutation:
      'Browser-sent CSP violation reports cannot carry auth: IP rate limit 100/min, 16KB cap ' +
      '(content-length and measured), zod schema, writes one log line only (no DB). GET is a ' +
      'health check.',
  },
  'src/app/api/track/funnel/route.ts': {
    publicMutation:
      'Anonymous funnel beacon: IP rate limit 120/min, 4KB body cap, event allowlist (z.enum) ' +
      'plus optional fixed-value labels (pack id, surface, 1-10 cards; per-event allowlist) ' +
      'feeding an in-memory counter only.',
  },
  'src/app/api/track/visit/route.ts': {
    publicMutation:
      'Anonymous page-view beacon: IP rate limit 240/min, 16KB body cap, zod; each row is ' +
      'bounded (path <=200, referrer host <=120, country <=8 chars) and PageView rows are swept ' +
      'by dataRetention.',
  },
}

function normalizePath(value) {
  return value.split(path.sep).join('/')
}

function walk(dir, onFile) {
  if (!fs.existsSync(dir)) return
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.next') continue
      walk(full, onFile)
    } else {
      onFile(full)
    }
  }
}

function readFileSafe(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8')
  } catch {
    return ''
  }
}

function percent(part, total) {
  if (!total) return '0%'
  return `${((part / total) * 100).toFixed(1)}%`
}

function findMethods(text) {
  const methods = new Set()
  const pattern = /export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE)\b/g
  let match
  while ((match = pattern.exec(text))) {
    methods.add(match[1])
  }
  return [...methods]
}

const patterns = {
  withApiMiddleware: /\bwithApiMiddleware\b/,
  middlewareImport: /from ['"]@\/lib\/api\/middleware['"]|from ['"].*\/lib\/api\/middleware['"]/,
  guard: /\bcreate[A-Za-z]+Guard\b/,
  // cron 라우트: withCronAuth(lib/api/middleware/cronGuard) = IP 레이트리밋 + CRON_SECRET.
  cronGuard: /\bwithCronAuth\b/,
  validation:
    /\b(parseAndValidate|validateAndParse|parseQueryParams|validateQueryParams|validateRequestBody|validateReportRequest)\b|\bsafeParse\b|from ['"]zod['"]|from ['"]@\/lib\/api\/validator['"]|from ['"]@\/lib\/api\/zodValidation['"]|\bcreateStreamRoute\b|\bErrorCodes\.VALIDATION_ERROR\b/,
  rateLimit: /\brateLimit\s*[:(]/,
  credits: /\bcredits\s*:/,
  requireCredits: /\brequireCredits\b/,
  requireAuth: /\brequireAuth\b/,
  // 미들웨어를 우회하는 라우트의 인라인 인증 — 세션을 읽고 401 로 거부하는 경우.
  inlineSession: /\bgetServerSession\b/,
  inline401: /status:\s*401\b/,
  requireToken: /\brequireToken\b/,
  requirePublicToken: /\brequirePublicToken\b/,
  skipCsrf: /\bskipCsrf\s*:\s*true\b/,
  createAuthenticatedGuard: /\bcreateAuthenticatedGuard\b/,
  createAdminGuard: /\bcreateAdminGuard\b/,
  createAiGenerationGuard: /\bcreateAiGenerationGuard\b/,
  createChatGuard: /\bcreateChatGuard\b/,
  createPublicStreamGuard: /\bcreatePublicStreamGuard\b/,
  createSajuGuard: /\bcreateSajuGuard\b/,
  createAstrologyGuard: /\bcreateAstrologyGuard\b/,
  createTarotGuard: /\bcreateTarotGuard\b/,
}

const inputPatterns = {
  body: /\b(req|request)\.(json|text|formData)\s*\(/,
  query: /\bsearchParams\b|\bnextUrl\b|new URL\([^)]*(req|request)\.url/,
}

const routeFiles = []
walk(apiRoot, (filePath) => {
  const ext = path.extname(filePath)
  if (!routeExts.has(ext)) return
  if (path.basename(filePath).startsWith('route.')) {
    routeFiles.push(filePath)
  }
})

const stats = routeFiles
  .map((filePath) => {
    const relPath = path.relative(repoRoot, filePath)
    const normalizedRelPath = normalizePath(relPath)

    if (ignoredRoutes.has(normalizedRelPath)) {
      return null
    }

    const text = readFileSafe(filePath)
    const methods = findMethods(text)

    const usesGuard = patterns.guard.test(text) || patterns.cronGuard.test(text)
    const usesMiddleware =
      patterns.withApiMiddleware.test(text) || patterns.middlewareImport.test(text) || usesGuard

    const hasValidation = patterns.validation.test(text)
    const hasInput = inputPatterns.body.test(text) || inputPatterns.query.test(text)

    const requiresAuth =
      (patterns.inlineSession.test(text) && patterns.inline401.test(text)) ||
      patterns.requireAuth.test(text) ||
      patterns.createAuthenticatedGuard.test(text) ||
      patterns.createAdminGuard.test(text) ||
      patterns.createAiGenerationGuard.test(text) ||
      patterns.createChatGuard.test(text)

    // withCronAuth 는 CRON_SECRET bearer(타이밍 안전 비교, 없으면 fail-closed) — 토큰 보호로 센다.
    const requiresToken =
      patterns.cronGuard.test(text) ||
      patterns.requireToken.test(text) ||
      patterns.requirePublicToken.test(text) ||
      patterns.createPublicStreamGuard.test(text) ||
      patterns.createSajuGuard.test(text) ||
      patterns.createAstrologyGuard.test(text) ||
      patterns.createTarotGuard.test(text)

    const rateLimited = patterns.rateLimit.test(text) || usesGuard
    const credits = patterns.credits.test(text) || patterns.requireCredits.test(text)

    const skipCsrf = patterns.skipCsrf.test(text)

    const mutating = methods.some((m) => ['POST', 'PUT', 'PATCH', 'DELETE'].includes(m))

    return {
      filePath,
      // 출력은 항상 POSIX 정슬래시로 — Windows(역슬래시)에서 재생성해도
      // CI(Linux) 와 동일한 바이트가 나와 git diff --exit-code 게이트 통과.
      relPath: normalizedRelPath,
      methods,
      usesMiddleware,
      hasValidation,
      hasInput,
      rateLimited,
      credits,
      requiresAuth,
      requiresToken,
      skipCsrf,
      mutating,
    }
  })
  .filter(Boolean)

const total = stats.length
const counts = {
  middleware: stats.filter((s) => s.usesMiddleware).length,
  validation: stats.filter((s) => s.hasValidation).length,
  rateLimited: stats.filter((s) => s.rateLimited).length,
  credits: stats.filter((s) => s.credits).length,
  requiresAuth: stats.filter((s) => s.requiresAuth).length,
  requiresToken: stats.filter((s) => s.requiresToken).length,
  skipCsrf: stats.filter((s) => s.skipCsrf).length,
}

const missingMiddleware = stats.filter((s) => !s.usesMiddleware)
const missingValidation = stats.filter((s) => s.hasInput && !s.hasValidation)
const publicMutations = stats.filter((s) => s.mutating && !s.requiresAuth && !s.requiresToken)

const flagLists = {
  missingMiddleware,
  missingValidation,
  publicMutation: publicMutations,
}
const reasonFor = (flag, item) => documentedExceptions[item.relPath]?.[flag] ?? null
const undocumented = Object.entries(flagLists).flatMap(([flag, items]) =>
  items.filter((item) => !reasonFor(flag, item)).map((item) => `${flag}: ${item.relPath}`)
)
const totalFlags = Object.values(flagLists).reduce((n, items) => n + items.length, 0)
// 낡은 예외 — 라우트가 없거나 더는 그 플래그에 걸리지 않는데 사유가 남은 항목.
const staleExceptions = Object.entries(documentedExceptions).flatMap(([relPath, flags]) =>
  Object.keys(flags)
    .filter((flag) => !(flagLists[flag] ?? []).some((item) => item.relPath === relPath))
    .map((flag) => `${flag}: ${relPath}`)
)

const methodsCount = stats.reduce((acc, s) => {
  for (const m of s.methods) {
    acc[m] = (acc[m] || 0) + 1
  }
  return acc
}, {})

const lines = []
// Obsidian vault frontmatter — 재생성돼도 유지되도록 생성기에 박음.
lines.push('---')
lines.push('title: API Audit Report')
lines.push('tags: [reference, api, security, auto]')
lines.push('status: auto-generated')
lines.push('---')
lines.push('')
lines.push(`# API Audit Report`)
lines.push('')
lines.push('> ⚙️ 자동 생성 (`npm run audit:api`). 라우트 **인벤토리**는 [[api-routes]],')
lines.push('> 여기는 **보안 감사**(미들웨어·인증·검증·public mutation) 관점.')
lines.push('')
lines.push(`## Summary`)
lines.push('')
lines.push(`- Total Next.js API routes: ${total}`)
lines.push(`- Uses middleware/guards: ${counts.middleware} (${percent(counts.middleware, total)})`)
lines.push(`- Has validation signals: ${counts.validation} (${percent(counts.validation, total)})`)
lines.push(
  `- Rate limited (guard or option): ${counts.rateLimited} (${percent(counts.rateLimited, total)})`
)
lines.push(`- Credit consumption configured: ${counts.credits} (${percent(counts.credits, total)})`)
lines.push(`- Requires auth: ${counts.requiresAuth} (${percent(counts.requiresAuth, total)})`)
lines.push(`- Requires token: ${counts.requiresToken} (${percent(counts.requiresToken, total)})`)
lines.push(`- skipCsrf enabled: ${counts.skipCsrf} (${percent(counts.skipCsrf, total)})`)
lines.push(`- Flags with a hand-checked reason: ${totalFlags - undocumented.length}/${totalFlags}`)
lines.push(`- Undocumented flags: ${undocumented.length}`)
lines.push('')
lines.push(`## Method Distribution`)
lines.push('')
lines.push(`- GET: ${methodsCount.GET || 0}`)
lines.push(`- POST: ${methodsCount.POST || 0}`)
lines.push(`- PUT: ${methodsCount.PUT || 0}`)
lines.push(`- PATCH: ${methodsCount.PATCH || 0}`)
lines.push(`- DELETE: ${methodsCount.DELETE || 0}`)
lines.push('')
function pushFlagSection(title, flag) {
  const items = flagLists[flag]
  lines.push(`## ${title} (${items.length})`)
  lines.push('')
  for (const item of items) {
    const methods = item.methods.length ? item.methods.join(',') : 'unknown'
    const reason = reasonFor(flag, item)
    lines.push(`- ${item.relPath} [${methods}] — ${reason ?? '**UNDOCUMENTED** (hand-check it)'}`)
  }
  lines.push('')
}
pushFlagSection('Missing Middleware', 'missingMiddleware')
pushFlagSection('Missing Validation', 'missingValidation')
pushFlagSection('Public Mutations (No Auth/Token)', 'publicMutation')
if (staleExceptions.length > 0) {
  lines.push(`## Stale Exceptions (${staleExceptions.length})`)
  lines.push('')
  for (const entry of staleExceptions) lines.push(`- ${entry}`)
  lines.push('')
}
lines.push(`## Notes`)
lines.push('')
lines.push(`- This report uses static pattern detection. Manual verification is required.`)
lines.push(
  `- Guard usage implies rate limiting by default, but custom overrides may change behavior.`
)
lines.push(
  `- Validation detection includes Zod imports, validation helpers, and stream schemas; some manual validation may be missed.`
)
lines.push(`- Missing validation only flagged when the route parses body or query input.`)
lines.push(
  `- Inline auth (getServerSession + a 401 response) counts as requiring auth for routes that bypass withApiMiddleware.`
)
lines.push(
  `- Each flag shows its hand-checked reason from \`documentedExceptions\` in scripts/audit-api-routes.mjs, or UNDOCUMENTED. \`node scripts/audit-api-routes.mjs --check --dry\` fails on undocumented flags or stale exceptions (tests/scripts/auditApiRoutes.test.ts).`
)

if (!DRY) {
  if (!fs.existsSync(docsDir)) {
    fs.mkdirSync(docsDir, { recursive: true })
  }
  fs.writeFileSync(reportPath, lines.join('\n') + '\n', 'utf8')
  console.log(`Wrote ${path.relative(repoRoot, reportPath)}`)
}

if (CHECK && (undocumented.length > 0 || staleExceptions.length > 0)) {
  for (const entry of undocumented) console.error(`UNDOCUMENTED ${entry}`)
  for (const entry of staleExceptions) console.error(`STALE EXCEPTION ${entry}`)
  console.error(
    'Hand-check each flagged route, then add or remove its reason in documentedExceptions (scripts/audit-api-routes.mjs).'
  )
  process.exit(1)
}
