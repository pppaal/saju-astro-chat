// tests/components/branding/loadingLandmarks.test.tsx
//
// 로딩 뼈대는 <main> 랜드마크를 만들지 않는다 — 루트 레이아웃이 이미 <main id="main-content"> 를
// 갖고 있어, loading.tsx → page 스트리밍 교체 동안 뼈대의 <main> 과 page 의 <main> 이 겹친다
// (D27 · BrandSplash 067134b). 뼈대는 status 영역(role="status" + aria-busy)이다.
// 렌더 검사(공용 로더 셋 + 통합 리포트 뼈대) + 소스 검사(모든 loading.tsx 와 그것이 불러오는
// 컴포넌트) — 새 loading.tsx 가 <main> 을 다시 들여와도 잡힌다.

import { describe, it, expect, vi } from 'vitest'
import { readFileSync, readdirSync, statSync, existsSync } from 'fs'
import path from 'path'
import { render } from '@testing-library/react'

vi.mock('@/components/seo/SEO', () => ({ getServerLocale: async () => 'en' }))

import CounselorLoading from '@/components/branding/CounselorLoading'
import BrandSplash from '@/components/branding/BrandSplash'
import IntegratedReportLoading from '@/app/(main)/integrated-report/loading'

const ROOT = path.resolve(__dirname, '../../..')

function expectStatusNotMain(container: HTMLElement) {
  expect(container.querySelectorAll('main, [role="main"]')).toHaveLength(0)
  const status = container.querySelector('[role="status"]')
  expect(status).not.toBeNull()
  expect(status?.getAttribute('aria-busy')).toBe('true')
}

describe('로딩 뼈대 — <main> 대신 status 영역', () => {
  it('CounselorLoading (상담사 · 궁합 상담사 loading.tsx)', () => {
    expectStatusNotMain(render(<CounselorLoading />).container)
    expectStatusNotMain(render(<CounselorLoading showChatChrome />).container)
  })

  it('BrandSplash', () => {
    expectStatusNotMain(render(<BrandSplash message="Loading" />).container)
  })

  it('통합 리포트 loading.tsx — 문구는 status 영역 안', async () => {
    const { container } = render(await IntegratedReportLoading())
    expectStatusNotMain(container)
    expect(container.querySelector('[role="status"]')?.textContent).toContain('Reading your chart…')
  })
})

/** src/app 아래 모든 loading.tsx. */
function loadingFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) return loadingFiles(full)
    return name === 'loading.tsx' ? [full] : []
  })
}

/** '@/…' 로 불러온 컴포넌트 파일(.tsx) — 한 단계만 따라간다(로더는 잎 컴포넌트). */
function importedComponents(source: string): string[] {
  return [...source.matchAll(/from '@\/([^']+)'/g)]
    .map((m) => path.join(ROOT, 'src', `${m[1]}.tsx`))
    .filter((f) => existsSync(f))
}

describe('모든 loading.tsx 와 그것이 그리는 컴포넌트에 <main> 이 없다', () => {
  const files = loadingFiles(path.join(ROOT, 'src/app'))

  it('loading.tsx 를 찾는다', () => {
    expect(files.length).toBeGreaterThan(10)
  })

  it('<main 요소 · role="main" 없음', () => {
    const offenders: string[] = []
    for (const file of files) {
      const src = readFileSync(file, 'utf8')
      for (const f of [file, ...importedComponents(src)]) {
        const text = readFileSync(f, 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')
        if (/<main[\s>]|role=["']main["']/.test(text)) offenders.push(path.relative(ROOT, f))
      }
    }
    expect([...new Set(offenders)]).toEqual([])
  })
})
