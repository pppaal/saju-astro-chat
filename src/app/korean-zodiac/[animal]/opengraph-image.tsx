// What a chat shows for the link to one animal: the drawing, and the shape of its year.
import { notFound } from 'next/navigation'
import { isYearAnimal } from '@/lib/zodiacYear/animals'
import { animalPicture, pictureResponse } from '@/lib/zodiacYear/yearPicture'
import { yearFor } from '@/lib/zodiacYear/yearFor'

export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = 'The animal in red and black ink, with its twelve months as strokes'

export default async function Image({ params }: { params: Promise<{ animal: string }> }) {
  const { animal } = await params
  if (!isYearAnimal(animal)) notFound()
  return pictureResponse(animalPicture(animal, yearFor(new Date()).year))
}
