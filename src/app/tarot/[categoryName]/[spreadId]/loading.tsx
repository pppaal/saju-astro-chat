import { PageLoading } from '@/components/site/PageLoading'
import { READING_WORDS } from './words'

const title = { en: READING_WORDS.en.waiting.ready, ko: READING_WORDS.ko.waiting.ready }

/** Also what the page itself shows until it knows who is here and what the address asks for. */
export default function Loading() {
  return <PageLoading title={title} action={null} />
}
