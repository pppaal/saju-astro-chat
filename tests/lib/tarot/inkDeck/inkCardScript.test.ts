// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// 원본 폴더를 흉내 낸 아주 작은 덱. 카드 파일은 알파벳순으로 부품 파일보다 앞에 온다.
const FILES: Record<string, string> = {
  'ink.js': 'globalThis.Ink = {}; globalThis.CARDS = {}; globalThis.DECKFACTS = {}',
  'cards/a.js': `
    const { frame } = INKKIT
    CARDS.m1 = { name: 'The Magician', tint: 'fire', make: () => ({ seed: 7, ops: [frame()] }) }
    DECKFACTS.m1 = {
      alt: 'A person at a table.',
      spots: { face: [300, 200, 40, 40], hand: [200, 300, 40, 40], table: [300, 700, 90, 40] },
    }`,
  'cards/b.js': 'CARDS.m2 = { name: "The High Priestess", tint: "water", make: ()',
  'cards/parts.js':
    'globalThis.INKKIT = { frame: () => ({ k: "line", w: 5, d: "M40 40L560 40Z" }) }',
}

let dir = ''

function convert(...ids: string[]): { out: string; code: number } {
  const args = ['scripts/tarot/ink-card-to-ts.mjs', '--src', dir, '--out', join(dir, 'made')]
  try {
    const out = execFileSync('node', [...args, '--draft', ...ids], { encoding: 'utf8' })
    return { out, code: 0 }
  } catch (err) {
    const { stdout, status } = err as { stdout: string; status: number }
    return { out: stdout, code: status }
  }
}

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'ink-card-'))
  mkdirSync(join(dir, 'cards'))
  for (const [name, text] of Object.entries(FILES)) writeFileSync(join(dir, name), text)
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('ink-card-to-ts', () => {
  it('loads the shared parts first, and a half-saved file does not stop the other cards', () => {
    const { out, code } = convert('m1')
    expect(out).toContain('ok m1')
    expect(out).toContain('b.js')
    expect(code).toBe(0)
    expect(readFileSync(join(dir, 'made/m1.ts'), 'utf8')).toContain("name: 'The Magician'")
  })

  it('says which file is broken when the card asked for may be in it', () => {
    const { out, code } = convert('m2')
    expect(out).toMatch(/FAILED m2: .*b\.js/)
    expect(code).toBe(1)
    expect(existsSync(join(dir, 'made/m2.ts'))).toBe(false)
  })
})
