// tests/config/verifyEngineTraces.test.ts
//
// scripts/verify-engine-traces.mjs 의 판정 — 빌드 직후 라우트 추적(.nft.json)에서 swisseph 를 쓰는
// 라우트마다 swisseph.node · 천체력 파일이 실렸는지. 2026-12 장애 때의 추적 모양(lib 과 외부 모듈
// 링크만 있고 .node 가 없다)을 그대로 재현해 잡히는지 본다.
import { describe, it, expect } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  findEngineTraceProblems,
  findToonCardProblems,
  readRouteTraces,
} from '../../scripts/verify-engine-traces.mjs'

const EPHE = ['public/ephe/seas_18.se1', 'public/ephe/semo_18.se1', 'public/ephe/sepl_18.se1']
const ADDON = 'node_modules/swisseph/build/Release/swisseph.node'

describe('verify-engine-traces', () => {
  it('flags an engine route traced without the native addon (the 2026-12 shape)', () => {
    const { engineRoutes, problems } = findEngineTraceProblems(
      [
        {
          route: 'app/calendar/page',
          files: [
            'node_modules/swisseph/lib/swisseph.js',
            'node_modules/swisseph/package.json',
            '.next/node_modules/swisseph-a8640a27b12abc2d',
            ...EPHE,
          ],
        },
      ],
      EPHE
    )
    expect(engineRoutes).toEqual(['app/calendar/page'])
    expect(problems).toEqual([{ route: 'app/calendar/page', missing: [ADDON] }])
  })

  it('detects engine use from the external-module link alone and reports missing ephemeris files', () => {
    const { problems } = findEngineTraceProblems(
      [{ route: 'app/api/x/route', files: ['.next/node_modules/swisseph-a8640a27b12abc2d'] }],
      EPHE
    )
    expect(problems).toEqual([{ route: 'app/api/x/route', missing: [ADDON, ...EPHE] }])
  })

  it('passes a complete engine route and ignores routes that do not use the engine', () => {
    const { engineRoutes, problems } = findEngineTraceProblems(
      [
        {
          route: 'app/destiny/page',
          files: ['node_modules/swisseph/lib/swisseph.js', ADDON, ...EPHE],
        },
        { route: 'app/pricing/page', files: ['node_modules/react/index.js'] },
        // 이름만 비슷한 패키지는 엔진이 아니다.
        { route: 'app/api/other/route', files: ['node_modules/swisseph-tools/index.js'] },
      ],
      EPHE
    )
    expect(engineRoutes).toEqual(['app/destiny/page'])
    expect(problems).toEqual([])
  })

  it('the three routes that draw comics carry every card picture; a route that is gone counts as empty', () => {
    const cards = ['public/images/tarot/ink-v1/a.webp', 'public/images/tarot/ink-v1/b.webp']
    const picture = 'app/api/social/toon/[date]/[id]/[part]/route'
    const all = [
      { route: 'app/api/cron/social-drafts/route', files: cards },
      { route: 'app/api/admin/social/generate/route', files: cards },
      { route: picture, files: cards },
    ]
    expect(findToonCardProblems(all, cards)).toEqual([])
    expect(
      findToonCardProblems([...all.slice(0, 2), { route: picture, files: [cards[0]] }], cards)
    ).toEqual([{ route: picture, missing: 1 }])
    expect(findToonCardProblems(all.slice(0, 2), cards)).toEqual([{ route: picture, missing: 2 }])
  })

  it('reads .nft.json files relative to their own folder into root-relative paths', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'engine-traces-'))
    try {
      const dir = path.join(root, '.next/server/app/calendar')
      mkdirSync(dir, { recursive: true })
      writeFileSync(
        path.join(dir, 'page.js.nft.json'),
        JSON.stringify({
          version: 1,
          files: [
            '../../../../node_modules/swisseph/lib/swisseph.js',
            '../../../node_modules/swisseph-a8640a27b12abc2d',
            '../../../../public/ephe/sepl_18.se1',
          ],
        })
      )
      const traces = readRouteTraces(root, '.next')
      expect(traces).toEqual([
        {
          route: 'app/calendar/page',
          files: [
            'node_modules/swisseph/lib/swisseph.js',
            '.next/node_modules/swisseph-a8640a27b12abc2d',
            'public/ephe/sepl_18.se1',
          ],
        },
      ])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
