/**
 * AI 팀의 코드는 돈 · 로그인 · 안전 · 운세 계산, 그리고 손님의 글에 닿지 못한다.
 * 가져오는 파일을 끝까지 따라가 허락한 것만 있는지 본다. 새 길이 필요하면 여기부터 고친다.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = process.cwd()
const TEAM = 'src/lib/team'

/** 이름(타입만 가져오는 것도)과 함께 읽는다 — 타입만이면 실행될 때는 닿지 않는다. */
function importsOf(file: string): { from: string; typeOnly: boolean }[] {
  const src = readFileSync(path.join(ROOT, file), 'utf8')
  const found = [
    ...src.matchAll(/^\s*(?:import|export)\s+(type\s)?[^'";]*?from\s*['"]([^'"]+)['"]/gm),
  ].map((m) => ({ from: m[2], typeOnly: !!m[1] }))
  const bare = [
    ...src.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm),
    ...src.matchAll(/(?:import|require)\(\s*['"]([^'"]+)['"]/g),
  ].map((m) => ({ from: m[1], typeOnly: false }))
  return [...found, ...bare]
}

function resolve(file: string, from: string): string {
  if (!from.startsWith('.') && !from.startsWith('@/')) return from
  const base = from.startsWith('@/')
    ? path.join('src', from.slice(2))
    : path.join(path.dirname(file), from)
  const hit = ['.ts', '.tsx', '/index.ts', '/index.tsx', ''].find((end) =>
    existsSync(path.join(ROOT, base + end))
  )
  return hit === undefined ? from : base + hit
}

/** 실행될 때 닿는 모든 것(우리 파일과 바깥 꾸러미). */
function reach(start: string): string[] {
  const seen = new Set<string>()
  const todo = [start]
  while (todo.length) {
    const file = todo.pop()!
    if (seen.has(file)) continue
    seen.add(file)
    if (!file.startsWith('src/')) continue
    for (const i of importsOf(file)) if (!i.typeOnly) todo.push(resolve(file, i.from))
  }
  seen.delete(start)
  return [...seen].sort()
}

const teamFiles = readdirSync(path.join(ROOT, TEAM)).map((f) => `${TEAM}/${f}`)

/** 팀의 파일이 실행될 때 닿아도 되는 것 — 기간, "실제 회원" 조건, 결과 화면의 이름표뿐. */
const ALLOWED = [
  ...teamFiles,
  '@prisma/client',
  'src/lib/admin/businessDay.ts',
  'src/lib/admin/realUser.ts',
  'src/lib/analytics/resultView.ts',
]

/** 타입만 더 봐도 되는 것 — 이벤트 이름 목록. */
const ALLOWED_TYPES = [
  ...ALLOWED,
  'src/lib/metrics/trackFunnel.ts',
  'src/lib/metrics/funnelEventTypes.ts',
]

describe('what the team can reach', () => {
  it('finds the files it is supposed to watch', () => {
    expect(teamFiles).toEqual(
      expect.arrayContaining([`${TEAM}/numbers.ts`, `${TEAM}/state.ts`, `${TEAM}/words.ts`])
    )
    // 따라가는 방법이 살아 있는지 — 다른 파일을 거쳐 닿는 것도 잡힌다.
    expect(reach('src/lib/analytics/countDailyCard.ts')).toContain('src/lib/auth/admin.ts')
  })

  it.each(teamFiles)('%s reaches nothing outside the list', (file) => {
    expect(reach(file).filter((f) => !ALLOWED.includes(f))).toEqual([])
    const direct = importsOf(file).map((i) => resolve(file, i.from))
    expect(direct.filter((f) => !ALLOWED_TYPES.includes(f))).toEqual([])
  })

  it('the state and the words need no database', () => {
    for (const file of ['state.ts', 'words.ts']) {
      expect(reach(`${TEAM}/${file}`)).toEqual([])
    }
  })

  it('the numbers name only three tables and the columns needed to count people', () => {
    const src = readFileSync(path.join(ROOT, TEAM, 'numbers.ts'), 'utf8')
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    const tables = [...code.matchAll(/\b(?:FROM|JOIN)\s+"(\w+)"/g)].map((m) => m[1])
    expect([...new Set(tables)].sort()).toEqual(['BonusCreditPurchase', 'FunnelEvent', 'PageView'])
    const names = new Set([...code.matchAll(/"(\w+)"/g)].map((m) => m[1]))
    expect([...names].sort()).toEqual(
      [
        ...['BonusCreditPurchase', 'FunnelEvent', 'PageView'],
        ...['createdAt', 'path', 'stripePaymentId', 'type', 'userId', 'visitorId'],
        ...['last28', 'last7', 'people', 'since', 'who', 'yesterday'],
      ].sort()
    )
    // 회원은 수만 센다 — 줄을 가져오는 방법은 받지도 않는다.
    expect([...code.matchAll(/\bdb\.([$\w]+(?:\.\w+)?)/g)].map((m) => m[1])).toEqual([
      '$queryRaw',
      'user.count',
      '$queryRaw',
    ])
  })

  it('the page and its address use only the shared admin parts and the team', () => {
    const direct = (file: string) => importsOf(file).map((i) => resolve(file, i.from))
    expect(direct('src/app/api/admin/team/route.ts').sort()).toEqual([
      'next/server',
      'src/lib/admin/businessDay.ts',
      'src/lib/api/middleware/index.ts',
      'src/lib/db/prisma.ts',
      'src/lib/db/retry.ts',
      'src/lib/logger.ts',
      'src/lib/team/numbers.ts',
      'src/lib/team/state.ts',
    ])
    expect(direct('src/app/admin/team/TeamClient.tsx').sort()).toEqual([
      'react',
      'src/app/admin/LoadState.tsx',
      'src/lib/team/numbers.ts',
      'src/lib/team/state.ts',
      'src/lib/team/words.ts',
    ])
  })
})
