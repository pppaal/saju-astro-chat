import { COUPLE_WORDS } from '@/components/compatibility/couple/words'
import { PageLoading } from '@/components/site/PageLoading'

export default function Loading() {
  return (
    <PageLoading action={null} title={{ en: COUPLE_WORDS.en.title, ko: COUPLE_WORDS.ko.title }} />
  )
}
