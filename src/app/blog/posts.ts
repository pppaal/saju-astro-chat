// What the blog list and the articles need to know about a post beyond its text: its place in the
// list, its short name, its drawing and the one next step that fits. Read from the address of the
// post, because the 78 card posts and the 60 day pillar posts are made from data
// (src/data/seo-posts) and always look the same: 'ace-of-cups-tarot-card-meaning',
// 'gapja-day-pillar-wood-rat'.
import { animalArt } from '@/components/site/animalArt'
import type { InkArtName } from '@/components/site/InkArt'
import type { NextStepTopic } from '@/components/site/nextSteps'
import type { BlogPost } from '@/data/blog-posts'

type PostRef = Pick<BlogPost, 'slug' | 'category'>

const MAJOR_ARCANA: Record<string, InkArtName> = {
  'the-fool': 'cliff',
  'the-magician': 'staff',
  'the-high-priestess': 'book',
  'the-empress': 'wheat',
  'the-emperor': 'throne',
  'the-hierophant': 'key',
  'the-lovers': 'rings',
  'the-chariot': 'chariot',
  strength: 'rose',
  'the-hermit': 'lantern',
  'wheel-of-fortune': 'wheel',
  justice: 'scales',
  'the-hanged-man': 'drops',
  death: 'leaf',
  temperance: 'cups',
  'the-devil': 'lock',
  'the-tower': 'tower',
  'the-star': 'star',
  'the-moon': 'moon',
  'the-sun': 'sun',
  judgement: 'horn',
  'the-world': 'wreath',
}

const SUITS = { wands: 'wand', cups: 'cup', swords: 'sword', pentacles: 'coin' } as const
type Suit = keyof typeof SUITS

const GUIDES: Record<string, InkArtName> = {
  'what-is-saju-four-pillars-destiny': 'key',
  'understanding-western-astrology-birth-chart': 'star',
  'tarot-card-meanings-beginners-guide': 'staff',
  'compatibility-astrology-relationship-guide': 'rings',
  'destiny-map-life-blueprint-guide': 'lantern',
  'tarot-love-reading-complete-guide': 'cup',
  'is-ai-tarot-accurate': 'scales',
  'free-saju-reading-guide': 'book',
}

/** 'ace-of-cups' of 'ace-of-cups-tarot-card-meaning', or null when the post is about something else. */
const cardOf = ({ slug }: PostRef) => slug.match(/^(.+)-tarot-card-meaning$/)?.[1] ?? null
/** 'wood' of 'gapja-day-pillar-wood-rat', or null. */
const pillarOf = ({ slug }: PostRef) => slug.match(/-day-pillar-([a-z]+)-[a-z]+$/)?.[1] ?? null

/** The drawing at the top of the article: the card, the animal its address ends with, or what a guide is about. */
export function postArt(post: PostRef): InkArtName {
  const card = cardOf(post)
  if (card) return MAJOR_ARCANA[card] ?? SUITS[card.replace(/^.*-of-/, '') as Suit]
  return GUIDES[post.slug] ?? animalArt(post.slug.replace(/^.*-/, '')) ?? 'book'
}

/**
 * Where a post is read. The 78 card posts have the same text as the card pages, so their old addresses only
 * forward there (next.config.ts).
 */
export function postHref(post: Pick<BlogPost, 'slug'>): string {
  const card = post.slug.match(/^(.+)-tarot-card-meaning$/)?.[1]
  return card ? `/tarot/cards/${card}` : `/blog/${post.slug}`
}

/** The guides about what saju is. They lead to the free saju reading. */
const SAJU_GUIDES = ['what-is-saju-four-pillars-destiny', 'free-saju-reading-guide']

/** The one next step that fits what the article is about. */
export function postNextStep(post: PostRef): NextStepTopic {
  if (post.category === 'Tarot') return 'cards'
  if (post.category === 'Compatibility') return 'match'
  if (post.category === 'Astrology') return 'ask'
  return SAJU_GUIDES.includes(post.slug) ? 'chart' : 'calendar'
}

export interface PostGroup {
  /** A key of BLOG_WORDS[locale].groups. */
  id: string
  posts: BlogPost[]
}

/** The guides, newest first with the featured one on top, then the cards and the day pillars in their own order. */
export function groupPosts(posts: readonly BlogPost[]): {
  guides: BlogPost[]
  cards: PostGroup[]
  pillars: PostGroup[]
} {
  const group = (ids: string[], idOf: (post: BlogPost) => string | null) =>
    ids.map((id) => ({ id, posts: posts.filter((post) => idOf(post) === id) }))
  return {
    guides: posts
      .filter((post) => !cardOf(post) && !pillarOf(post))
      .sort(
        (a, b) =>
          Number(b.featured ?? false) - Number(a.featured ?? false) || b.date.localeCompare(a.date)
      ),
    cards: group(['major', ...Object.keys(SUITS)], (post) => {
      const card = cardOf(post)
      return card && (card in MAJOR_ARCANA ? 'major' : card.replace(/^.*-of-/, ''))
    }),
    pillars: group(['wood', 'fire', 'earth', 'metal', 'water'], pillarOf),
  }
}

/** 'The Fool' for a card, 'Gapja' with 'Wood Rat' for a day pillar: the title without what they all share. */
export function shortName(
  post: Pick<BlogPost, 'title' | 'titleKo'>,
  locale: 'en' | 'ko'
): { label: string; note?: string } {
  if (locale === 'ko') return { label: post.titleKo.replace(/ 타로 카드 의미.*$| — .*$/, '') }
  const [, pillar, sign] = post.title.match(/^(\S+) \(.+\) Day Pillar: The (.+?) —/) ?? []
  if (pillar) return { label: pillar, note: sign }
  return { label: post.title.replace(/ Tarot Card Meaning.*$/, '') }
}
