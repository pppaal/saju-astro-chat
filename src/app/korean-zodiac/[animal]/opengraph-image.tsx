// What a chat shows for the link to one animal: the drawing, and the shape of its year.
import { notFound } from 'next/navigation'
import { isYearAnimal } from '@/lib/zodiacYear/animals'
import { yearFor } from '@/lib/zodiacYear/yearFor'
import { yearPicture } from '@/lib/zodiacYear/yearPicture'

export const dynamic = 'force-dynamic'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default async function Image({ params }: { params: Promise<{ animal: string }> }) {
  const { animal } = await params
  if (!isYearAnimal(animal)) notFound()
  return yearPicture(animal, yearFor(new Date()).year)
}
