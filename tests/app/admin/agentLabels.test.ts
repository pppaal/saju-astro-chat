import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  directionProblemKo,
  errorMessageKo,
  maybePosted,
  toolProgressKo,
} from '@/app/admin/agent/labels'
import { toolLabelKo } from '@/lib/social/agent/view'
import { validateDirectionText } from '@/lib/social/direction'

// 화면에 영어 코드가 나오지 않게 — 서버가 막는 말마다 쉬운 이름이 있어야 한다.
describe('directionProblemKo', () => {
  it('has a plain name for every banned phrase the server checks', () => {
    const source = readFileSync(
      path.join(process.cwd(), 'src/lib/social/publicTextRules.ts'),
      'utf8'
    )
    const list = source.slice(source.indexOf('const BANNED'), source.indexOf('export interface'))
    const names = new Set([...list.matchAll(/name: '([a-z_]+)'/g)].map((m) => m[1]))
    expect(names.size).toBeGreaterThan(10)
    for (const name of names) {
      const text = directionProblemKo(`banned:${name}`)
      expect(text, name).toMatch(/^쓸 수 없는 표현이 있어요 \(.+\)\.$/)
      expect(text, name).not.toMatch(/_/)
    }
  })

  it('never shows a code for what the server refuses', () => {
    const checked = validateDirectionText(
      'Tag a friend! 97% of people agree: https://x.com <b>Mars enters Leo</b> DM me 사주'
    )
    const problems = checked.ok ? [] : checked.problems
    expect(problems.length).toBeGreaterThan(4)
    for (const code of [...problems, 'something_new', 'banned:something_new']) {
      expect(directionProblemKo(code), code).toMatch(/[가-힣].*(요|요\)|)\.$/)
      expect(directionProblemKo(code), code).not.toContain(code.replace('banned:', ''))
    }
  })
})

describe('assistant error sentences', () => {
  it('have no English names or codes in them', () => {
    for (const code of ['claude_error', 'redis_unavailable', 'csrf_validation_failed', 'network']) {
      expect(errorMessageKo(code), code).not.toMatch(/Claude|Redis|CSRF|네트워크/)
    }
  })
})

describe('tool names', () => {
  it('a tool the screen does not know never shows its English name', () => {
    expect(toolProgressKo('get_playbook')).toBe('지난 글에서 배운 점 보는 중')
    expect(toolProgressKo('delete_everything')).toBe('일하는 중')
    expect(toolLabelKo('delete_everything')).toBe('알 수 없는 일')
  })
})

describe('maybePosted', () => {
  it.each([
    [{ ok: false, error: 'publish: 502 bad gateway' }, true],
    [{ ok: false, error: 'fetch failed' }, true],
    [{ ok: false, error: 'anything', uncertain: true }, true],
    [{ ok: false, error: 'publish: 400 invalid' }, false],
    [{ ok: false, error: 'container: 500' }, false],
    [{ ok: false, skipped: 'already_published' }, false],
    [{ ok: true }, false],
  ])('%j → %s', (result, expected) => {
    expect(maybePosted(result)).toBe(expected)
  })
})
