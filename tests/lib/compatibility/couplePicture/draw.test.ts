/** Drawing the picture on the phone. What it looks like is checked in layout.test.ts. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { drawPicture } from '@/lib/compatibility/couplePicture/draw'
import type { PictureText } from '@/lib/compatibility/couplePicture/layout'

const TEXT: PictureText = {
  pictures: ['flower', 'mountain'],
  captions: ['The Flower', 'The Mountain'],
  kicker: 'Korean compatibility',
  line: 'The Flower has a type, and it’s the Mountain.',
  why: 'One person’s Sun sits on the other’s Venus.',
  site: 'Free at destinypal.com',
}
const pen = {
  font: '',
  fillStyle: '',
  textAlign: '',
  measureText: (words: string) => ({ width: words.length * 20 }),
  fillRect: vi.fn(),
  fillText: vi.fn(),
  drawImage: vi.fn(),
}
const load = vi.fn()
let art: string[] = []

/** An element in a font of the page, with the stand-ins a page names after it. */
function writtenIn(font: string): Element {
  const element = document.createElement('p')
  element.style.fontFamily = `${font}, "${font} Fallback", Georgia, serif`
  return document.body.appendChild(element)
}
const draw = () =>
  drawPicture('story', TEXT, { serif: writtenIn('headline'), sans: writtenIn('text') })

beforeEach(() => {
  art = []
  vi.clearAllMocks()
  load.mockResolvedValue([])
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load } })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(pen as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) =>
    done(new Blob(['png'], { type: 'image/png' }))
  )
  vi.stubGlobal(
    'Image',
    class {
      set src(address: string) {
        art.push(address)
      }
      async decode() {}
    }
  )
})
afterEach(() => {
  document.body.replaceChildren()
  Reflect.deleteProperty(document, 'fonts')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('drawing the picture', () => {
  it('puts both drawings and all words on it', async () => {
    const picture = await draw()
    expect(picture.type).toBe('image/png')
    expect(art).toEqual(['/ink/day/v1/flower.svg', '/ink/day/v1/mountain.svg'])
    expect(pen.drawImage).toHaveBeenCalledTimes(2)
    // A long sentence stands there in several lines.
    const words = pen.fillText.mock.calls.map(([part]) => part).join(' ')
    for (const part of [TEXT.line, TEXT.kicker, TEXT.site, ...TEXT.captions]) {
      expect(words).toContain(part)
    }
  })

  it('waits only for the fonts of the page: Android has none of the stand-ins', async () => {
    // Chrome gives up on the whole call when one of the named stand-ins is missing.
    load.mockImplementation(async (font: string) => {
      if (font.includes('Fallback')) throw new DOMException('A network error occurred.')
      return []
    })
    await draw()
    expect(load.mock.calls.map(([font]) => font)).toEqual([
      '500 60px headline',
      '400 34px text',
      '600 34px text',
    ])
  })

  it('is drawn in a stand-in font when the font of the page did not load', async () => {
    load.mockRejectedValue(new DOMException('A network error occurred.'))
    expect((await draw()).type).toBe('image/png')
  })
})
