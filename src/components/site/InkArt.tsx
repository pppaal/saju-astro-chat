import { INK_ART_FOLDER, INK_ART_SIZES } from './inkArtFiles'

export type InkArtName = keyof typeof INK_ART_SIZES

export interface InkArtProps {
  name: InkArtName
  /** Height on the page in px. The width follows the drawing. */
  height: number
  /** Only when the drawing says something the words around it don't. Leave out for decoration. */
  alt?: string
  /** For a drawing in the first screen. Others load when they come near. */
  first?: boolean
}

/** One of the site's ink drawings, as a small cached file. The space is kept free while it loads. */
export function InkArt({ name, height, alt = '', first = false }: InkArtProps) {
  const [w, h] = INK_ART_SIZES[name]
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a 4 to 14 KB SVG needs no image service
    <img
      src={`${INK_ART_FOLDER}/${name}.svg`}
      width={Math.round((height * w) / h)}
      height={height}
      alt={alt}
      loading={first ? 'eager' : 'lazy'}
      decoding="async"
      draggable={false}
    />
  )
}
