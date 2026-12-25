// /tarot 의 새 화면. 서버에서는 이 요청에만 쓰이는 nonce(proxy.ts)를 읽어 건네주기만 한다.

import { headers } from 'next/headers'
import { TarotTableLoader } from './TarotTableLoader'

export async function TarotTablePage() {
  const nonce = (await headers()).get('x-nonce') ?? undefined
  return <TarotTableLoader nonce={nonce} />
}
