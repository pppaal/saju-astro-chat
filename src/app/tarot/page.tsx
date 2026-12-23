import TarotChatScreen from '@/components/tarot/TarotChatScreen'
import { TarotTableLoader } from '@/components/tarot/table/TarotTableLoader'
import { tarotTableEnabled } from '@/lib/tarot/table/flag'

export default function TarotPage() {
  return tarotTableEnabled() ? <TarotTableLoader /> : <TarotChatScreen />
}
