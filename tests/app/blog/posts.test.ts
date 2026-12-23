/** Every post has a place in the list, a short name, a drawing and a next step, today and when posts are added. */
import { describe, expect, it } from 'vitest'
import { groupPosts, postArt, postNextStep, shortName } from '@/app/blog/posts'
import { BLOG_WORDS } from '@/app/blog/words'
import { INK_ART_SIZES } from '@/components/site/inkArtFiles'
import { NEXT_STEPS } from '@/components/site/nextSteps'
import { blogPosts } from '@/data/blog-posts'
import { getCategoryRoute } from '@/lib/constants/routes'

const { guides, cards, pillars } = groupPosts(blogPosts)
const bySlug = (slug: string) => blogPosts.find((post) => post.slug === slug)!

describe('the posts of the blog', () => {
  it('stand in the list once each', () => {
    const listed = [...guides, ...[...cards, ...pillars].flatMap((group) => group.posts)]
    expect(listed.map((post) => post.slug).sort()).toEqual(
      blogPosts.map((post) => post.slug).sort()
    )
  })

  it('make 78 cards in five groups and 60 day pillars in five', () => {
    expect(cards.map(({ id, posts }) => [id, posts.length])).toEqual([
      ['major', 22],
      ['wands', 14],
      ['cups', 14],
      ['swords', 14],
      ['pentacles', 14],
    ])
    expect(pillars.map(({ id, posts }) => [id, posts.length])).toEqual([
      ['wood', 12],
      ['fire', 12],
      ['earth', 12],
      ['metal', 12],
      ['water', 12],
    ])
    for (const { id } of [...cards, ...pillars]) {
      expect(BLOG_WORDS.en.groups[id], id).toBeTruthy()
      expect(BLOG_WORDS.ko.groups[id], id).toBeTruthy()
    }
  })

  it('start with the featured guide, then the newest', () => {
    expect(guides[0].featured).toBe(true)
    const dates = guides.filter((post) => !post.featured).map((post) => post.date)
    expect(dates).toEqual([...dates].sort().reverse())
  })

  it('have a drawing that exists', () => {
    for (const post of blogPosts) expect(INK_ART_SIZES[postArt(post)], post.slug).toBeTruthy()
    expect(postArt(bySlug('the-fool-tarot-card-meaning'))).toBe('cliff')
    expect(postArt(bySlug('ace-of-cups-tarot-card-meaning'))).toBe('cup')
    expect(postArt({ slug: 'a-day-pillar-metal-sheep', category: 'Saju' })).toBe('goat')
    expect(postArt({ slug: 'something-new', category: 'Saju' })).toBe('book')
  })

  it('go by a short name in the folds, no two the same', () => {
    for (const locale of ['en', 'ko'] as const) {
      const names = [...cards, ...pillars]
        .flatMap((group) => group.posts)
        .map((post) => shortName(post, locale))
      expect(new Set(names.map(({ label }) => label)).size).toBe(138)
      for (const { label } of names) expect(label).not.toMatch(/Meaning|Pillar|의미|—/)
    }
    expect(shortName(bySlug('the-fool-tarot-card-meaning'), 'en')).toEqual({ label: 'The Fool' })
    expect(shortName(bySlug('gapja-day-pillar-wood-rat'), 'en')).toEqual({
      label: 'Gapja',
      note: 'Wood Rat',
    })
  })

  it('lead to the one next step that fits what they are about', () => {
    const steps = (slug: string) => postNextStep(bySlug(slug))
    expect(steps('the-fool-tarot-card-meaning')).toBe('cards')
    expect(steps('gapja-day-pillar-wood-rat')).toBe('calendar')
    expect(steps('what-is-saju-four-pillars-destiny')).toBe('calendar')
    expect(steps('understanding-western-astrology-birth-chart')).toBe('ask')
    expect(steps('compatibility-astrology-relationship-guide')).toBe('match')
    expect(postNextStep({ slug: 'saju-2026-year-of-the-horse', category: 'Saju' })).toBe('year')
  })

  it('have words for the quieter link under it, the page of the topic', () => {
    for (const post of blogPosts) {
      const topicPage = getCategoryRoute(post.category)
      if (NEXT_STEPS[postNextStep(post)].href === topicPage) continue
      expect(BLOG_WORDS.en.also[topicPage], post.slug).toBeTruthy()
      expect(BLOG_WORDS.ko.also[topicPage], post.slug).toBeTruthy()
    }
  })
})
