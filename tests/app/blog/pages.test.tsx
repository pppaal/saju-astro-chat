/** The blog list and an article as a visitor and a search engine get them from the server. */
import { cleanup, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  usePathname: () => '/blog',
  notFound: () => {
    throw new Error('not found')
  },
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`)
  },
}))
vi.mock('@/components/seo/SEO', async (original) => ({
  ...(await original<typeof import('@/components/seo/SEO')>()),
  getServerLocale: async () => 'en',
}))

import BlogPostPage from '@/app/blog/[slug]/page'
import BlogPage from '@/app/blog/page'
import { postHref } from '@/app/blog/posts'
import { ToastProvider } from '@/components/ui/Toast'
import { blogPosts } from '@/data/blog-posts'
import { I18nProvider } from '@/i18n/I18nProvider'

const show = (page: ReactNode) =>
  render(
    <I18nProvider initialLocale="en">
      <ToastProvider>{page}</ToastProvider>
    </I18nProvider>
  )
const article = (slug: string) => BlogPostPage({ params: Promise.resolve({ slug }) })
const hrefs = (box: HTMLElement) =>
  within(box)
    .getAllByRole('link', { hidden: true })
    .map((a) => a.getAttribute('href'))

afterEach(cleanup)

describe('/blog', () => {
  it('links every post once, also the ones in closed folds', async () => {
    show(await BlogPage())
    const posts = hrefs(document.querySelector('main')!).filter((href) =>
      /^\/(blog|tarot\/cards)\//.test(href ?? '')
    )
    expect([...posts].sort()).toEqual(blogPosts.map(postHref).sort())
  })

  it('has the guides right under the title, before the folds', async () => {
    show(await BlogPage())
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Insights & Guides')
    expect(hrefs(document.querySelector('main')!).slice(0, 3)).toEqual([
      '#tarot-cards',
      '#day-pillars',
      `/blog/${blogPosts.find((post) => post.featured)!.slug}`,
    ])
  })
})

describe('/blog/[slug]', () => {
  it('shows the text, who wrote it and when, one next step and related articles', async () => {
    const post = blogPosts.find(({ slug }) => slug === 'tarot-card-meanings-beginners-guide')!
    show(await article(post.slug))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(post.title)
    expect(document.querySelector('time')?.getAttribute('datetime')).toBe(post.date)
    const main = within(screen.getByRole('main'))
    const writer = main.getByRole('link', { name: 'DestinyPal' })
    expect(writer.parentElement?.textContent).toBe('By DestinyPal')
    expect(writer.getAttribute('href')).toBe('/about')
    expect(main.getByRole('link', { name: 'Blog' }).getAttribute('href')).toBe('/blog')
    expect(screen.getByRole('link', { name: 'Ask the cards' }).getAttribute('href')).toBe('/tarot')
    const related = screen.getByRole('region', { name: 'Related articles' })
    expect(hrefs(related)).toHaveLength(3)
    expect(hrefs(related)).not.toContain(postHref(post))
    expect(hrefs(related).join()).not.toContain('tarot-card-meaning,')
    const types = [...document.querySelectorAll('script[type="application/ld+json"]')].map(
      (script) => JSON.parse(script.textContent ?? '{}')['@type']
    )
    expect(types).toEqual(['Article', 'BreadcrumbList'])
  })

  it('answers "not found" for an address nobody wrote, and sends old topics to the list', async () => {
    await expect(article('no-such-post')).rejects.toThrow('not found')
    await expect(article('iching-beginners-guide-hexagrams')).rejects.toThrow('redirect /blog')
  })
})
