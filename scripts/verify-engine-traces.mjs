#!/usr/bin/env node
/**
 * 빌드 직후 점검 — 엔진(Swiss Ephemeris)을 쓰는 모든 서버 라우트의 추적 파일(.nft.json)에
 * 네이티브 애드온(swisseph.node)과 천체력 파일(public/ephe)이 실렸는가.
 *
 * 왜: 배포(Vercel)는 라우트마다 추적 파일에 적힌 파일만 함수에 싣는다. 2026-12 에 Turbopack 빌드의
 * 추적이 swisseph.node 를 빠뜨리고(swisseph 가 `require(__dirname + '/../build/Release/...')` 로
 * 부른다) next.config.ts 의 '/app/...' 포함 키도 Turbopack 에선 아무 라우트에 안 맞아, 캘린더 ·
 * 인생 흐름 · 통합 리포트 · 신년 리포트 · 상담사 점성이 배포에서 통째로 죽었다. 로컬 `next start` 는
 * node_modules 전체가 있어 멀쩡했다 — 그래서 빌드 산출물 자체를 본다.
 *
 * 빠진 라우트가 있으면 exit 1 — 빌드(=배포)를 멈춘다. 고치는 법: next.config.ts 의
 * ENGINE_TRACE_ROUTES 에 그 라우트를 덮는 키를 넣는다('/app' 없이, 예: '/api/new-thing').
 *
 * 같은 이유로 자동 만화를 그리는 세 라우트에 타로 카드 그림(TOON_CARD_TRACE_FILES)이 다 실렸는지도 본다 —
 * 빠지면 카드가 말없이 간단한 그림으로 나간다.
 *
 * usage: node scripts/verify-engine-traces.mjs [--dist <distDir>]
 *   distDir 기본값은 next.config.ts 와 같다: NEXT_DIST_DIR → (VERCEL 이면 '.next') → 'tmp/.next'.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * 라우트 추적에서 swisseph 를 쓴다는 표시 — 패키지 JS(lib/) 또는 빌드가 만든 외부 모듈 링크
 * (.next/node_modules/swisseph-<hash>). 포함 규칙이 얹은 swisseph.node 자체는 "쓴다"로 세지 않는다.
 */
const SWISSEPH_USE = /(^|\/)node_modules\/(swisseph\/lib\/|swisseph-[0-9a-f]{8,}(\/|$))/
const SWISSEPH_ADDON = 'node_modules/swisseph/build/Release/swisseph.node'

/**
 * 순수 판정 — traces: [{ route, files }] (files 는 프로젝트 루트 기준 상대 경로),
 * epheFiles: 실려야 할 천체력 파일(프로젝트 루트 기준, 예: 'public/ephe/sepl_18.se1').
 * 반환: 엔진을 쓰는 라우트 목록과 라우트별 빠진 파일.
 */
export function findEngineTraceProblems(traces, epheFiles) {
  const engineRoutes = []
  const problems = []
  for (const { route, files } of traces) {
    if (!files.some((f) => SWISSEPH_USE.test(f))) continue
    engineRoutes.push(route)
    const have = new Set(files)
    const missing = [SWISSEPH_ADDON, ...epheFiles].filter((f) => !have.has(f))
    if (missing.length) problems.push({ route, missing })
  }
  return { engineRoutes, problems }
}

/** 자동 만화를 그리는 라우트(next.config.ts TOON_MAKER_ROUTES + /api/social/toon). */
const TOON_ROUTES = [
  'app/api/cron/social-drafts/route',
  'app/api/admin/social/generate/route',
  'app/api/social/toon/[date]/[id]/[part]/route',
]
const TOON_CARD_DIR = 'public/images/tarot/ink-v1'

/** 만화 라우트별로 빠진 카드 그림 수. 라우트가 없으면 전부 빠진 것으로 센다. */
export function findToonCardProblems(traces, cardFiles) {
  const byRoute = new Map(traces.map((t) => [t.route, new Set(t.files)]))
  return TOON_ROUTES.map((route) => ({
    route,
    missing: cardFiles.filter((f) => !byRoute.get(route)?.has(f)).length,
  })).filter((p) => p.missing > 0)
}

/** distDir/server 아래 모든 .nft.json → [{ route, files(루트 기준) }]. */
export function readRouteTraces(root, distDir) {
  const serverDir = path.join(root, distDir, 'server')
  const out = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.nft.json')) {
        const json = JSON.parse(fs.readFileSync(full, 'utf8'))
        const base = path.dirname(full)
        const files = (json.files || []).map((f) =>
          path.relative(root, path.resolve(base, f)).split(path.sep).join('/')
        )
        const route = path
          .relative(serverDir, full)
          .split(path.sep)
          .join('/')
          .replace(/\.js\.nft\.json$/, '')
        out.push({ route, files })
      }
    }
  }
  if (fs.existsSync(serverDir)) walk(serverDir)
  return out
}

function resolveDistDir(argv, env) {
  const i = argv.indexOf('--dist')
  if (i >= 0 && argv[i + 1]) return argv[i + 1]
  const isVercel = env.VERCEL === '1' || env.VERCEL === 'true'
  return env.NEXT_DIST_DIR || (isVercel ? '.next' : 'tmp/.next')
}

function main() {
  const root = process.cwd()
  const distDir = resolveDistDir(process.argv.slice(2), process.env)
  const epheDir = path.join(root, 'public', 'ephe')
  const epheFiles = fs.existsSync(epheDir)
    ? fs
        .readdirSync(epheDir)
        .filter((f) => f.endsWith('.se1'))
        .map((f) => `public/ephe/${f}`)
    : []
  const fail = (msg) => {
    process.stderr.write(`[verify-engine-traces] FAIL: ${msg}\n`)
    process.exit(1)
  }

  if (!epheFiles.length) fail('public/ephe 에 천체력 파일(*.se1)이 없다.')
  if (!fs.existsSync(path.join(root, SWISSEPH_ADDON))) {
    fail(`${SWISSEPH_ADDON} 이 없다 — swisseph 설치(node-gyp 빌드)가 실패했다.`)
  }
  const traces = readRouteTraces(root, distDir)
  if (!traces.length)
    fail(`${distDir}/server 에 라우트 추적(.nft.json)이 없다 — next build 뒤에 돌린다.`)

  const { engineRoutes, problems } = findEngineTraceProblems(traces, epheFiles)
  if (!engineRoutes.length) {
    fail('swisseph 를 쓰는 라우트를 하나도 못 찾았다 — 추적 형식이 바뀌었는지 이 스크립트를 점검.')
  }
  if (problems.length) {
    const lines = problems.map((p) => `  - ${p.route}: missing ${p.missing.join(', ')}`)
    fail(
      [
        `${problems.length}/${engineRoutes.length} 엔진 라우트가 Swiss Ephemeris 없이 배포된다:`,
        ...lines,
        "  → next.config.ts ENGINE_TRACE_ROUTES 에 이 라우트를 덮는 키를 넣는다('/app' 없이).",
      ].join('\n')
    )
  }
  const cardFiles = fs
    .readdirSync(path.join(root, TOON_CARD_DIR))
    .filter((f) => f.endsWith('.webp'))
    .map((f) => `${TOON_CARD_DIR}/${f}`)
  const toonProblems = findToonCardProblems(traces, cardFiles)
  if (toonProblems.length) {
    fail(
      [
        '만화 라우트가 타로 카드 그림 없이 배포된다:',
        ...toonProblems.map((p) => `  - ${p.route}: ${p.missing}/${cardFiles.length} 장 없음`),
        '  → next.config.ts 의 TOON_CARD_TRACE_FILES 와 그 라우트 키를 본다.',
      ].join('\n')
    )
  }
  process.stdout.write(
    `[verify-engine-traces] OK: ${engineRoutes.length} engine routes carry swisseph.node + ${epheFiles.length} ephemeris files; ${TOON_ROUTES.length} comic routes carry ${cardFiles.length} card pictures (${distDir})\n`
  )
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
