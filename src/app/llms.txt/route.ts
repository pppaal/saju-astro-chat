// /llms.txt: what DestinyPal is, in plain text, for AI helpers that open it when a person asks about us.
// The layout of the file follows https://llmstxt.org.
//
// Prices and names come from code, so they can't go stale. Every line has to be true, and every address has to
// be in the page list (sitemap.ts). Guard: tests/app/llmsTxt.test.ts
//
// Search engines say that they don't read this file. Don't stuff it for them.

import { KO_ENABLED } from '@/i18n/localeSwitch'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { founder } from '@/lib/config/founder'
import { BONUS_CREDIT_EXPIRATION_MONTHS, CREDIT_PACKS, formatPrice } from '@/lib/config/pricing'
import { SIGNUP_BONUS_CREDITS, SIGNUP_BONUS_VALID_DAYS } from '@/lib/config/signupBonus'
import { isYearReportEnabled, YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'

export const dynamic = 'force-static'

const BASE = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

const credits = (n: number) => `${n} ${n === 1 ? 'credit' : 'credits'}`

const link = (name: string, path: string, note?: string) =>
  `- [${name}](${BASE}${path})${note ? `: ${note}` : ''}`

function priceSentence(): string {
  const packs = Object.values(CREDIT_PACKS)
    .filter((pack) => !pack.firstPurchaseOnly)
    .sort((a, b) => a.credits - b.credits)
  const [first, last] = [packs[0], packs[packs.length - 1]].map(
    (pack) => `${credits(pack.credits)} for ${formatPrice(pack.pricing.usd, 'USD', 'en')}`
  )
  return `Credits come in one-time packs, from ${first} to ${last}. There is no subscription. These parts need a free account; you can sign in with Google. A new account starts with ${credits(SIGNUP_BONUS_CREDITS)}, which last ${SIGNUP_BONUS_VALID_DAYS} days. Credits you buy last ${BONUS_CREDIT_EXPIRATION_MONTHS} months.`
}

function llmsText(): string {
  const {
    tarotReading: tarot,
    tarotFollowup,
    counselorTurn,
    compatibilityTurn,
    yearReport,
  } = CREDIT_COSTS
  const year = YEAR_REPORT_TARGET_YEAR
  // While its sale is switched off, the page of the year calendar answers 404.
  const yearOpen = isYearReportEnabled()

  const lines: (string | null)[] = [
    '# DestinyPal',
    '',
    `> DestinyPal (also written Destiny Pal) is a website that reads your birth date in two old ways, Korean saju (the Four Pillars of Destiny) and Western astrology. It shows your good days, your take-it-easy days and the reason for each. The calendar is free and needs no sign-in. The site is in English${KO_ENABLED ? ' and Korean' : ''}.`,
    '',
    founder ? `DestinyPal was founded by ${founder.name}. ${founder.line.en}`.trim() : null,
    founder ? '' : null,
    'A destiny calendar marks your good days and your take-it-easy days for the month, worked out from your birth date.',
    '',
    // The calendar counts its days by the clock of the place where it is read, so another time zone can give another mark.
    'How the calendar is worked out: a fixed set of rules reads each day, not an AI, so the same birth details, read in the same time zone, give the same calendar. The 8 strongest signals of a day, from saju and from astrology, set its mark. About 9 of 10 parts of a typical mark come from saju; astrology adds the rest. Each day is compared with your other days in the same month, not with other people.',
    '',
    `What an AI writes: the counselor answers, the tarot readings, the text for the card of the day${yearOpen ? ` and the text of the paid ${year} calendar` : ''}. The charts and the dates it uses come from our code, by fixed rules.`,
    '',
    'Saju, astrology and tarot are old traditions, not science. DestinyPal is not related to the video game Destiny.',
    '',
    '## Free, no sign-in',
    '',
    link(
      'Your good days this month',
      '/calendar',
      'a calendar from your birth date, with the reason for each day'
    ),
    yearOpen
      ? link(
          `A first look at your ${year}`,
          `/${year}`,
          `your first key weeks of the year, with the reasons; the whole year costs ${credits(yearReport)}`
        )
      : null,
    link(
      'Korean destiny reading',
      '/integrated-report',
      'your saju and your Western birth chart, side by side'
    ),
    link('Your life on one curve', '/destiny', '10-year cycles and the next turning point'),
    link('How two people match', '/compatibility/free', 'from two birth dates'),
    link('One tarot card for today', '/tarot/daily'),
    link('What the 78 tarot cards mean', '/tarot/cards'),
    link('The 12 Korean zodiac animals today', '/fortune'),
    link('Pairs of zodiac animals', '/compatibility/zodiac'),
    link('The free readings on one page', '/free'),
    '',
    '## Paid with credits',
    '',
    priceSentence(),
    '',
    link(
      'Ask the AI counselor about your chart',
      '/destiny-counselor',
      `${credits(counselorTurn)} for each question`
    ),
    link(
      'Ask the AI counselor about the two of you',
      '/compatibility/counselor',
      `${credits(compatibilityTurn)} for each question`
    ),
    link(
      'Ask the tarot cards a question',
      '/tarot',
      `${credits(tarot.small)}, or ${credits(tarot.large)} from ${tarot.largeSpreadMinCards} cards on; ${credits(tarotFollowup)} for each question after that`
    ),
    '',
    '## About',
    '',
    link(founder ? 'What DestinyPal is and who founded it' : 'What DestinyPal is', '/about'),
    link('Prices', '/pricing'),
    link('Questions and answers', '/faq'),
    link('How the calendar decides', '/calendar/how'),
    link('Articles', '/blog'),
    link('Contact', '/contact', 'write to us by email; we reply within two business days'),
    '',
    '## Policies',
    '',
    link('Terms', '/policy/terms'),
    link('Privacy', '/policy/privacy'),
    link('Refunds', '/policy/refund'),
  ]
  return `${lines.filter((line) => line !== null).join('\n')}\n`
}

export function GET() {
  return new Response(llmsText(), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=86400',
    },
  })
}
