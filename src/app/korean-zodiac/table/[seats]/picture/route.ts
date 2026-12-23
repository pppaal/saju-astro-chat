import { readSeats } from '@/lib/zodiacYear/table'
import { pictureResponse } from '../../pictureResponse'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request, { params }: { params: Promise<{ seats: string }> }) {
  return pictureResponse(req, readSeats((await params).seats))
}
