// src/lib/social/toon/pipeline/day.ts
//
// What the owner sees of one day of comics, with the example card and the written post beside them, and the two
// buttons. Texts of the screen live in src/app/admin/social/ToonPanel.tsx; here are only states.

import { socialDayKey } from '../../dayKey'
import { getDrafts, hasPublishRecord, mutateWithRetry } from '../../draftStore'
import { autoPublishLocales } from '../../publish'
import { markerMapKey, readPublishMarkers, type PublishMarkerMap } from '../../publish/marker'
import { draftRunsDoneFor } from '../../schedule'
import type { DraftExtra, SocialPostDraft, SocialToon } from '../../types'
import { TOON_SERIES, type ToonSeries } from '../types'
import {
  THREADS_DELAY_DAYS,
  extraSwitchedOff,
  shiftDate,
  toonDay,
  toonMode,
  toonStart,
  type ToonMode,
} from './config'
import { extraAllowed, releases, toonAllowed } from './pick'
import { TOON_STORY_PART, toonPictureUrl, toonPictureUrls } from './urls'

/**
 * waiting = needs the owner's tap · planned = will be posted · posted · dropped = the owner took it out
 * check = asked for, but no clear answer whether it went out; it is not tried again · no = will not be posted
 * (the day is over, or the comics are switched off)
 */
export type ToonState = 'waiting' | 'planned' | 'posted' | 'dropped' | 'check' | 'no'

export interface ToonView {
  id: string
  on: SocialToon['on']
  series: ToonSeries
  title: string
  caption: string
  tags: string[]
  pictures: string[]
  /** the 9:16 picture that goes into the Story once the comic is out (Instagram only) */
  story?: string
  state: ToonState
  /** address of the post */
  url?: string
  /** the last try failed (it is tried again while the state is 'planned') */
  failed?: boolean
  choice?: SocialToon['choice']
  /** What the AI said about the drawn pictures. */
  look?: SocialToon['look']
}

/** The example card and the written post of the day, beside the comics. */
export interface ExtraView {
  id: string
  on: DraftExtra['on']
  kind: DraftExtra['kind']
  label: DraftExtra['label']
  /** The whole text of the post. */
  caption: string
  /** Address of the drawn card. Only for 'product'. */
  picture?: string
  /** 'waiting' while the sales AI is off or stopped and the owner has not tapped. */
  state: ToonState
  url?: string
  failed?: boolean
  choice?: DraftExtra['choice']
}

export interface ToonDayView {
  date: string
  /** the switch today: null = off */
  mode: ToonMode | null
  start: string
  /** 1 = first day; null = not a comics day */
  day: number | null
  /** SOCIAL_AUTO_PUBLISH: without it nothing is posted by itself */
  autoPublish: boolean
  /** the runs that make the comics of this day are over: what is missing now stays missing */
  runsOver: boolean
  comics: ToonView[]
  /** Instagram before Threads, the card before the text. Their buttons are the ones of the comics (chooseToon). */
  extras: ExtraView[]
}

/** Where a post stands. `may`: nothing but the time keeps it from going out. */
function stateOf(
  d: SocialPostDraft,
  on: SocialToon['on'],
  choice: 'ok' | 'drop' | undefined,
  markers: PublishMarkerMap,
  may: boolean | null
): { state: ToonState; url?: string; failed?: boolean } {
  const v = d.variants.find((x) => x.platform === on)
  const marker = markers.get(markerMapKey(d.id, on))
  const url = v?.publishedUrl ?? marker?.url
  const out = v?.publishedAt || v?.externalId || v?.publishedUrl || (marker && !marker.pending)
  let state: ToonState
  if (out) state = 'posted'
  else if (choice === 'drop' || d.status === 'rejected') state = 'dropped'
  else if (v?.publishUncertain || marker) state = 'check'
  else if (may === null) state = 'no'
  else state = may ? 'planned' : 'waiting'
  return { state, ...(url ? { url } : {}), ...(v?.publishError ? { failed: true } : {}) }
}

const variantOf = (d: SocialPostDraft, on: SocialToon['on']) =>
  d.variants.find((v) => v.platform === on)

export async function readToonDay(date: string, now: Date = new Date()): Promise<ToonDayView> {
  const drafts = (await getDrafts(date)).filter((d) => d.toon || d.extra)
  const [markers, may] = await Promise.all([
    readPublishMarkers(drafts, ['instagram', 'threads']),
    releases(now),
  ])
  const plan = toonDay(date)
  const over = date < socialDayKey(now)
  const comics = drafts.flatMap((d): ToonView[] => {
    const { toon } = d
    if (!toon) return []
    const v = variantOf(d, toon.on)
    return [
      {
        id: d.id,
        on: toon.on,
        series: toon.series,
        title: toon.post.script.title,
        caption: v?.caption ?? '',
        tags: v?.hashtags ?? [],
        pictures: toonPictureUrls({ date: d.date, id: d.id, pictures: toon.pictures }),
        ...(toon.on === 'instagram'
          ? { story: toonPictureUrl(d.date, d.id, TOON_STORY_PART) }
          : {}),
        ...stateOf(
          d,
          toon.on,
          toon.choice,
          markers,
          !plan || over ? null : toonAllowed(d, plan.mode, may.comics)
        ),
        ...(toon.choice ? { choice: toon.choice } : {}),
        ...(toon.look ? { look: toon.look } : {}),
      },
    ]
  })
  const extras = drafts.flatMap((d): ExtraView[] => {
    const { extra } = d
    if (!extra) return []
    return [
      {
        id: d.id,
        on: extra.on,
        kind: extra.kind,
        label: extra.label,
        caption: variantOf(d, extra.on)?.caption ?? '',
        ...(extra.card ? { picture: toonPictureUrl(d.date, d.id, 0) } : {}),
        ...stateOf(
          d,
          extra.on,
          extra.choice,
          markers,
          !plan || over || extraSwitchedOff(extra.kind) ? null : extraAllowed(d, may.extras)
        ),
        ...(extra.choice ? { choice: extra.choice } : {}),
      },
    ]
  })
  const rank = (c: ToonView) =>
    (c.on === 'instagram' ? 0 : TOON_SERIES.length) + TOON_SERIES.indexOf(c.series)
  const rankExtra = (e: ExtraView) =>
    (e.on === 'instagram' ? 0 : 2) + (e.kind === 'product' ? 0 : 1)
  return {
    date,
    mode: toonMode(),
    start: toonStart(),
    day: plan?.day ?? null,
    autoPublish: autoPublishLocales().length > 0,
    runsOver: draftRunsDoneFor(date, now),
    comics: comics.sort((a, b) => rank(a) - rank(b)),
    extras: extras.sort((a, b) => rankExtra(a) - rankExtra(b)),
  }
}

/** The comics of a day that go out only after a tap of the owner. */
export async function waitingToons(
  date: string,
  now: Date = new Date()
): Promise<Array<Pick<ToonView, 'on' | 'title'>>> {
  if (!toonDay(date)) return []
  const { comics } = await readToonDay(date, now)
  return comics.filter((c) => c.state === 'waiting').map(({ on, title }) => ({ on, title }))
}

/** The owner's answer on one draft. A post that is out stays as it is; only the answer is kept. */
function withChoice(d: SocialPostDraft, choice: 'ok' | 'drop'): SocialPostDraft {
  return {
    ...d,
    ...(d.toon ? { toon: { ...d.toon, choice } } : {}),
    ...(d.extra ? { extra: { ...d.extra, choice } } : {}),
    ...(hasPublishRecord(d)
      ? {}
      : { status: choice === 'ok' ? ('approved' as const) : ('rejected' as const) }),
    updatedAt: new Date().toISOString(),
  }
}

/** Is the answer really in the store? (A write that the store refused leaves the old answer there.) */
async function stored(
  date: string,
  is: (d: SocialPostDraft) => boolean,
  choice: 'ok' | 'drop'
): Promise<boolean> {
  const hits = (await getDrafts(date)).filter(is)
  return hits.length > 0 && hits.every((d) => (d.toon ?? d.extra)?.choice === choice)
}

/** The example card of this day on the other platform, when it is the same one and not out yet. */
const sameCardAs =
  (hit: SocialPostDraft) =>
  (d: SocialPostDraft): boolean => {
    const [a, b] = [hit.extra?.card, d.extra?.card]
    return Boolean(a && b && a.title === b.title && a.who === b.who) && !hasPublishRecord(d)
  }

/**
 * The two buttons, for a comic, an example card and a written post alike. One thing gets one answer: what he says about
 * the example card counts for the same card on the other platform, and what he says about an Instagram comic counts for
 * its Threads post two days later (one that exists already is changed here, a later one takes the answer over when it
 * is made).
 */
export async function chooseToon(
  date: string,
  id: string,
  choice: 'ok' | 'drop'
): Promise<'saved' | 'not_found' | 'not_saved'> {
  const found: { draft?: SocialPostDraft; ran: boolean } = { ran: false }
  const { saved } = await mutateWithRetry(date, (drafts) => {
    found.ran = true
    const hit = drafts.find((d) => d.id === id && (d.toon || d.extra))
    found.draft = hit
    if (!hit) return null
    const same = sameCardAs(hit)
    return drafts.map((d) => (d === hit || same(d) ? withChoice(d, choice) : d))
  })
  if (!saved) return found.ran && !found.draft ? 'not_found' : 'not_saved'
  if (!(await stored(date, (d) => d.id === id, choice))) return 'not_saved'
  const comic = found.draft?.toon
  if (comic?.on === 'instagram') {
    const isTwin = (d: SocialPostDraft) => d.toon?.comic === comic.comic && !hasPublishRecord(d)
    const later = shiftDate(date, THREADS_DELAY_DAYS)
    if ((await getDrafts(later)).some(isTwin)) {
      const twin = await mutateWithRetry(later, (drafts) =>
        drafts.some(isTwin) ? drafts.map((d) => (isTwin(d) ? withChoice(d, choice) : d)) : null
      )
      if (!twin.saved || !(await stored(later, isTwin, choice))) return 'not_saved'
    }
  }
  return 'saved'
}
