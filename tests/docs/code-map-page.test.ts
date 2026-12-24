// @vitest-environment node
/**
 * How docs/CODE_MAP.md is made (scripts/docs/codeMap.ts): the written part from areas.json, and
 * next to it what the code itself says. Checked with a small made-up project.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  AREAS_FILE,
  areaOf,
  codeMapGenerators,
  parseStart,
  unreachedSources,
  type CodeMapData,
} from '../../scripts/docs/codeMap'
import { buildImportGraph } from '../../scripts/docs/importGraph'

const area = { group: 'Shop', purpose: 'What is sold.', check: ['`npm test`'] }
const data: CodeMapData = {
  wants: [{ group: 'Money', items: [{ want: 'a price', go: '`src/lib/price.ts`' }] }],
  misleading: [{ name: 'price', is: 'without tax' }],
  switches: [
    { name: 'SALE', readIn: 'src/lib/price.ts#SALE', normally: 'off', does: 'Halves prices.' },
  ],
  jobs: [{ route: '/api/cron/count', does: 'Counts.', ifItFails: 'nothing' }],
  areas: [
    {
      ...area,
      title: 'Prices',
      paths: ['src/lib'],
      start: ['src/lib/price.ts#price what a thing costs'],
      mustNotBreak: ['Never below zero.'],
    },
    { ...area, title: 'Things', paths: ['src/app/things', 'src/app/api/things'], start: [] },
    { ...area, title: 'Later', paths: ['src/lib/later'], start: [], arrivesWith: 'claude/later' },
  ],
  unreached: [],
  envNotInExample: [],
}
const PROJECT: Record<string, string> = {
  [AREAS_FILE]: JSON.stringify(data),
  'vercel.json': JSON.stringify({
    crons: [
      { path: '/api/cron/count', schedule: '5 8 * * *' },
      { path: '/api/cron/count', schedule: '30 20 * * 1' },
    ],
  }),
  'src/app/things/page.tsx': `import { price } from '@/lib/price'\nfetch('/api/things/' + price)\nfetch(\`/api/things/\${price}\`)`,
  'src/app/api/things/[id]/route.ts': `export { price as GET } from '@/lib/price'`,
  'src/lib/price.ts': 'export const price = 1',
  'src/lib/forgotten.ts': 'export const old = 1',
  'tests/lib/price.test.ts': `import { price } from '@/lib/price'`,
}

let root: string
let page: Record<string, string>

beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'code-map-'))
  for (const [file, source] of Object.entries(PROJECT)) {
    fs.mkdirSync(path.join(root, path.dirname(file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), source)
  }
  page = Object.fromEntries(
    Object.entries(codeMapGenerators(root)).map(([key, make]) => [key, make()])
  )
})
afterAll(() => fs.rmSync(root, { recursive: true, force: true }))

describe('the page', () => {
  it('starts with what somebody wants to change', () => {
    expect(page['code-map-wants']).toContain('- a price → `src/lib/price.ts`')
    expect(page['code-map-names']).toContain('price: without tax')
    expect(page['code-map-switches']).toContain('`SALE` (off): Halves prices. Read in `src/lib')
  })

  it('takes the times of the jobs from vercel.json', () => {
    expect(page['code-map-jobs']).toContain('`/api/cron/count` at 08:05 Mon 20:30: Counts.')
  })

  it('adds what the code says about an area', () => {
    const [, prices, things] = page['code-map-areas'].split('### ')
    expect(prices).toContain('`src/lib` (small)')
    expect(prices).toContain('`src/lib/price.ts` `price`: what a thing costs')
    expect(prices).toContain('Never below zero.')
    expect(prices).toContain('Loaded by: `/things`; most API routes')
    expect(prices).toContain('Tests that load it: `tests/lib`')
    expect(things).toContain('Addresses: `/api/things/[id]`, `/things`')
    expect(things).toContain('Called from: `/things`')
  })

  it('leaves out an area that another branch will bring', () => {
    expect(page['code-map-areas']).not.toContain('Later')
  })
})

describe('the parts', () => {
  it('a file belongs to the area with the longest path', () => {
    expect(areaOf(data, 'src/lib/price.ts')?.title).toBe('Prices')
    expect(areaOf(data, 'src/lib/later/new.ts')?.title).toBe('Later')
    expect(areaOf(data, 'src/library/x.ts')).toBeUndefined()
  })

  it('a line of "start here" is a path, names and a reason', () => {
    expect(parseStart('src/a.ts#one,two why it matters')).toEqual({
      file: 'src/a.ts',
      names: ['one', 'two'],
      why: 'why it matters',
    })
    expect(parseStart('src/a.ts')).toEqual({ file: 'src/a.ts', names: [], why: '' })
  })

  it('a file that nothing leads to is found', () => {
    expect(unreachedSources(buildImportGraph(root))).toEqual(['src/lib/forgotten.ts'])
  })
})
