import { cleanup, render } from '@testing-library/react'
import { usePathname } from 'next/navigation'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isConvertedPath } from '@/components/site/convertedPaths'
import { OldShell, PaperHead, RootMain } from '@/components/site/RootParts'
import { SiteMain } from '@/components/site/SiteMain'

vi.mock('next/navigation', () => ({ usePathname: vi.fn() }))
afterEach(cleanup)

describe('isConvertedPath', () => {
  const paths = ['/contact', '/policy/*']

  it.each([
    ['/contact', true],
    ['/contact/', true],
    ['/ko/contact', true],
    ['/contact/form', false],
    ['/contacts', false],
    ['/policy', true],
    ['/policy/terms', true],
    ['/policy-old', false],
    ['/', false],
    ['/korea', false],
    [null, false],
    [undefined, false],
  ])('%s: %s', (path, converted) => {
    expect(isConvertedPath(path, paths)).toBe(converted)
  })

  it('knows the home page by its own entry only', () => {
    expect(isConvertedPath('/', ['/'])).toBe(true)
    expect(isConvertedPath('/ko', ['/'])).toBe(true)
    expect(isConvertedPath('/tarot', ['/'])).toBe(false)
  })
})

/** The body of the root layout, in short. */
const Layout = ({ children }: { children: React.ReactNode }) => (
  <>
    <PaperHead />
    <OldShell>
      <div data-testid="old-header" />
    </OldShell>
    <RootMain>{children}</RootMain>
  </>
)
/** Browsers take the first one. */
const mark = () => document.querySelector('meta[name="theme-color"]')

describe('root layout', () => {
  it('on a converted path: paper, no old shell, the main of the page', () => {
    vi.mocked(usePathname).mockReturnValue('/contact')
    const { queryByTestId } = render(
      <Layout>
        <SiteMain className="page">text</SiteMain>
      </Layout>
    )
    expect(mark()?.getAttribute('content')).toBe('#f3ede1')
    expect(mark()?.hasAttribute('data-paper')).toBe(true)
    expect(queryByTestId('old-header')).toBeNull()
    expect(document.querySelectorAll('main#main-content')).toHaveLength(1)
  })

  it('on any other path: exactly what was there before', () => {
    vi.mocked(usePathname).mockReturnValue('/admin')
    const { queryByTestId } = render(<Layout>text</Layout>)
    expect(mark()?.getAttribute('content')).toBe('#07091a')
    expect(mark()?.hasAttribute('data-paper')).toBe(false)
    expect(queryByTestId('old-header')).not.toBeNull()
    expect(document.querySelector('main#main-content')?.textContent).toBe('text')
  })

  it('an error page in our look on an old path: paper, and no second main', () => {
    vi.mocked(usePathname).mockReturnValue('/admin')
    render(
      <Layout>
        <SiteMain className="page">text</SiteMain>
      </Layout>
    )
    expect(document.querySelectorAll('main')).toHaveLength(1)
    expect(document.querySelectorAll('#main-content')).toHaveLength(1)
    expect(mark()?.getAttribute('content')).toBe('#f3ede1')
    expect(mark()?.hasAttribute('data-paper')).toBe(true)
  })
})
