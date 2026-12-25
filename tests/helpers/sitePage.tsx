// For tests of pages in the paper and ink look: show one, read what it says and where it leads.
// The test file itself has to mock next/navigation, next/headers and next-auth/react.
import { render } from '@testing-library/react'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { ReactNode } from 'react'
import { ToastProvider } from '@/components/ui/Toast'
import { I18nProvider } from '@/i18n/I18nProvider'

export const showPage = (page: ReactNode) =>
  render(
    <I18nProvider initialLocale="en">
      <ToastProvider>{page}</ToastProvider>
    </I18nProvider>
  ).container

const clean = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim()

/** Every question that folds open, with the words a reader sees under it, each line with a mark at its end. */
export function questionsOnPage(page: ParentNode) {
  const line = (el: Element) => {
    const words = clean(el.textContent)
    if (/[.!?:]$/.test(words)) return words
    return words + (el.matches('li') && el.nextElementSibling ? ';' : '.')
  }
  return [...page.querySelectorAll('details')].map((details) => ({
    question: clean(details.querySelector('summary')?.textContent),
    answer: [...details.querySelectorAll('p, li')].map(line).join(' '),
  }))
}

/** The questions the page tells search engines. */
export function questionsForSearchEngines(page: ParentNode) {
  return [...page.querySelectorAll('script[type="application/ld+json"]')]
    .map((script) => JSON.parse(script.textContent ?? '{}'))
    .filter((data) => data['@type'] === 'FAQPage')
    .flatMap((data) => data.mainEntity)
    .map((q: { name: string; acceptedAnswer: { text: string } }) => ({
      question: q.name,
      answer: q.acceptedAnswer.text,
    }))
}

export const linksIn = (page: ParentNode) =>
  [...page.querySelectorAll('a[href]')].map((a) => a.getAttribute('href') as string)

/** Our own links whose page is not in src/app. External and mail links are left out. */
export function deadLinks(hrefs: readonly string[]): string[] {
  const app = join(process.cwd(), 'src/app')
  return hrefs.filter((href) => {
    if (!href.startsWith('/')) return false
    const path = href.replace(/[?#].*$/, '')
    return !['', '(main)'].some((group) => existsSync(join(app, group, path, 'page.tsx')))
  })
}
