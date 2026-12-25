// Keeps the site looking like one site. It reads the shared parts, every converted page and every
// error, "not found" and loading screen that stands in a SitePage, with the components they bring
// along, and fails when one of them makes up its own colour, font, header, footer or button.
// Failing here? Use a part from src/components/site or a variable from tokens.css (what is there:
// the comments in each file). Exceptions are in ALLOWED, and stay few.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CONVERTED_PATHS } from '@/components/site/convertedPaths'
import { INK_ART_FOLDER } from '@/components/site/inkArtFiles'
import * as ink from '@/lib/social/cardDesign/ink/tokens'
import { OFFLINE_ART } from '@/lib/pwa/offlineArt'
import { bakeDrawing, DRAWINGS, type DrawingName } from '../../../scripts/site/ink-art'

const ROOT = resolve(__dirname, '../../..')
const SITE = join(ROOT, 'src/components/site')

const COLOUR_WORDS =
  'white|black|red|gold|gray|grey|silver|beige|ivory|navy|blue|green|yellow|orange|purple|pink|brown'
const TAILWIND_COLOURS =
  'black|white|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'

const RULES = {
  colour: [
    /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/i,
    /\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/i,
    new RegExp(
      `\\b(?:bg|text|border|from|via|to|ring|fill|stroke|outline|decoration|divide|accent|caret)-(?:${TAILWIND_COLOURS})(?:-\\d{2,3})?\\b`
    ),
    new RegExp(
      `(?:color|background|border[\\w-]*|fill|stroke|outline)['"]?\\s*:[^;,}\\n]*\\b(?:${COLOUR_WORDS})\\b`,
      'i'
    ),
  ],
  font: [/font-family|fontFamily|next\/font|--font-/, /\bfont-(?:serif|sans|mono)\b/],
  header: [/<header\b|role=["']banner["']/],
  footer: [/<footer\b|role=["']contentinfo["']/],
  button: [/<button\b|role=["']button["']|\bbtn-(?:primary|ghost|soft)\b/],
  glow: [
    /gradient\(|bg-gradient|backdrop-filter|backdrop-blur|text-shadow|box-shadow|(?<![.\w])blur\(/,
  ],
  browserWindow: [/(?<![\w.$])(?:window\.)?(?:alert|confirm|prompt)\(/],
  icon: [/(?![©®™])[\p{Extended_Pictographic}←-⇿✓✕✗]/u],
} satisfies Record<string, RegExp[]>
type Rule = keyof typeof RULES

/** The card table is a drawn scene: paper on a desk, cards that throw a shadow, ink that spreads. Its
 *  words, lines, header, menu and buttons are the site's. */
const CARD_TABLE: Record<string, readonly Rule[]> = {
  // The light over the desk, a thin sheet, and the shadow of a card.
  'src/components/tarot/table/TarotTable.module.css': ['colour', 'glow'],
  'src/components/tarot/table/pilePaint.ts': ['colour'],
  'src/components/tarot/table/bendPaint.ts': ['colour'],
  // The shadow of a lifted card, the ruled line to write on, and cards that go under the buttons.
  'src/components/tarot/table/BendCard.module.css': ['glow'],
  'src/components/tarot/table/StartScreen.module.css': ['glow'],
  'src/components/tarot/table/MixScreen.module.css': ['glow'],
  // The lines run out softly at both ends of their window.
  'src/components/tarot/table/ReadScreen.module.css': ['glow'],
  // Sheets lying on the desk: the kept page and the picture to share.
  'src/components/tarot/table/KeepScreen.module.css': ['glow'],
  'src/components/tarot/table/SharePicture.module.css': ['glow'],
  // One of the three grounds of the picture to share, drawn where no CSS variables work.
  'src/components/tarot/table/drawSharePicture.ts': ['colour'],
  // The slanted hand of the reader, only on the table.
  'src/components/tarot/table/fonts.ts': ['font'],
  // A card, a seat, a word inside a sentence: things to tap which are not buttons.
  'src/components/tarot/table/Press.tsx': ['button'],
  'src/components/tarot/table/ReaderWords.tsx': ['button'],
  'src/components/tarot/table/AnswerScreen.module.css': ['button'],
}

/** The only files that may decide these things. */
const ALLOWED: Record<string, readonly Rule[]> = {
  'src/components/site/tokens.css': ['colour', 'font'],
  'src/components/site/site.module.css': ['font'],
  // These two work without any other file of the site, so also without our fonts and our Button.
  'src/components/site/PlainScreen.tsx': ['font'],
  'src/lib/pwa/offlinePage.ts': ['button'],
  'src/components/site/RootParts.tsx': ['colour'], // the old dark ground, until the last page is converted
  // A whole row and a line of words to tap, which a conversation needs and Button does not have.
  'src/components/counselor/chat/ChatButton.tsx': ['button'],
  // The mark that saved chats and the server know a card answer by. Nobody sees it.
  'src/components/counselor/chat/cardsAsAnswer.ts': ['icon'],
  // The same mark, looked for in the questions of a saved tarot reading.
  'src/app/tarot/[categoryName]/[spreadId]/hooks/useTarotGame.ts': ['icon'],
  'src/components/site/SiteHeader.tsx': ['header'],
  'src/components/site/SiteFooter.tsx': ['footer'],
  'src/components/site/Button.tsx': ['button'],
  // A day of the month, today's card: whole boxes to tap, which Button does not have.
  'src/components/calendar/fortune/Press.tsx': ['button'],
  // The marks of a year (clear, mixed, "your call", closed): colours that stand for something.
  'src/components/yearReport/yearCalendar.module.css': ['colour', 'glow'],
  // The same marks on the pictures to save.
  'src/components/yearReport/shareCardDraw.ts': ['colour'],
  // A month, a day, a line, a word: things to tap which are not buttons.
  'src/components/yearReport/ui.tsx': ['button'],
  // The pictures to save and post: photographed from the page, where CSS variables get lost.
  // The amber story belongs to the calendar of before (OLD_CALENDAR).
  'src/components/share/StoryShareFrame.tsx': ['colour', 'font', 'glow'],
  'src/components/tarot/TarotShareCard.tsx': ['font'],
  'src/components/compatibility/CompatShareCard.tsx': ['font'],
  // The picture a messenger shows beside the link: drawn on the server, where no CSS variables work.
  'src/app/r/[token]/opengraph-image.tsx': ['font'],
  ...CARD_TABLE,
}

const name = (file: string) => relative(ROOT, file)

/** The doors to the calendar of before, behind its switch (CALENDAR_V2=off). Neither they nor what is behind them. */
const OLD_CALENDAR = [
  'src/app/calendar/assembleDayTier.ts',
  'src/app/calendar/assembleTiers.ts',
  'src/app/calendar/loadTierData.ts',
  'src/app/calendar/preview/PreviewClient.tsx',
  'src/app/calendar/preview/tierView.tsx',
  'src/components/calendar/DestinyShellSkeleton.tsx',
  'src/components/calendar/adapters/index.ts',
  'src/components/report/CounselorCTA.tsx',
]

function codeFiles(dir: string, skip: (sub: string) => boolean = () => false): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) return skip(path) ? [] : codeFiles(path, skip)
    return /\.(tsx?|css)$/.test(entry) ? [path] : []
  })
}

function withoutComments(file: string): string {
  return readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"])\/\/.*$/gm, '$1')
}

/** The files of one converted path: its folder, without the routes below it unless it ends in "/*". */
function filesOfPath(path: string): string[] {
  const below = path.endsWith('/*')
  const folder = path.replace(/\/\*$/, '').slice(1)
  const dir = [folder || '(main)', `(main)/${folder}`]
    .map((each) => join(ROOT, 'src/app', each))
    .find((each) => existsSync(each))
  if (!dir) throw new Error(`${path} is in CONVERTED_PATHS, but src/app/${folder} is not there`)
  const isRoute = (sub: string) => ['page.tsx', 'route.ts'].some((f) => existsSync(join(sub, f)))
  return codeFiles(dir, (sub) => !below && isRoute(sub))
}

/** Adds the components a page brings along. The shared parts are checked on their own. */
function withImports(files: string[]): string[] {
  const seen = new Set<string>()
  const queue = [...files]
  while (queue.length) {
    const file = queue.pop() as string
    if (seen.has(file) || file.startsWith(SITE) || ENDS.has(file)) continue
    if (OLD_CALENDAR.includes(name(file))) continue
    seen.add(file)
    for (const [, spec] of withoutComments(file).matchAll(
      /(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g
    )) {
      const base = spec.startsWith('.')
        ? resolve(dirname(file), spec)
        : /^@\/(?:components|app)\/(?!seo\/|analytics\/)/.test(spec)
          ? join(ROOT, 'src', spec.slice(2))
          : null
      if (!base) continue
      const hit = ['', '.tsx', '.ts', '/index.tsx', '/index.ts']
        .map((end) => base + end)
        .find((p) => existsSync(p) && statSync(p).isFile())
      if (hit) queue.push(hit)
    }
  }
  return [...seen]
}

/** Error, "not found" and loading screens are in no list of paths: using a whole-page part is enough. */
const screens = codeFiles(join(ROOT, 'src/app')).filter((file) =>
  /components\/site\/(?:SitePage|PageLoading|NoticePage|RouteError|PlainScreen)['"]/.test(
    readFileSync(file, 'utf8')
  )
)

/** Screens, windows and cards in the new look that old pages show too. What they import may still be old. */
const EVERYWHERE = [
  'src/app/profile/components/DeleteAccountWindow.tsx',
  'src/components/ErrorBoundary.tsx',
  'src/components/auth/LoginRequiredModal.tsx',
  'src/components/birth/BirthPageError.tsx',
  'src/components/consent/ConsentBanner.tsx',
  'src/components/counselor/ChatErrorFallback.tsx',
  'src/components/legal/LegalConsentWindow.tsx',
  'src/components/push/DailyFortunePushBanner.tsx',
  'src/components/pwa/PWAInstallPrompt.tsx',
  'src/components/ui/CreditDepletedModal.tsx',
  'src/components/ui/CreditRewardModal.tsx',
  'src/components/ui/PromptWindow.tsx',
  'src/components/ui/Toast.tsx',
  'src/lib/pwa/offlinePage.ts',
].map((file) => join(ROOT, file))

/** Works out numbers and words for several pages and draws nothing. Behind it is the whole calendar. */
const DATA = [join(ROOT, 'src/app/calendar/loadTierData.ts')]

/** Here the reading stops: the files above, and what they import, are not part of the page. */
const ENDS = new Set([...EVERYWHERE, ...DATA])

function breaks(file: string, rule: Rule): string | null {
  const code = withoutComments(file)
  for (const pattern of RULES[rule]) {
    const hit = code.match(pattern)
    if (hit?.index !== undefined) {
      const line = code.slice(code.lastIndexOf('\n', hit.index) + 1).split('\n')[0]
      return `${name(file)}: ${rule}: ${line.trim().slice(0, 120)}`
    }
  }
  return null
}

const checked = [
  ...codeFiles(SITE),
  ...EVERYWHERE,
  ...withImports([...CONVERTED_PATHS.flatMap(filesOfPath), ...screens]),
]

describe('one look', () => {
  it.each(Object.keys(RULES) as Rule[])('nobody makes up their own: %s', (rule) => {
    const found = checked
      .filter((file) => !ALLOWED[name(file)]?.includes(rule))
      .map((file) => breaks(file, rule))
      .filter(Boolean)
    expect(found).toEqual([])
  })

  it('has no exception that is not needed any more', () => {
    for (const [file, rules] of Object.entries(ALLOWED)) {
      for (const rule of rules)
        expect(breaks(join(ROOT, file), rule), `${file}: ${rule}`).not.toBeNull()
    }
  })

  it.each(CONVERTED_PATHS)('%s is really converted: its page stands in a SitePage', (path) => {
    const pages = filesOfPath(path).filter((file) => file.endsWith('/page.tsx'))
    expect(pages.length).toBeGreaterThan(0)
    for (const page of pages) {
      const code = withImports([page]).map(withoutComments).join('\n')
      if (/\bredirect\(/.test(code) && !/<[A-Z]/.test(code)) continue // An old address, sent on.
      expect(code, name(page)).toMatch(/<(?:SitePage|PageLoading|ChatScreen)\b/)
    }
  })
})

describe('colours and drawings come from the ink set', () => {
  it('tokens.css has the same values as the ink cards', () => {
    const css = readFileSync(join(SITE, 'tokens.css'), 'utf8')
    const value = (token: string) => css.match(new RegExp(`--site-${token}: ([^;]+);`))?.[1]
    expect(value('paper')).toBe(ink.PAPER)
    expect(value('paper-deep')).toBe(ink.PAPER_SHADE)
    expect(value('ink')).toBe(ink.INK)
    expect(value('ink-2')).toBe(ink.INK_2)
    expect(value('ink-3')).toBe(ink.INK_3)
    expect(value('seal')).toBe(ink.SEAL)
  })

  it('the drawing files are what scripts/site/ink-art.ts makes', () => {
    const dir = join(ROOT, 'public', INK_ART_FOLDER)
    const names = Object.keys(DRAWINGS) as DrawingName[]
    expect(readdirSync(dir).sort()).toEqual(names.map((n) => `${n}.svg`).sort())
    for (const n of names) {
      expect(readFileSync(join(dir, `${n}.svg`), 'utf8').trim(), n).toBe(bakeDrawing(n).trim())
    }
    expect(OFFLINE_ART.trim(), 'the offline page carries its own').toBe(bakeDrawing('cliff').trim())
  })
})
