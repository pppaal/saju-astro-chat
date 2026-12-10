// Auth.js Credentials provider — id 'email-code'. 등록은 authOptions 가
// isEmailCodeLoginEnabled() 일 때만 한다. 실제 확인 로직은 authorize.ts 에 있고,
// 모든 서버 페이지가 import 하는 authOptions 의 정적 의존성을 가볍게 두려고 지연 로드한다.

import Credentials from 'next-auth/providers/credentials'
import { EMAIL_CODE_PROVIDER_ID } from './config'

export function createEmailCodeProvider() {
  return Credentials({
    id: EMAIL_CODE_PROVIDER_ID,
    name: 'Email code',
    credentials: {
      email: { label: 'Email', type: 'email' },
      code: { label: 'Code', type: 'text' },
    },
    authorize: async (credentials, request) => {
      const { authorizeEmailCode } = await import('./authorize')
      return authorizeEmailCode(credentials, request)
    },
  })
}
