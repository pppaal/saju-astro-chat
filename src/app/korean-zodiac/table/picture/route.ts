import { pictureResponse } from '../pictureResponse'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** The table nobody has sat down at yet: the preview of /korean-zodiac/table itself. */
export function GET(req: Request) {
  return pictureResponse(req, [])
}
