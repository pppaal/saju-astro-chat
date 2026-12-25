import { ChatWaiting } from '@/components/counselor/chat/ChatWaiting'

// The page itself needs the address and the visitor, so this is what the server sends first.
export default function Loading() {
  return <ChatWaiting kind="destiny" />
}
