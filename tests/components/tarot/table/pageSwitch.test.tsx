import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReactElement } from 'react'

vi.mock('@/components/tarot/TarotChatScreen', () => ({ default: function Today() {} }))
vi.mock('@/components/tarot/table/TarotTableLoader', () => ({
  TarotTableLoader: function Table() {},
}))

import TarotPage from '@/app/tarot/page'

const shown = () => ((TarotPage() as ReactElement).type as { name: string }).name

describe('/tarot', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('shows today’s screen unless the switch is on', () => {
    vi.stubEnv('TAROT_TABLE', undefined)
    expect(shown()).toBe('Today')
    vi.stubEnv('TAROT_TABLE', 'off')
    expect(shown()).toBe('Today')
    vi.stubEnv('TAROT_TABLE', 'on')
    expect(shown()).toBe('Table')
  })

  it('reaches the table only through the lazy loader', () => {
    // 페이지가 TarotTable 을 바로 부르면 스위치가 꺼져 있어도 그 JS · CSS 가 오늘의 화면에 딸려 간다.
    const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')
    const imports = (source: string) =>
      [...source.matchAll(/^import .* from '(.+)'$/gm)].map((m) => m[1])
    expect(imports(read('src/app/tarot/page.tsx'))).toEqual([
      '@/components/tarot/TarotChatScreen',
      '@/components/tarot/table/TarotTableLoader',
      '@/lib/tarot/table/flag',
    ])
    expect(imports(read('src/components/tarot/table/TarotTableLoader.tsx'))).toEqual([
      'next/dynamic',
    ])
  })
})
