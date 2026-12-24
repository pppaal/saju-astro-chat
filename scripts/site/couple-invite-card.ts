// The picture under an invite link in a chat ("One birthday is in. Add yours."), 1200 x 630. It says
// nothing about the sender, so it is one file per language and no request ever draws it.
//
//   npx tsx scripts/site/couple-invite-card.ts
//
// writes public/ink/invite/<version>/<language>.png. The drawing is in
// src/lib/compatibility/couplePicture/preview.tsx. When it CHANGES, raise INVITE_CARD_VERSION.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { inviteCardSrc } from '@/lib/compatibility/couplePicture/fields'
import { inviteCardImage } from '@/lib/compatibility/couplePicture/preview'

async function main() {
  for (const locale of ['en', 'ko'] as const) {
    const image = await inviteCardImage({ locale, site: 'destinypal.com' })
    const file = path.join(process.cwd(), 'public', inviteCardSrc(locale))
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, Buffer.from(await image.arrayBuffer()))
  }
}

void main()
