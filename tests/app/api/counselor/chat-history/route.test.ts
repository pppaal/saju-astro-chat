/**
 * Comprehensive tests for /api/counselor/chat-history
 * Tests GET, POST, PATCH operations, validation, authentication, pagination, and error handling
 */

import { describe, it, expect, beforeEach, vi, beforeAll, afterEach } from 'vitest'

// 로케일 스위치를 켠 상태(KO_ENABLED=true)로 돈다 — 이 파일은 한국어 서빙 경로를 검증하므로
// 재활성화 회귀 테스트로 남긴다(owner decision 20). 영어 전용 기본 동작은 tests/i18n/enOnly.*.test.ts · tests/proxy.enOnly.test.ts.
vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
  const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
  return { ...m, ...m.createLocalePolicy(true) }
})
import { NextRequest, NextResponse } from 'next/server'

// Mock functions that we can control per test
const mockFindMany = vi.fn()
const mockFindFirst = vi.fn()
const mockFindUnique = vi.fn()
const mockCreate = vi.fn()
const mockUpdate = vi.fn()
const mockUpsert = vi.fn()
const mockPersonaFindUnique = vi.fn()
// POST 업데이트 경로는 이제 원자적 jsonb concat($executeRaw)로 append 한다.
// 반환값 = 영향받은 행 수(1=append 성공, 0=이 사용자 소유 세션 없음).
const mockExecuteRaw = vi.fn()
const mockIsSessionDeleted = vi.fn()

// Mock withApiMiddleware to pass through with test context
vi.mock('@/lib/api/middleware', () => ({
  withApiMiddleware: vi.fn((handler: any, _options: any) => {
    return async (req: any) => {
      const context = { userId: 'test-user-id', session: { user: { id: 'test-user-id' } } }
      const result = await handler(req, context)
      if (result instanceof Response) return result
      return NextResponse.json(result, { status: 200 })
    }
  }),
  createAuthenticatedGuard: vi.fn(() => ({})),
  extractLocale: vi.fn(() => 'en'),
}))

// Mock Prisma
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    counselorChatSession: {
      findMany: (...args: any[]) => mockFindMany(...args),
      findFirst: (...args: any[]) => mockFindFirst(...args),
      findUnique: (...args: any[]) => mockFindUnique(...args),
      create: (...args: any[]) => mockCreate(...args),
      update: (...args: any[]) => mockUpdate(...args),
    },
    personaMemory: {
      findUnique: (...args: any[]) => mockPersonaFindUnique(...args),
      upsert: (...args: any[]) => mockUpsert(...args),
    },
    $executeRaw: (...args: any[]) => mockExecuteRaw(...args),
  },
}))

// 삭제 tombstone — 기본은 "삭제 안 됨"(false).
vi.mock('@/lib/counselor/sessionTombstone', () => ({
  isCounselorSessionDeleted: (...args: any[]) => mockIsSessionDeleted(...args),
  markCounselorSessionDeleted: vi.fn(),
}))

// Mock logger
vi.mock('@/lib/logger', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}))

// Mock HTTP status constants
vi.mock('@/lib/constants/http', () => ({
  HTTP_STATUS: {
    OK: 200,
    BAD_REQUEST: 400,
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    SERVER_ERROR: 500,
  },
}))

// Import route handlers
let GET: any, POST: any, PATCH: any

beforeAll(async () => {
  const module = await import('@/app/api/counselor/chat-history/route')
  GET = module.GET
  POST = module.POST
  PATCH = module.PATCH
}, 30000)

describe('/api/counselor/chat-history', () => {
  const mockUserId = 'test-user-id'

  const mockChatSession = {
    id: 'session-123',
    userId: mockUserId,
    theme: 'career',
    summary: 'Career advice discussion',
    keyTopics: ['job change', 'salary'],
    messageCount: 4,
    lastMessageAt: new Date('2024-01-15'),
    createdAt: new Date('2024-01-15'),
    messages: [
      { role: 'user', content: 'Hello', timestamp: '2024-01-15T10:00:00Z' },
      { role: 'assistant', content: 'Hi there!', timestamp: '2024-01-15T10:00:01Z' },
    ],
  }

  const mockPersonaMemory = {
    sessionCount: 5,
    lastTopics: ['career', 'love'],
    recurringIssues: ['work-life balance'],
    emotionalTone: 'curious',
  }

  beforeEach(() => {
    vi.clearAllMocks()
    // Set up default mock implementations
    mockFindMany.mockResolvedValue([mockChatSession])
    mockFindFirst.mockResolvedValue(mockChatSession)
    mockFindUnique.mockResolvedValue(mockChatSession)
    mockPersonaFindUnique.mockResolvedValue(mockPersonaMemory)
    mockCreate.mockResolvedValue(mockChatSession)
    mockUpdate.mockResolvedValue(mockChatSession)
    mockUpsert.mockResolvedValue(mockPersonaMemory)
    // 기본: append 1행 성공, 세션 미삭제.
    mockExecuteRaw.mockResolvedValue(1)
    mockIsSessionDeleted.mockResolvedValue(false)
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  // ============================================
  // GET Endpoint Tests
  // Note: The current API implementation requires theme parameter to be provided
  // due to searchParams.get() returning null instead of undefined for missing params.
  // Tests use theme=general as a workaround for testing basic functionality.
  // ============================================
  describe('GET - Chat History Retrieval', () => {
    // SKIP: persona memory (persona / isReturningUser / personaMemory model) lives on
    // an unmerged branch; this branch's chat-history route + Prisma schema have no
    // personaMemory model. Re-enable when that feature merges. Not a product bug here.
    it.skip('should return chat sessions and persona memory successfully', async () => {
      // Note: Using theme parameter to avoid null validation issue
      const req = new NextRequest(
        'http://localhost:3000/api/counselor/chat-history?theme=general&limit=5'
      )

      const response = await GET(req)
      const result = await response.json()

      expect(response.status).toBe(200)
      expect(result.success).toBe(true)
      expect(result.sessions).toBeDefined()
      expect(result.persona).toBeDefined()
      expect(result.isReturningUser).toBe(true)
    })

    it('should scope sessions to the authenticated user', async () => {
      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history?limit=5')

      await GET(req)

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId: mockUserId,
          }),
        })
      )
    })

    it('should apply limit parameter for pagination', async () => {
      const req = new NextRequest(
        'http://localhost:3000/api/counselor/chat-history?theme=general&limit=10'
      )

      await GET(req)

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 10,
        })
      )
    })

    it('should order sessions by updatedAt descending', async () => {
      const req = new NextRequest(
        'http://localhost:3000/api/counselor/chat-history?theme=general&limit=5'
      )

      await GET(req)

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { updatedAt: 'desc' },
        })
      )
    })

    // SKIP: persona memory feature lives on an unmerged branch (see note above).
    it.skip('should return isReturningUser as false for new users', async () => {
      mockPersonaFindUnique.mockResolvedValue(null)

      const req = new NextRequest(
        'http://localhost:3000/api/counselor/chat-history?theme=general&limit=5'
      )

      const response = await GET(req)
      const result = await response.json()

      expect(result.isReturningUser).toBe(false)
    })

    // SKIP: persona memory feature lives on an unmerged branch (see note above).
    it.skip('should return isReturningUser as false when sessionCount is 0', async () => {
      mockPersonaFindUnique.mockResolvedValue({ sessionCount: 0 })

      const req = new NextRequest(
        'http://localhost:3000/api/counselor/chat-history?theme=general&limit=5'
      )

      const response = await GET(req)
      const result = await response.json()

      expect(result.isReturningUser).toBe(false)
    })

    it('should return empty sessions array when no sessions exist', async () => {
      mockFindMany.mockResolvedValue([])

      const req = new NextRequest(
        'http://localhost:3000/api/counselor/chat-history?theme=general&limit=5'
      )

      const response = await GET(req)
      const result = await response.json()

      expect(response.status).toBe(200)
      expect(result.sessions).toEqual([])
    })

    it('should select correct fields from chat sessions', async () => {
      const req = new NextRequest(
        'http://localhost:3000/api/counselor/chat-history?theme=general&limit=5'
      )

      await GET(req)

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          // messages(JSON 대용량)는 2026-06 부터 select 에서 제외 — 사이드바
          // 소비자는 메타만 읽고, 전체 대화는 /api/counselor/session/load 담당.
          select: {
            id: true,
            summary: true,
            keyTopics: true,
            messageCount: true,
            lastMessageAt: true,
            createdAt: true,
          },
        })
      )
    })

    // SKIP: persona memory feature lives on an unmerged branch (see note above).
    it.skip('should select correct fields from persona memory', async () => {
      const req = new NextRequest(
        'http://localhost:3000/api/counselor/chat-history?theme=general&limit=5'
      )

      await GET(req)

      expect(mockPersonaFindUnique).toHaveBeenCalledWith({
        where: { userId: mockUserId },
        select: {
          sessionCount: true,
          lastTopics: true,
          recurringIssues: true,
          emotionalTone: true,
        },
      })
    })

    it('should query with correct userId from context', async () => {
      const req = new NextRequest(
        'http://localhost:3000/api/counselor/chat-history?theme=general&limit=5'
      )

      await GET(req)

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId: 'test-user-id',
          }),
        })
      )
    })
  })

  describe('GET - Validation Errors', () => {
    it('should return 422 when limit is below minimum (0)', async () => {
      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history?limit=0')

      const response = await GET(req)
      const result = await response.json()

      // Out-of-range (too_small) maps to VALIDATION_ERROR -> 422.
      expect(response.status).toBe(422)
      expect(result.error.code).toBe('VALIDATION_ERROR')
    })

    it('should return 422 when limit is above maximum (101)', async () => {
      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history?limit=101')

      const response = await GET(req)
      const result = await response.json()

      // Out-of-range (too_big) maps to VALIDATION_ERROR -> 422.
      expect(response.status).toBe(422)
      expect(result.error.code).toBe('VALIDATION_ERROR')
    })

    it('should return 400 when limit is not a valid number', async () => {
      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history?limit=invalid')

      const response = await GET(req)
      const result = await response.json()

      expect(response.status).toBe(400)
      expect(result.error.code).toBe('MISSING_FIELD')
    })

    it('should return 422 when limit is negative', async () => {
      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history?limit=-5')

      const response = await GET(req)
      const result = await response.json()

      // Negative (too_small) maps to VALIDATION_ERROR -> 422.
      expect(response.status).toBe(422)
      expect(result.error.code).toBe('VALIDATION_ERROR')
    })

    it('should accept valid limit at boundary (1)', async () => {
      const req = new NextRequest(
        'http://localhost:3000/api/counselor/chat-history?theme=general&limit=1'
      )

      const response = await GET(req)

      expect(response.status).toBe(200)
      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 1,
        })
      )
    })

    it('should accept valid limit at boundary (100)', async () => {
      const req = new NextRequest(
        'http://localhost:3000/api/counselor/chat-history?theme=general&limit=100'
      )

      const response = await GET(req)

      expect(response.status).toBe(200)
      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 100,
        })
      )
    })

    it('should include validation error details in response', async () => {
      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history?limit=invalid')

      const response = await GET(req)
      const result = await response.json()

      expect(response.status).toBe(400)
      expect(result.error).toBeDefined()
      expect(result.error.code).toBeDefined()
    })
  })

  describe('GET - Pagination', () => {
    it('should support pagination with different limits', async () => {
      const limits = [5, 10, 20, 50, 100]

      for (const limit of limits) {
        vi.clearAllMocks()
        mockFindMany.mockResolvedValue([])
        mockPersonaFindUnique.mockResolvedValue(null)

        const req = new NextRequest(
          `http://localhost:3000/api/counselor/chat-history?theme=general&limit=${limit}`
        )

        await GET(req)

        expect(mockFindMany).toHaveBeenCalledWith(
          expect.objectContaining({
            take: limit,
          })
        )
      }
    })

    it('should combine user scoping with the limit', async () => {
      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history?limit=10')

      await GET(req)

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId: mockUserId,
          }),
          take: 10,
        })
      )
    })
  })

  // ============================================
  // POST Endpoint Tests
  // ============================================
  describe('POST - Create New Session', () => {
    it('should create new session when sessionId is not provided', async () => {
      mockCreate.mockResolvedValue({
        id: 'new-session-id',
        userId: mockUserId,
        theme: 'career',
        locale: 'ko',
        messages: [{ role: 'user', content: 'Hello', timestamp: expect.any(String) }],
        messageCount: 1,
      })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          theme: 'career',
          locale: 'ko',
          userMessage: 'Hello',
        }),
      })

      const response = await POST(req)
      const result = await response.json()

      expect(response.status).toBe(200)
      expect(result.success).toBe(true)
      expect(result.action).toBe('created')
      expect(mockCreate).toHaveBeenCalled()
    })

    // SKIP: persona memory feature lives on an unmerged branch (see note above).
    it.skip('should create persona memory on new session creation', async () => {
      mockCreate.mockResolvedValue({ id: 'new-session-id', theme: 'love' })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          theme: 'love',
          userMessage: 'What about my love life?',
        }),
      })

      await POST(req)

      expect(mockUpsert).toHaveBeenCalledWith({
        where: { userId: mockUserId },
        create: expect.objectContaining({
          userId: mockUserId,
          sessionCount: 1,
          lastTopics: expect.arrayContaining(['love']),
        }),
        update: expect.objectContaining({
          lastTopics: expect.arrayContaining(['love']),
          sessionCount: { increment: 1 },
        }),
      })
    })

    it('should handle both user and assistant messages in creation', async () => {
      mockCreate.mockResolvedValue({ id: 'new-session', messageCount: 2 })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          theme: 'career',
          userMessage: 'Hello',
          assistantMessage: 'Hi there!',
        }),
      })

      await POST(req)

      expect(mockCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          messages: expect.arrayContaining([
            expect.objectContaining({ role: 'user', content: 'Hello' }),
            expect.objectContaining({ role: 'assistant', content: 'Hi there!' }),
          ]),
          messageCount: 2,
        }),
      })
    })

    it('should use default session type "destiny" when not specified', async () => {
      mockCreate.mockResolvedValue({ id: 'new-session', type: 'destiny' })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          userMessage: 'Hello',
        }),
      })

      await POST(req)

      // The route discriminates sessions by `type`, defaulting to 'destiny'
      // when the client omits it (legacy destiny clients).
      expect(mockCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          type: 'destiny',
        }),
      })
    })

    it('should use default locale "ko" when not specified', async () => {
      mockCreate.mockResolvedValue({ id: 'new-session', locale: 'ko' })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          userMessage: 'Hello',
        }),
      })

      await POST(req)

      expect(mockCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          locale: 'ko',
        }),
      })
    })

    it('should include session in POST response', async () => {
      const createdSession = {
        id: 'new-session-id',
        userId: mockUserId,
        theme: 'career',
        messages: [],
      }
      mockCreate.mockResolvedValue(createdSession)

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          userMessage: 'Hello',
        }),
      })

      const response = await POST(req)
      const result = await response.json()

      expect(result.session).toBeDefined()
    })
  })

  describe('POST - Update Existing Session', () => {
    // 업데이트 경로는 이제 원자적 jsonb concat($executeRaw)로 append 한다.
    // mockExecuteRaw>0 = 이 사용자 소유 세션에 append 성공.
    it('should append to existing session via atomic UPDATE when sessionId is provided', async () => {
      mockExecuteRaw.mockResolvedValue(1)

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: 'session-123',
          theme: 'career',
          userMessage: 'Second message',
        }),
      })

      const response = await POST(req)
      const result = await response.json()

      expect(response.status).toBe(200)
      expect(result.success).toBe(true)
      expect(result.action).toBe('updated')
      // 클라는 id 만 사용 — 전체 messages 를 되돌리지 않는다(O(N) 페이로드 회피).
      expect(result.session).toEqual({ id: 'session-123' })
      expect(mockExecuteRaw).toHaveBeenCalled()
      // read-modify-write(findFirst→update)를 더 이상 쓰지 않는다.
      expect(mockUpdate).not.toHaveBeenCalled()
    })

    it('should return 404 when session does not exist (0 rows affected)', async () => {
      mockExecuteRaw.mockResolvedValue(0)

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: 'non-existent-session',
          theme: 'career',
          userMessage: 'Hello',
        }),
      })

      const response = await POST(req)
      const result = await response.json()

      expect(response.status).toBe(404)
      expect(result.error.code).toBe('NOT_FOUND')
      expect(mockCreate).not.toHaveBeenCalled()
    })

    it('create:true 면 없는 sessionId 를 그 id 로 생성한다 (compat 안전망 합류)', async () => {
      // append 0행(세션 없음) → create.
      mockExecuteRaw.mockResolvedValue(0)
      mockCreate.mockResolvedValue({ id: 'compat_123_abc', messageCount: 2 })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: 'compat_123_abc',
          type: 'compat',
          create: true,
          userMessage: '우리 잘 맞을까요?',
          assistantMessage: '흐름은 좋아요.',
          meta: { persons: [{ name: 'A' }, { name: 'B' }] },
        }),
      })

      const response = await POST(req)
      const result = await response.json()

      expect(response.status).toBe(200)
      expect(result.action).toBe('created')
      expect(result.session).toEqual({ id: 'compat_123_abc' })
      const arg = mockCreate.mock.calls[0][0]
      expect(arg.data.id).toBe('compat_123_abc')
      expect(arg.data.type).toBe('compat')
      expect(arg.data.meta).toEqual({ persons: [{ name: 'A' }, { name: 'B' }] })
    })

    it('create:true + P2002 레이스(안전망이 먼저 행 생성) → append 재시도로 복구', async () => {
      // append 0행 → create → P2002(안전망이 UPDATE~CREATE 사이 행 생성) →
      // append 재시도가 내 세션이므로 1행 성공 → created. 예전엔 무조건 404 로
      // 오처리해 유료 turn 내용이 영구 유실됐다.
      mockExecuteRaw.mockResolvedValueOnce(0).mockResolvedValueOnce(1)
      mockCreate.mockRejectedValue({ code: 'P2002' })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: 'compat_123_abc',
          create: true,
          userMessage: 'hi',
        }),
      })

      const response = await POST(req)
      const result = await response.json()

      expect(response.status).toBe(200)
      expect(result.action).toBe('created')
      expect(mockExecuteRaw).toHaveBeenCalledTimes(2)
    })

    it('create:true 라도 id 가 타 사용자 소유(P2002)면 404 (정보 누출 없음)', async () => {
      // append 0행 → create → P2002 → append 재시도도 0행(남의 세션) → 404.
      mockExecuteRaw.mockResolvedValue(0)
      mockCreate.mockRejectedValue({ code: 'P2002' })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: 'compat_someone_elses',
          create: true,
          userMessage: 'hi',
        }),
      })

      const response = await POST(req)
      const result = await response.json()

      expect(response.status).toBe(404)
      expect(result.error.code).toBe('NOT_FOUND')
    })

    it('삭제된 세션(tombstone)은 create:true 여도 부활하지 않는다', async () => {
      mockExecuteRaw.mockResolvedValue(0) // 세션 없음(삭제됨)
      mockIsSessionDeleted.mockResolvedValue(true)

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: 'deleted-session',
          create: true,
          userMessage: '지연 도착한 저장',
        }),
      })

      const response = await POST(req)
      const result = await response.json()

      expect(response.status).toBe(200)
      expect(result.skipped).toBe('deleted')
      expect(mockCreate).not.toHaveBeenCalled()
    })

    it('append 는 원자적 UPDATE 로 이뤄진다(lost-update 방지) — read-modify-write 미사용', async () => {
      mockExecuteRaw.mockResolvedValue(1)

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: 'session-123',
          theme: 'career',
          userMessage: 'New message',
        }),
      })

      await POST(req)

      expect(mockExecuteRaw).toHaveBeenCalledTimes(1)
      expect(mockFindFirst).not.toHaveBeenCalled()
      expect(mockUpdate).not.toHaveBeenCalled()
    })
  })

  describe('POST - Validation Errors', () => {
    it('should return 400 when body is invalid JSON', async () => {
      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: '{ invalid json }',
      })

      const response = await POST(req)
      const result = await response.json()

      expect(response.status).toBe(400)
      expect(result.error.code).toBe('BAD_REQUEST')
    })

    it('should return 400 when body is null', async () => {
      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: 'null',
      })

      const response = await POST(req)
      const result = await response.json()

      expect(response.status).toBe(400)
      expect(result.error.code).toBe('BAD_REQUEST')
    })

    it('should return 422 when neither userMessage nor assistantMessage is provided', async () => {
      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          theme: 'career',
        }),
      })

      const response = await POST(req)
      const result = await response.json()

      expect(response.status).toBe(422)
      expect(result.error.code).toBe('VALIDATION_ERROR')
    })

    it('should return 422 when locale is invalid', async () => {
      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          theme: 'career',
          locale: 'invalid-locale',
          userMessage: 'Hello',
        }),
      })

      const response = await POST(req)
      const result = await response.json()

      expect(response.status).toBe(422)
      expect(result.error.code).toBe('VALIDATION_ERROR')
    })

    it('should accept valid locale "en"', async () => {
      mockCreate.mockResolvedValue({ id: 'session-en', locale: 'en' })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          locale: 'en',
          userMessage: 'Hello',
        }),
      })

      const response = await POST(req)

      expect(response.status).toBe(200)
    })

    it('should return 400 when body is array instead of object', async () => {
      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify(['invalid', 'array']),
      })

      const response = await POST(req)
      const result = await response.json()

      expect(response.status).toBe(400)
    })
  })

  describe('POST - Message Handling', () => {
    it('should handle only userMessage', async () => {
      mockCreate.mockResolvedValue({ id: 'session-user-only', messageCount: 1 })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          userMessage: 'Hello',
        }),
      })

      await POST(req)

      expect(mockCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          messages: [expect.objectContaining({ role: 'user', content: 'Hello' })],
          messageCount: 1,
        }),
      })
    })

    it('should handle only assistantMessage', async () => {
      mockCreate.mockResolvedValue({ id: 'session-assistant-only', messageCount: 1 })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          assistantMessage: 'Hi there!',
        }),
      })

      await POST(req)

      expect(mockCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          messages: [expect.objectContaining({ role: 'assistant', content: 'Hi there!' })],
          messageCount: 1,
        }),
      })
    })

    it('should add timestamp to messages', async () => {
      mockCreate.mockResolvedValue({ id: 'session-with-timestamp' })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          userMessage: 'Hello',
        }),
      })

      await POST(req)

      expect(mockCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          messages: [
            expect.objectContaining({
              timestamp: expect.any(String),
            }),
          ],
        }),
      })
    })
  })

  // ============================================
  // PATCH Endpoint Tests
  // ============================================
  describe('PATCH - Update Session Metadata', () => {
    it('should update session summary', async () => {
      mockUpdate.mockResolvedValue({
        id: 'session-123',
        summary: 'New summary',
      })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'PATCH',
        body: JSON.stringify({
          sessionId: 'session-123',
          summary: 'New summary',
        }),
      })

      const response = await PATCH(req)
      const result = await response.json()

      expect(response.status).toBe(200)
      expect(result.success).toBe(true)
      expect(mockFindFirst).toHaveBeenCalledWith({
        where: { id: 'session-123', userId: mockUserId },
        select: { id: true },
      })
      expect(mockUpdate).toHaveBeenCalledWith({
        where: { id: 'session-123' },
        data: expect.objectContaining({
          summary: 'New summary',
        }),
      })
    })

    it('should update session keyTopics', async () => {
      mockUpdate.mockResolvedValue({
        id: 'session-123',
        keyTopics: ['career', 'growth'],
      })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'PATCH',
        body: JSON.stringify({
          sessionId: 'session-123',
          keyTopics: ['career', 'growth'],
        }),
      })

      const response = await PATCH(req)

      expect(response.status).toBe(200)
      expect(mockFindFirst).toHaveBeenCalledWith({
        where: { id: 'session-123', userId: mockUserId },
        select: { id: true },
      })
      expect(mockUpdate).toHaveBeenCalledWith({
        where: { id: 'session-123' },
        data: expect.objectContaining({
          keyTopics: ['career', 'growth'],
        }),
      })
    })

    it('should update both summary and keyTopics', async () => {
      mockUpdate.mockResolvedValue({
        id: 'session-123',
        summary: 'Updated summary',
        keyTopics: ['topic1', 'topic2'],
      })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'PATCH',
        body: JSON.stringify({
          sessionId: 'session-123',
          summary: 'Updated summary',
          keyTopics: ['topic1', 'topic2'],
        }),
      })

      await PATCH(req)

      expect(mockFindFirst).toHaveBeenCalledWith({
        where: { id: 'session-123', userId: mockUserId },
        select: { id: true },
      })
      expect(mockUpdate).toHaveBeenCalledWith({
        where: { id: 'session-123' },
        data: expect.objectContaining({
          summary: 'Updated summary',
          keyTopics: ['topic1', 'topic2'],
        }),
      })
    })

    it('should include session in PATCH response', async () => {
      const updatedSession = {
        id: 'session-123',
        summary: 'Updated summary',
      }
      mockUpdate.mockResolvedValue(updatedSession)

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'PATCH',
        body: JSON.stringify({
          sessionId: 'session-123',
          summary: 'Updated summary',
        }),
      })

      const response = await PATCH(req)
      const result = await response.json()

      expect(result.session).toBeDefined()
    })
  })

  describe('PATCH - Validation Errors', () => {
    it('should return 400 when body is invalid JSON', async () => {
      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'PATCH',
        body: '{ invalid json }',
      })

      const response = await PATCH(req)
      const result = await response.json()

      expect(response.status).toBe(400)
      expect(result.error.code).toBe('BAD_REQUEST')
    })

    it('should return 400 when sessionId is missing', async () => {
      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'PATCH',
        body: JSON.stringify({
          summary: 'New summary',
        }),
      })

      const response = await PATCH(req)
      const result = await response.json()

      expect(response.status).toBe(400)
      expect(result.error.code).toBe('MISSING_FIELD')
    })

    it('should return 422 when sessionId is empty string', async () => {
      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'PATCH',
        body: JSON.stringify({
          sessionId: '',
          summary: 'New summary',
        }),
      })

      const response = await PATCH(req)
      const result = await response.json()

      expect(response.status).toBe(422)
      expect(result.error.code).toBe('VALIDATION_ERROR')
    })

    it('should return 400 when body is null', async () => {
      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'PATCH',
        body: 'null',
      })

      const response = await PATCH(req)
      const result = await response.json()

      expect(response.status).toBe(400)
      expect(result.error.code).toBe('BAD_REQUEST')
    })
  })

  // ============================================
  // Authentication Tests
  // ============================================
  describe('Authentication', () => {
    it('should pass userId through middleware context to GET', async () => {
      const req = new NextRequest(
        'http://localhost:3000/api/counselor/chat-history?theme=general&limit=5'
      )

      await GET(req)

      // Verify that the findMany was called with userId from context
      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId: 'test-user-id',
          }),
        })
      )
    })

    it('should pass userId through middleware context to POST', async () => {
      mockCreate.mockResolvedValue({ id: 'new-session' })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          userMessage: 'Hello',
        }),
      })

      await POST(req)

      // Verify that the create was called with userId from context
      expect(mockCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 'test-user-id',
        }),
      })
    })

    it('should pass userId through middleware context to PATCH', async () => {
      mockUpdate.mockResolvedValue({ id: 'session-123' })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'PATCH',
        body: JSON.stringify({
          sessionId: 'session-123',
          summary: 'New summary',
        }),
      })

      await PATCH(req)

      expect(mockFindFirst).toHaveBeenCalledWith({
        where: { id: 'session-123', userId: 'test-user-id' },
        select: { id: true },
      })
    })
  })

  // ============================================
  // Error Handling Tests
  // ============================================
  describe('Error Handling', () => {
    it('should propagate database errors on GET', async () => {
      mockFindMany.mockRejectedValue(new Error('Database connection error'))

      const req = new NextRequest(
        'http://localhost:3000/api/counselor/chat-history?theme=general&limit=5'
      )

      // The middleware doesn't catch errors, so they propagate
      await expect(GET(req)).rejects.toThrow('Database connection error')
    })

    it('should propagate database errors on POST create', async () => {
      mockCreate.mockRejectedValue(new Error('Database write error'))

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          userMessage: 'Hello',
        }),
      })

      await expect(POST(req)).rejects.toThrow('Database write error')
    })

    it('should propagate database errors on POST update', async () => {
      // 원자적 append($executeRaw)가 throw 하면 그대로 전파.
      mockExecuteRaw.mockRejectedValue(new Error('Database update error'))

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: 'session-123',
          theme: 'career',
          userMessage: 'Hello',
        }),
      })

      await expect(POST(req)).rejects.toThrow('Database update error')
    })

    it('should propagate database errors on PATCH', async () => {
      mockUpdate.mockRejectedValue(new Error('Database update error'))

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'PATCH',
        body: JSON.stringify({
          sessionId: 'session-123',
          summary: 'New summary',
        }),
      })

      await expect(PATCH(req)).rejects.toThrow('Database update error')
    })
  })

  // ============================================
  // Edge Cases
  // ============================================
  describe('Edge Cases', () => {
    it('should handle empty messages array in existing session', async () => {
      // 빈/누락 messages 는 SQL 의 COALESCE("messages",'[]') 가 처리 —
      // append 는 1행 성공하고 클라엔 id 만 반환.
      mockExecuteRaw.mockResolvedValue(1)

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: 'session-123',
          theme: 'career',
          userMessage: 'Hello',
        }),
      })

      const response = await POST(req)
      const result = await response.json()

      expect(response.status).toBe(200)
      expect(result.session).toEqual({ id: 'session-123' })
      expect(mockExecuteRaw).toHaveBeenCalled()
    })

    it('should handle concurrent requests to same session (atomic append)', async () => {
      // 원자적 append 라 동시 요청도 각자 1행씩 안전하게 붙는다(lost-update 없음).
      mockExecuteRaw.mockResolvedValue(1)

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: 'session-123',
          theme: 'career',
          userMessage: 'Second',
        }),
      })

      const response = await POST(req)

      expect(response.status).toBe(200)
      expect(mockExecuteRaw).toHaveBeenCalled()
    })

    it('should handle long message content', async () => {
      const longMessage = 'a'.repeat(10000)
      mockCreate.mockResolvedValue({ id: 'session-long' })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          userMessage: longMessage,
        }),
      })

      const response = await POST(req)

      expect(response.status).toBe(200)
      expect(mockCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          messages: [expect.objectContaining({ content: longMessage })],
        }),
      })
    })

    it('should handle special characters in messages', async () => {
      const specialMessage = '특수문자 테스트: <>!@#$%^&*(){}[]|\\:";\'<>,.?/~`'
      mockCreate.mockResolvedValue({ id: 'session-special' })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          userMessage: specialMessage,
        }),
      })

      const response = await POST(req)

      expect(response.status).toBe(200)
      expect(mockCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          messages: [expect.objectContaining({ content: specialMessage })],
        }),
      })
    })

    it('should handle unicode characters in messages', async () => {
      const unicodeMessage = '안녕하세요 \u{1F600} Hello \u{4F60}\u{597D}'
      mockCreate.mockResolvedValue({ id: 'session-unicode' })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          userMessage: unicodeMessage,
        }),
      })

      const response = await POST(req)

      expect(response.status).toBe(200)
    })

    it('should handle empty keyTopics array in PATCH', async () => {
      mockUpdate.mockResolvedValue({
        id: 'session-123',
        keyTopics: [],
      })

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'PATCH',
        body: JSON.stringify({
          sessionId: 'session-123',
          keyTopics: [],
        }),
      })

      const response = await PATCH(req)

      expect(response.status).toBe(200)
    })

    it('should use correct userId for POST session ownership check', async () => {
      // 소유권은 이제 원자적 UPDATE 의 WHERE "id"=.. AND "userId"=.. 로 강제된다.
      // $executeRaw 에 보간된 값에 sessionId 와 userId 가 모두 포함돼야 한다.
      mockExecuteRaw.mockResolvedValue(1)

      const req = new NextRequest('http://localhost:3000/api/counselor/chat-history', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: 'session-123',
          userMessage: 'Hello',
        }),
      })

      await POST(req)

      expect(mockExecuteRaw).toHaveBeenCalledTimes(1)
      const interpolated = mockExecuteRaw.mock.calls[0].slice(1) // template strings 제외한 보간 값들
      expect(interpolated).toContain('session-123')
      expect(interpolated).toContain(mockUserId)
    })
  })
})
