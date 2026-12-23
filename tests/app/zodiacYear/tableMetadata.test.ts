// What a chat and a search engine are told about a table.
import { describe, expect, it } from 'vitest'
import { tableMetadata } from '@/app/korean-zodiac/table/metadata'
import { readSeats } from '@/lib/zodiacYear/table'

const slugs = ['', 'ox', 'ox-rabbit-rabbit-snake', Array(12).fill('pig').join('-')]

describe.each(['en', 'ko'] as const)('the head of a table, %s', (locale) => {
  it.each(slugs)('"%s" stays out of search engines and shows its picture', (slug) => {
    const meta = tableMetadata(slug ? readSeats(slug)! : [], locale)
    const path = `/korean-zodiac/table${slug && `/${slug}`}`

    expect(meta.robots).toEqual({ index: false, follow: true })
    expect(new URL(String(meta.alternates?.canonical)).pathname).toBe(path)
    const [picture] = [meta.openGraph?.images].flat() as { url: string; alt: string }[]
    expect(picture).toMatchObject({ width: 1200, height: 630 })
    expect(picture.url.startsWith(`${path}/picture`)).toBe(true)
    expect(picture.alt).toMatch(/\S/)
    // Animals are the only thing a link may know about people.
    expect(JSON.stringify(meta)).not.toMatch(/\b(19|20)\d\d\b/)
  })
})
