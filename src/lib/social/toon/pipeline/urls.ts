// src/lib/social/toon/pipeline/urls.ts
//
// Addresses of the pictures of a comic (src/app/api/social/toon). Pure, no imports. No file ending: the cache
// rule for *.jpg in next.config.ts would keep a "not found" for a year.

export const TOON_PICTURE_PATH = '/api/social/toon'
/** Last part of the address of the 9:16 Story picture. */
export const TOON_STORY_PART = 'story'

export function toonPictureUrl(date: string, id: string, part: number | string): string {
  return `${TOON_PICTURE_PATH}/${date}/${id}/${part}`
}

export function toonPictureUrls(d: { date: string; id: string; pictures: number }): string[] {
  return Array.from({ length: d.pictures }, (_, i) => toonPictureUrl(d.date, d.id, i))
}
