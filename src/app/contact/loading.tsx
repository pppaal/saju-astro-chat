import { PageLoading } from '@/components/site/PageLoading'
import { CONTACT_WORDS } from './words'

export default function Loading() {
  return <PageLoading title={{ en: CONTACT_WORDS.en.title, ko: CONTACT_WORDS.ko.title }} />
}
