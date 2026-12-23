// What a chat shows for the link to the hub. Drawn when somebody asks, not when the site is built: the year in its
// address (searchData.ts) turns on 1 December, and a picture is kept for a year.
import { yearFor } from '@/lib/zodiacYear/yearFor'
import { yearPicture } from '@/lib/zodiacYear/yearPicture'

export const dynamic = 'force-dynamic'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function Image() {
  return yearPicture('hub', yearFor(new Date()).year)
}
