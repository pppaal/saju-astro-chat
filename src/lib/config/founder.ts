// Who founded DestinyPal, as people, search engines and AI answers should see it.
//
// `entry` below is the only place. The name is the one the terms and the privacy page already give for the
// operator. Write only what is true and what everybody may read: it stands on the home page and on /about, and
// others copy it from there. While `name` is empty no page shows anything, and nothing is added to the page data.

export interface Founder {
  /** The name, exactly as it should be shown. Empty means off. */
  name: string
  /** One whole, true sentence about the founder, in both languages. It may stay empty. */
  line: { en: string; ko: string }
  /** The founder's own public profiles, as full https addresses. */
  links: readonly string[]
  /** A real photo in /public, such as '/founder.jpg'. Leave it out if there is none. Never a made-up face. */
  photo?: string
  /** true only if the founder really writes or checks the articles. Then the name stands at each article too. */
  writesArticles: boolean
}

const entry: Founder = {
  name: 'Paul Rhee',
  line: { en: '', ko: '' },
  links: [],
  writesArticles: false,
}

/** null while nobody is named. */
export const founder: Founder | null = entry.name.trim() ? entry : null

/** Public profiles of DestinyPal itself (not of the founder), as full https addresses. */
export const companyProfiles: readonly string[] = []
