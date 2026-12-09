import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { FREE_TOOL_PATHS } from '@/lib/free/freeToolPaths'

describe('FREE_TOOL_PATHS', () => {
  it('matches the tool cards the /free hub renders, in order', () => {
    const src = readFileSync(path.resolve(__dirname, '../../../src/app/free/page.tsx'), 'utf8')
    const block = src.slice(
      src.indexOf('const FREE_TOOLS'),
      src.indexOf(']\n', src.indexOf('const FREE_TOOLS'))
    )
    const hrefs = Array.from(block.matchAll(/href: '([^']+)'/g)).map((m) => m[1])
    expect(hrefs).toEqual([...FREE_TOOL_PATHS])
  })
})
