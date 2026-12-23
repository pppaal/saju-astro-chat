// Presses the pictures of the ink deck (src/lib/tarot/inkDeck), so that a page shows a card with a
// plain <img> and no drawing code reaches the browser.
//
//   npx tsx scripts/tarot/ink-card-pictures.ts                             all 78, into public/
//   npx tsx scripts/tarot/ink-card-pictures.ts --deck <folder> --out <folder> 0 9 24
//
// writes a large and a small webp per card, at the addresses src/lib/tarot/cardPicture.ts gives them.
// With all 78 in place, set CARD_LOOK in that file to 'ink'. When a card is drawn anew, raise the
// number in INK_FOLDER there first: browsers keep the old picture for a year.
//
// The deck draws on a browser canvas, so this starts a browser: the one Playwright brings, or the one
// at CHROMIUM_PATH.

import { existsSync } from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import ts from 'typescript'
import { CARD_COUNT, cardPicture } from '@/lib/tarot/cardPicture'

const ROOT = resolve(__dirname, '../..')
const FONT = join(ROOT, 'src/lib/social/cardDesign/ink/fonts/InkSerif-500.ttf')
const QUALITY = { large: 72, small: 78 } as const

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    deck: { type: 'string', default: join(ROOT, 'src/lib/tarot/inkDeck') },
    out: { type: 'string', default: join(ROOT, 'public') },
  },
})
const deck = resolve(values.deck)
const out = resolve(values.out)
const cardIds = positionals.length
  ? positionals.map(Number)
  : Array.from({ length: CARD_COUNT }, (_, id) => id)

/** Nobody else sees this address: every request to it is answered below. */
const HOME = 'http://ink.deck/'
const PAGE = `<!doctype html><script type="module">
  import { inkIdOf } from '/ids'
  import { drawInk, INK_PRESS_FONT, makeCanvas } from '/press'
  document.fonts.add(await new FontFace(INK_PRESS_FONT, 'url(/font)', { weight: '500' }).load())
  window.pressCard = async (cardId, width, height) => {
    const { default: card } = await import('/cards/' + inkIdOf(cardId))
    const canvas = makeCanvas(width, height)
    drawInk(canvas.getContext('2d'), card, 0, 0, width)
    return canvas.toDataURL('image/png')
  }
</script>`

/** The deck is written in TypeScript: the browser gets each file as a plain module. */
async function deckFile(path: string): Promise<string> {
  const code = await readFile(join(deck, `${path.replace(/\.ts$/, '')}.ts`), 'utf8')
  return ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText
}

async function main() {
  if (!existsSync(join(deck, 'press.ts'))) throw new Error(`There is no ink deck in ${deck}`)
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  try {
    const page = await browser.newPage()
    await page.route(`${HOME}**`, async (route) => {
      const path = new URL(route.request().url()).pathname
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: PAGE })
      if (path === '/font') return route.fulfill({ body: await readFile(FONT) })
      return deckFile(path).then(
        (body) => route.fulfill({ contentType: 'text/javascript', body }),
        () => route.fulfill({ status: 404 })
      )
    })
    await page.goto(HOME)
    await page.waitForFunction('window.pressCard', null, { timeout: 20_000 })

    let bytes = 0
    for (const id of cardIds) {
      const [large, small] = (['large', 'small'] as const).map((s) => cardPicture(id, s, 'ink'))
      if (!large || !small) throw new Error(`There is no card ${id}`)
      const url = await page.evaluate<string>(
        `window.pressCard(${id}, ${large.width}, ${large.height})`
      )
      const png = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
      for (const [size, { src, width, height }] of Object.entries({ large, small })) {
        const file = join(out, src)
        await mkdir(dirname(file), { recursive: true })
        const { size: written } = await sharp(png)
          .resize(width, height)
          .webp({ quality: QUALITY[size as keyof typeof QUALITY], effort: 6 })
          .toFile(file)
        bytes += written
      }
      process.stdout.write(`  ${large.src}\n`)
    }
    process.stdout.write(`  ${cardIds.length} cards, ${Math.round(bytes / 1024)} KB\n`)
  } finally {
    await browser.close()
  }
}

main().catch((err: unknown) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`)
  process.exitCode = 1
})
