// @vitest-environment node
/** `npm run lint:mojibake` stops Korean text that was saved with the wrong encoding. */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const script = path.join(process.cwd(), 'scripts/check-mojibake-lint.mjs')
let folder: string

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'mojibake-'))
})
afterEach(() => fs.rmSync(folder, { recursive: true, force: true }))

function check(file: string, text: string) {
  fs.mkdirSync(path.join(folder, path.dirname(file)), { recursive: true })
  fs.writeFileSync(path.join(folder, file), text)
  return spawnSync(process.execPath, [script], { cwd: folder, encoding: 'utf8' })
}

/** The bytes of a Korean word read as Latin letters, as a wrong editor saves them. */
const broken = Buffer.from('사주', 'utf8').toString('latin1')

describe('lint:mojibake', () => {
  it('lets Korean, Chinese and accents pass', () => {
    expect(check('src/lib/a.ts', `const t = '사주 四柱 · café – “운세”'`).status).toBe(0)
  })

  it.each([
    ['broken Korean', broken],
    ['the replacement sign', '운\uFFFD세'],
  ])('finds %s and says where', (_, text) => {
    const { status, stderr } = check('src/lib/a.ts', `// first\nconst t = '${text}'`)
    expect(status).toBe(1)
    expect(stderr).toContain('src/lib/a.ts:2')
  })

  it('leaves out the code that repairs such text', () => {
    expect(check('src/lib/text/mojibake.ts', `'${broken}'`).status).toBe(0)
    expect(fs.existsSync(path.join(process.cwd(), 'src/lib/text/mojibake.ts'))).toBe(true)
  })
})
