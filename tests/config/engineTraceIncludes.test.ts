// tests/config/engineTraceIncludes.test.ts
//
// 가드: 엔진(Swiss Ephemeris)을 부르는 서버 라우트는 모두 next.config.ts 의 outputFileTracingIncludes
// 키에 덮여야 한다 — 안 덮이면 배포 함수에 swisseph.node 가 빠져 그 라우트가 통째로 죽는다.
//
// 2026-12 장애: 키가 '/app/calendar' 처럼 '/app' 으로 시작해 webpack 에서만 맞고, 실제 빌드(Next 16
// `next build` = Turbopack)에선 엔트리 이름('app/calendar/page')에 안 맞아 조용히 무시됐다. 그 사이
// Turbopack 추적은 swisseph 의 `require(__dirname + '/../build/Release/swisseph.node')` 를 따라가지
// 못해, 캘린더 · 인생 흐름 · 통합 리포트 · 신년 리포트 · 상담사 점성이 배포에서만 실패했다.
//
// 여기서는 소스의 import 그래프로 엔진에 닿는 라우트를 찾고, 그 라우트가 두 번들러의 매칭 모양
// (Turbopack 'app/<dir>/page' · webpack '/app/<route>') 모두에서 키에 덮이는지 본다. 빌드 산출물
// 자체는 scripts/verify-engine-traces.mjs 가 빌드 직후 한 번 더 본다.
import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { KIND_ART_FOLDER } from '@/components/site/kindArtFiles'
import { INK_FOLDER } from '@/lib/tarot/cardPicture'
import nextConfig, {
  ENGINE_TRACE_ROUTES,
  SWISS_EPHEMERIS_TRACE_FILES,
  TOON_CARD_TRACE_FILES,
  TOON_MAKER_ROUTES,
} from '../../next.config'

const ROOT = process.cwd()
const SRC = path.join(ROOT, 'src')
const APP = path.join(SRC, 'app')
const ENGINE_ENTRY = path.join(SRC, 'lib/astrology/foundation/ephe.ts')

/**
 * import 로는 엔진에 닿지만 엔진을 부르지 않는 라우트 — 상수 하나만 가져와 빌드가 엔진 코드를
 * 떨궈 낸다(실제 추적에 swisseph 가 없다). 새로 넣을 땐 이유를 적는다.
 */
const IMPORTS_ENGINE_BUT_NEVER_CALLS: Record<string, string> = {}

const EXTENSIONS = ['.ts', '.tsx', '.js', '.mjs', '.cjs', '.jsx']

function resolveSource(base: string): string | null {
  if (existsSync(base) && statSync(base).isFile()) return base
  for (const ext of EXTENSIONS) if (existsSync(base + ext)) return base + ext
  for (const ext of EXTENSIONS) {
    const index = path.join(base, `index${ext}`)
    if (existsSync(index)) return index
  }
  return null
}

// 값 import · re-export · 동적 import · require. `import type` / `export type` 는 런타임 의존이 아니다.
const SPECIFIER =
  /(?:^|[\s;}])(?:import|export)\s+(type\s+)?(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|require\(\s*['"]([^'"]+)['"]\s*\)/g

const depsCache = new Map<string, string[]>()
function runtimeDeps(file: string): string[] {
  const cached = depsCache.get(file)
  if (cached) return cached
  const deps: string[] = []
  depsCache.set(file, deps)
  const src = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  for (const m of src.matchAll(SPECIFIER)) {
    if (m[1]) continue
    const spec = m[2] || m[3] || m[4]
    if (spec === 'swisseph') {
      deps.push('swisseph')
      continue
    }
    const base = spec.startsWith('@/')
      ? path.join(SRC, spec.slice(2))
      : spec.startsWith('.')
        ? path.resolve(path.dirname(file), spec)
        : null
    if (!base) continue
    const resolved = resolveSource(base)
    if (resolved) deps.push(resolved)
  }
  return deps
}

const reachCache = new Map<string, boolean>()
function reachesEngine(file: string, onPath = new Set<string>()): boolean {
  const cached = reachCache.get(file)
  if (cached !== undefined) return cached
  if (onPath.has(file)) return false
  onPath.add(file)
  let hit = file === ENGINE_ENTRY
  for (const dep of runtimeDeps(file)) {
    if (hit) break
    hit = dep === 'swisseph' || reachesEngine(dep, onPath)
  }
  onPath.delete(file)
  // 순환 안에서의 '아니오'는 아직 확정이 아니다 — 맨 바깥에서만 기억한다.
  if (hit || onPath.size === 0) reachCache.set(file, hit)
  return hit
}

/** src/app 아래 page/route 파일 → 'calendar/page', 'api/calendar/month/route' … */
function routeEntries(): Array<{ entry: string; file: string }> {
  const out: Array<{ entry: string; file: string }> = []
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name)
      if (e.isDirectory()) walk(full)
      else if (/^(page|route)\.(t|j)sx?$/.test(e.name)) {
        out.push({
          entry: path
            .relative(APP, full)
            .split(path.sep)
            .join('/')
            .replace(/\.(t|j)sx?$/, ''),
          file: full,
        })
      }
    }
  }
  walk(APP)
  return out
}

/** 이 라우트의 레이아웃들(위 디렉터리) — 레이아웃도 같은 함수에서 렌더된다. */
function layoutsAbove(file: string): string[] {
  const out: string[] = []
  let dir = path.dirname(file)
  while (dir.startsWith(APP)) {
    for (const ext of ['.tsx', '.ts', '.jsx', '.js']) {
      const layout = path.join(dir, `layout${ext}`)
      if (existsSync(layout)) out.push(layout)
    }
    if (dir === APP) break
    dir = path.dirname(dir)
  }
  return out
}

/** Turbopack 이 키를 맞춰 보는 엔트리 이름 — 'app/(main)/integrated-report/page'. */
const turbopackName = (entry: string) => `app/${entry}`
/** webpack(collect-build-traces)이 맞춰 보는 이름 — normalizeAppPath: 라우트 그룹 · page/route 제거. */
function webpackName(entry: string): string {
  const segs = entry.split('/')
  const kept = segs.filter(
    (s, i) => !(s.startsWith('(') && s.endsWith(')')) && !s.startsWith('@') && i < segs.length - 1
  )
  return `/app/${kept.join('/')}`.replace(/\/$/, '')
}

const includes = (nextConfig as { outputFileTracingIncludes?: Record<string, string[]> })
  .outputFileTracingIncludes as Record<string, string[]>

const engineRoutes = routeEntries()
  .filter(({ file }) => [file, ...layoutsAbove(file)].some((f) => reachesEngine(f)))
  .map(({ entry }) => entry)

describe('engine output tracing (Swiss Ephemeris in every engine function)', () => {
  it('finds the engine routes from source (the graph walk itself works)', () => {
    for (const core of [
      'calendar/page',
      'calendar/preview/page',
      'destiny/page',
      '(main)/integrated-report/page',
      'api/calendar/month/route',
      'api/calendar/day/route',
      'api/year-report/route',
      'api/counselor/realtime/route',
      'api/health/engine/route',
    ]) {
      expect(engineRoutes, core).toContain(core)
    }
  })

  it('every include key is bundler-agnostic: plain path fragment, never "/app/..."', () => {
    expect(ENGINE_TRACE_ROUTES.length).toBeGreaterThan(0)
    for (const key of Object.keys(includes)) {
      // '/app/...' 는 webpack 에서만 맞는다 — Turbopack 빌드에선 무시된다(장애 원인).
      expect(key, key).not.toMatch(/^\/?app\//)
      // 글롭 문자 없이 경로 조각만 — 두 번들러 모두 "포함" 매칭이라 같은 뜻이 된다.
      expect(key, key).toMatch(/^\/[A-Za-z0-9_\-/]+$/)
    }
  })

  it('every key ships the native addon and the ephemeris files', () => {
    const { '/opengraph-image': pictures, '/api/social/toon': toon, ...engine } = includes
    // 엔진과 상관없는 둘: 공유 링크의 미리보기가 요청 때 읽는 잉크 카드 그림과 날의 종류 그림.
    expect(pictures).toEqual([
      `./public${INK_FOLDER}/small/*.webp`,
      `./public${KIND_ART_FOLDER}/*-small.webp`,
    ])
    // 자동 만화의 그림 — 만화 속 타로 카드. 만화를 만드는 두 라우트도 그려 보므로 같은 파일을 싣는다.
    expect(TOON_CARD_TRACE_FILES).toEqual([`./public${INK_FOLDER}/*.webp`])
    expect(toon).toEqual([...TOON_CARD_TRACE_FILES])
    expect(Object.keys(engine)).toEqual([...ENGINE_TRACE_ROUTES])
    for (const [key, files] of Object.entries(engine)) {
      expect(files, key).toEqual([
        ...SWISS_EPHEMERIS_TRACE_FILES,
        ...(TOON_MAKER_ROUTES.includes(key) ? TOON_CARD_TRACE_FILES : []),
      ])
    }
    expect(SWISS_EPHEMERIS_TRACE_FILES.join(' ')).toContain('node_modules/swisseph/build/Release/')
    expect(SWISS_EPHEMERIS_TRACE_FILES.join(' ')).toContain('public/ephe/')
  })

  it('every route that reaches the engine is covered under Turbopack and webpack names', () => {
    const keys = Object.keys(includes)
    const uncovered = engineRoutes
      .filter((entry) => !(entry in IMPORTS_ENGINE_BUT_NEVER_CALLS))
      .filter(
        (entry) =>
          !keys.some((k) => turbopackName(entry).includes(k)) ||
          !keys.some((k) => webpackName(entry).includes(k))
      )
    expect(
      uncovered,
      `add a key to ENGINE_TRACE_ROUTES in next.config.ts (no '/app' prefix) for: ${uncovered.join(', ')}`
    ).toEqual([])
  })

  it('the exemption list stays honest (each still reaches the engine)', () => {
    for (const entry of Object.keys(IMPORTS_ENGINE_BUT_NEVER_CALLS)) {
      expect(engineRoutes, entry).toContain(entry)
    }
  })

  it('webpack names follow normalizeAppPath (route groups dropped)', () => {
    expect(webpackName('(main)/integrated-report/page')).toBe('/app/integrated-report')
    expect(webpackName('api/calendar/month/route')).toBe('/app/api/calendar/month')
    expect(turbopackName('(main)/integrated-report/page')).toBe('app/(main)/integrated-report/page')
  })
})
