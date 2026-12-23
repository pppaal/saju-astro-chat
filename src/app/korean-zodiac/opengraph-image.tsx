// What a chat shows for the link to the hub.
import { hubPictureOf, pictureResponse } from '@/lib/zodiacYear/yearPicture'
import { yearFor } from '@/lib/zodiacYear/yearFor'

export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = 'A goat in red and black ink, with the three days the year starts'

export default function Image() {
  return pictureResponse(hubPictureOf(yearFor(new Date()).year))
}
