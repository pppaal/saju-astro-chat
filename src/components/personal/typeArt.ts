import type { InkArtName } from '@/components/site/InkArt'

/** The ten images saju has for the day a person was born on, in the order of the ten stems. */
const IMAGES: readonly { stem: string; emoji: string; art: InkArtName }[] = [
  { stem: '甲', emoji: '\u{1F333}', art: 'wand' }, // the tall tree
  { stem: '乙', emoji: '\u{1F33F}', art: 'sprout' }, // the climbing vine
  { stem: '丙', emoji: '\u{2600}', art: 'sun' }, // the sun
  { stem: '丁', emoji: '\u{1F56F}', art: 'lantern' }, // the candle
  { stem: '戊', emoji: '\u{26F0}', art: 'mountain' }, // the mountain
  { stem: '己', emoji: '\u{1F33E}', art: 'wheat' }, // the field
  { stem: '庚', emoji: '\u{2694}', art: 'sword' }, // the iron
  { stem: '辛', emoji: '\u{1F48E}', art: 'star' }, // the gem
  { stem: '壬', emoji: '\u{1F30A}', art: 'water' }, // the wide water
  { stem: '癸', emoji: '\u{1F4A7}', art: 'drops' }, // the rain
]

/** The drawing for a day stem, as in "丙". */
export const artOfStem = (stem: string): InkArtName | undefined =>
  IMAGES.find((image) => image.stem === stem)?.art

/** Links that were shared hold an emoji for the same ten images. */
export const artOfEmoji = (emoji: string): InkArtName | undefined =>
  IMAGES.find((image) => emoji.startsWith(image.emoji))?.art
