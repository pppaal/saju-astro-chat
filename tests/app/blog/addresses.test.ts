/** Every post links to a page that opens. The 78 card posts are read at their card page. */
import { describe, expect, it } from 'vitest'
import { postHref } from '@/app/blog/posts'
import { blogPosts } from '@/data/blog-posts'
import { ALL_CARD_SLUGS } from '@/lib/tarot/cardPages'

describe('the address of a post', () => {
  it('is the card page for a card, and a page of the blog for the rest', () => {
    const all = blogPosts.map(postHref)
    const inCards = all.filter((href) => href.startsWith('/tarot/cards/'))
    expect(inCards.sort()).toEqual(ALL_CARD_SLUGS.map((slug) => `/tarot/cards/${slug}`).sort())
    expect(all.filter((href) => href.startsWith('/blog/')).length).toBe(blogPosts.length - 78)
    expect(postHref({ slug: 'gapja-day-pillar-wood-rat' })).toBe('/blog/gapja-day-pillar-wood-rat')
    expect(postHref({ slug: 'tarot-card-meanings-beginners-guide' })).toBe(
      '/blog/tarot-card-meanings-beginners-guide'
    )
  })
})
