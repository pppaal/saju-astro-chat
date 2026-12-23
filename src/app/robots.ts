import type { MetadataRoute } from 'next'
import { KO_ENABLED } from '@/i18n/localeSwitch'

/**
 * Closed to every robot. A rule holds for every address that starts with it.
 *
 * - Our styles and scripts (/_next/) must stay open. Google draws a page before it reads it. Without them it
 *   saw 6 words on /destiny instead of 243.
 * - A robot that may not open a page can't see its do-not-show tag, and may still list the bare address. So
 *   the pages with that tag stay open: /auth/…, /profile, /success, /offline, /api-docs, /tarot/history,
 *   /year-report, /r/… . Keep the last slash of the lines below: '/profile/' leaves /profile itself open.
 * - Closed all the same, because the text is private: /admin/ and /shared/ (one person's reading).
 *   Guards: tests/app/robots.test.ts, tests/app/ownAddress.guard.test.ts
 */
const PRIVATE_PATHS = [
  '/api/',
  '/admin/',
  '/private/',
  '/profile/',
  '/success/',
  '/api-docs/',
  '/offline/',
  '/shared/',
  '/tarot/history/',
]

/**
 * Robots of AI services. They may read what people may read, so that answers can name us and link to us.
 * The '*' rule already lets them in. Naming them says that we mean it.
 * Names from the services' own pages, checked on 23 December 2026.
 */
const AI_ROBOTS = [
  'GPTBot', // OpenAI, training
  'OAI-SearchBot', // ChatGPT search
  'ChatGPT-User', // a person asked ChatGPT to open a page
  'ClaudeBot', // Anthropic, training
  'Claude-SearchBot', // Claude search
  'Claude-User', // a person asked Claude to open a page
  'PerplexityBot', // Perplexity search
  'Perplexity-User', // a person asked Perplexity to open a page
  'Google-Extended', // Gemini app and training. AI Overviews in Google Search follow Googlebot, not this name
  'Applebot-Extended', // Apple, training
  'CCBot', // Common Crawl, a public copy of the web that many services use
]

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'
  // The Korean addresses (/ko/…) open the same pages, so they get the same rules. Off while the site is
  // English only: then /ko/… forwards to the English address.
  const disallow = KO_ENABLED
    ? [...PRIVATE_PATHS, ...PRIVATE_PATHS.map((path) => `/ko${path}`)]
    : PRIVATE_PATHS

  return {
    rules: ['*', ...AI_ROBOTS].map((userAgent) => ({ userAgent, allow: '/', disallow })),
    sitemap: `${baseUrl}/sitemap.xml`,
  }
}
