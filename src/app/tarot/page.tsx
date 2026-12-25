import TarotChatScreen from '@/components/tarot/TarotChatScreen'
import { TarotTablePage } from '@/components/tarot/table/TarotTablePage'
import { tarotTableEnabled } from '@/lib/tarot/table/flag'

export default function TarotPage() {
  return tarotTableEnabled() ? <TarotTablePage /> : <TarotChatScreen />
}
