/** Paints the picture on the visitor's own device. Nothing about the two people leaves it. */
import { layoutArgument, type ArgumentPictureText } from './argument'
import { dayArtSrc } from './fields'
import {
  layoutPicture,
  type Measure,
  type PictureFont,
  type PictureFormat,
  type PictureText,
} from './layout'

/** Loads one drawing. The browser has it already: the page shows the same file. */
async function loadArt(src: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

/** An element of the page in each of its two fonts: the names of the files change with every build. */
export type WrittenIn = Record<PictureFont, Element>

/** The headline over its two drawings, or what is said and heard in an argument. */
export type AnyPictureText = PictureText | ArgumentPictureText

export async function drawPicture(
  format: PictureFormat,
  text: AnyPictureText,
  writtenIn: WrittenIn
): Promise<Blob> {
  const families = {
    serif: getComputedStyle(writtenIn.serif).fontFamily,
    sans: getComputedStyle(writtenIn.sans).fontFamily,
  }
  const fontOf = (font: PictureFont, size: number, weight: number) =>
    `${weight} ${size}px ${families[font]}`

  // Without this the first picture would come out in a stand-in font. Only the page's own font is asked
  // for: load() fails as soon as one of the stand-ins after it is missing, and Android has none of them.
  const own = (font: string) => document.fonts.load(font.split(',')[0])
  await Promise.allSettled([
    own(fontOf('serif', 60, 500)),
    own(fontOf('sans', 34, 400)),
    own(fontOf('sans', 34, 600)),
  ])
  const canvas = document.createElement('canvas')
  const pen = canvas.getContext('2d')
  if (!pen) throw new Error('no canvas')

  const measure: Measure = (part, font, size, weight) => {
    pen.font = fontOf(font, size, weight)
    return pen.measureText(part).width
  }
  const { width, height, drawn } =
    'says' in text ? layoutArgument(format, text, measure) : layoutPicture(format, text, measure)
  const art = new Map(
    await Promise.all(
      text.pictures.map(async (picture) => [picture, await loadArt(dayArtSrc(picture))] as const)
    )
  )

  canvas.width = width
  canvas.height = height
  for (const part of drawn) {
    if (part.what === 'box') {
      pen.fillStyle = part.colour
      pen.fillRect(part.x, part.y, part.width, part.height)
    } else if (part.what === 'frame') {
      pen.strokeStyle = part.colour
      pen.lineWidth = 5
      pen.setLineDash([26, 18])
      pen.strokeRect(part.x, part.y, part.width, part.height)
    } else if (part.what === 'art') {
      const image = art.get(part.picture)
      if (image) pen.drawImage(image, part.x, part.y, part.size, part.size)
    } else {
      pen.fillStyle = part.colour
      pen.font = fontOf(part.font, part.size, part.weight)
      pen.textAlign = part.align
      pen.fillText(part.text, part.x, part.y)
    }
  }
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no picture'))), 'image/png')
  )
}
