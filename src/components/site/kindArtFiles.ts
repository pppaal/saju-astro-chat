import type { KindId } from '@/lib/calendar-engine/plain/plainTypes'

/** New drawings get a new folder, never the same name: browsers keep these files for a year. */
export const KIND_ART_FOLDER = '/ink/kinds/v1'

/** large: 1656 x 842. phone: the same at half the width. small: 288 x 288, another crop with fewer lines. */
export type KindArtSize = 'large' | 'phone' | 'small'

const END: Record<KindArtSize, string> = { large: '', phone: '-828', small: '-small' }

/** Under 19 a date is a close friend and work is school. All other kinds look the same at every age. */
export const kindArtFile = (kind: KindId, size: KindArtSize, young = false): string =>
  `${KIND_ART_FOLDER}/${kind}${young && (kind === 'date' || kind === 'work') ? '-under19' : ''}${END[size]}.webp`
