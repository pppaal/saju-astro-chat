import type { DayPicture } from '../coupleReport/types'

/** Two printing inks and the stock they are printed on. */
export interface DayField {
  /** The colour of the paper under the drawing. */
  field: string
  /** The pen, and any words on this colour: at least 4.5 to 1 against the field. */
  pen: string
  /** The flat second ink. */
  tint: string
}

const CREAM = '#f3ede1'
const INK = '#1e1a16'

/**
 * One colour per element, as on our Instagram cards: wood green, fire red, earth ochre, metal grey,
 * water blue. Each element has two pictures. The big one stands on the deep tone, the small one on
 * the light tone, so a tree beside a flower still looks like two different things.
 */
export const DAY_FIELDS: Record<DayPicture, DayField> = {
  tree: { field: '#2f5d3e', pen: CREAM, tint: '#5f8366' },
  flower: { field: '#8fb287', pen: INK, tint: '#f6efdf' },
  sun: { field: '#9f3721', pen: CREAM, tint: '#cf7a58' },
  candle: { field: '#e2a283', pen: INK, tint: '#c4522f' },
  mountain: { field: '#cf9f3c', pen: INK, tint: '#e9cd8e' },
  garden: { field: '#e5cd97', pen: INK, tint: '#bd8a34' },
  steel: { field: '#4b5257', pen: CREAM, tint: '#7f888c' },
  jewel: { field: '#c3c7c5', pen: INK, tint: '#eceeea' },
  river: { field: '#244a74', pen: CREAM, tint: '#56769a' },
  rain: { field: '#a9c1d3', pen: INK, tint: '#5d86ad' },
}

export const DAY_PICTURES = Object.keys(DAY_FIELDS) as DayPicture[]

/** Raise it when a drawing or a colour changes: files under /public stay in the browser for long. */
const DAY_ART_VERSION = 'v1'

/** The drawing as a small static file, made by scripts/site/day-art.ts. */
export const dayArtSrc = (picture: DayPicture) => `/ink/day/${DAY_ART_VERSION}/${picture}.svg`

const INVITE_CARD_VERSION = 'v1'

/** What an invite link shows in a chat, made by scripts/site/couple-invite-card.ts. */
export const inviteCardSrc = (locale: 'en' | 'ko') =>
  `/ink/invite/${INVITE_CARD_VERSION}/${locale}.png`
