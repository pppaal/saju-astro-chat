import Link from 'next/link'
import { SitePage } from '@/components/site/SitePage'
import { withShareUtm } from '@/lib/share/shareUtm'
import type { CompatShareLinkPayload } from '@/lib/tarot/shareLink'

// 라이트 페이퍼 팔레트 — 무료 결과 페이지와 톤 통일(이 화면 전용 로컬 색).
const INK = '#211f1b'
const SUB = '#6c665b'
const MUTE = '#9a9384'
const GOLD_INK = '#a9833b'
const GOLD_LINE = 'rgba(169,131,59,0.5)'
const ROSE = '#c2548a'
const AMBER = '#B98E3C'

/** A reading for friends and family, because one of the two is under 18: no score, no word of love. */
export type CoupleReading = CompatShareLinkPayload & { friends?: true }

/**
 * A couple's result, still as it looked before the paper pages: only the header, the footer and the
 * ground around it are new. The couple report brings its own view, then this file goes.
 */
export function CoupleView({
  reading,
  token,
  isKo,
  socialProof,
}: {
  reading: CoupleReading
  token: string
  isKo: boolean
  socialProof: string | null
}) {
  const toneLabel =
    reading.verdictTone === 'aligned'
      ? isKo
        ? '결이 잘 맞아요'
        : 'Aligned'
      : reading.verdictTone === 'tension'
        ? isKo
          ? '팽팽한 긴장'
          : 'High tension'
        : reading.verdictTone === 'mixed'
          ? isKo
            ? '끌림과 충돌'
            : 'Push & pull'
          : isKo
            ? '담백한 케미'
            : 'Easy chemistry'
  // The person already filled in is the sender. Links without a name used to say "A", which is no name.
  const sender = reading.inviter?.name?.trim() ?? ''
  const sentBy = sender === 'A' ? '' : sender
  return (
    <SitePage locale={isKo ? 'ko' : 'en'} action={null}>
      <div
        style={{
          position: 'relative',
          maxWidth: 600,
          margin: '0 auto',
          padding: '44px 24px 96px',
          textAlign: 'center',
        }}
      >
        <p
          style={{
            marginTop: 44,
            fontSize: 12,
            letterSpacing: '0.3em',
            textTransform: 'uppercase',
            color: MUTE,
          }}
        >
          {reading.friends
            ? isKo
              ? '친구와 가족을 위한 풀이'
              : 'For friends and family'
            : isKo
              ? '궁합'
              : 'Compatibility'}
        </p>
        <p style={{ marginTop: 16, fontSize: 23, fontWeight: 700, color: INK }}>
          {reading.nameA}{' '}
          {reading.friends ? '&' : <span style={{ color: ROSE, margin: '0 6px' }}>♥</span>}{' '}
          {reading.nameB}
        </p>

        {/* 점수 히어로 — 다운로드 1080 카드와 같은 원형 게이지로 "한 얼굴" 통일.
              링크를 연 사람이 가장 먼저 보는 극적 숫자 + 게이지(재공유 후크). */}
        {typeof reading.score === 'number'
          ? (() => {
              const R = 104
              const C = 2 * Math.PI * R
              const off = C * (1 - Math.max(0, Math.min(100, reading.score)) / 100)
              return (
                <div
                  style={{
                    marginTop: 30,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                  }}
                >
                  <div style={{ position: 'relative', width: 240, height: 240 }}>
                    <svg width={240} height={240} viewBox="0 0 240 240">
                      <defs>
                        <linearGradient id="rGauge" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0" stopColor="#e6c877" />
                          <stop offset="0.55" stopColor={AMBER} />
                          <stop offset="1" stopColor={ROSE} />
                        </linearGradient>
                      </defs>
                      <circle
                        cx="120"
                        cy="120"
                        r={R}
                        fill="none"
                        stroke="rgba(169,131,59,0.16)"
                        strokeWidth={14}
                      />
                      <circle
                        cx="120"
                        cy="120"
                        r={R}
                        fill="none"
                        stroke="url(#rGauge)"
                        strokeWidth={14}
                        strokeLinecap="round"
                        strokeDasharray={C}
                        strokeDashoffset={off}
                        transform="rotate(-90 120 120)"
                      />
                    </svg>
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <span
                        style={{
                          fontSize: 72,
                          fontWeight: 800,
                          lineHeight: 1,
                          color: GOLD_INK,
                          letterSpacing: '-0.02em',
                        }}
                      >
                        {reading.score}
                      </span>
                      <span style={{ fontSize: 15, fontWeight: 700, color: MUTE, marginTop: 4 }}>
                        {isKo ? '점' : '/100'}
                      </span>
                    </div>
                  </div>
                  {reading.grade ? (
                    <div
                      style={{
                        marginTop: 16,
                        display: 'inline-block',
                        padding: '6px 16px',
                        borderRadius: 999,
                        background: 'rgba(194,84,138,0.10)',
                        border: '1px solid rgba(194,84,138,0.4)',
                        color: ROSE,
                        fontSize: 15,
                        fontWeight: 700,
                      }}
                    >
                      {reading.grade}
                    </div>
                  ) : null}
                </div>
              )
            })()
          : null}

        {reading.friends ? null : (
          <div
            style={{
              marginTop: 30,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '7px 16px',
              border: `1px solid ${GOLD_LINE}`,
              borderRadius: 999,
              fontSize: 13,
              color: GOLD_INK,
              background: 'rgba(169,131,59,0.06)',
            }}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: GOLD_INK,
                display: 'inline-block',
              }}
            />{' '}
            {toneLabel}
          </div>
        )}

        <h1
          style={{
            marginTop: 22,
            fontSize: 29,
            fontWeight: 700,
            lineHeight: 1.45,
            color: INK,
            wordBreak: 'keep-all',
            overflowWrap: 'anywhere',
            letterSpacing: '-0.01em',
          }}
        >
          {reading.verdict}
        </h1>

        {reading.headline ? (
          <p
            style={{
              marginTop: 18,
              fontSize: 16,
              lineHeight: 1.85,
              color: SUB,
              wordBreak: 'keep-all',
            }}
          >
            {reading.headline}
          </p>
        ) : null}

        <div style={{ width: 48, height: 1, background: GOLD_LINE, margin: '40px auto 0' }} />

        {socialProof ? (
          <p style={{ marginTop: 28, fontSize: 13, color: MUTE }}>{socialProof}</p>
        ) : null}

        <div style={{ marginTop: socialProof ? 24 : 40 }}>
          <Link
            href={withShareUtm(
              reading.inviter ? `/compatibility/free?invite=${token}` : '/compatibility/free',
              'compatibility'
            )}
            style={{
              display: 'inline-block',
              padding: '16px 34px',
              borderRadius: 14,
              background: 'linear-gradient(135deg, #B98E3C, #C9A85F)',
              color: '#fff',
              fontWeight: 700,
              textDecoration: 'none',
              fontSize: 16,
              boxShadow: '0 10px 28px rgba(169,131,59,0.28)',
            }}
          >
            {reading.friends
              ? reading.inviter
                ? isKo
                  ? `${sentBy ? `${sentBy}님과 나` : '우리 둘'}, 어떻게 지내는지 보기 →`
                  : `See how you ${sentBy ? `and ${sentBy}` : 'two'} get along →`
                : isKo
                  ? '두 사람 생일로 무료로 보기 →'
                  : 'Read two birthdays free →'
              : reading.inviter
                ? isKo
                  ? `${sentBy ? `${sentBy}님과 내` : '우리 둘의'} 궁합 보기 →`
                  : `See ${sentBy ? `your match with ${sentBy}` : 'how you two match'} →`
                : isKo
                  ? '우리 궁합도 무료로 보기 →'
                  : 'Check your match free →'}
          </Link>
          <p style={{ marginTop: 16, fontSize: 12, lineHeight: 1.7, color: MUTE }}>
            {reading.inviter
              ? isKo
                ? `${sentBy ? `${sentBy}님` : '보낸 사람'} 정보는 채워져 있어요 — 내 생년월일만 넣으면 바로 결과가 나와요.`
                : `${sentBy ? `${sentBy} is` : 'Their birth date is'} already filled in — just add your own birth date.`
              : isKo
                ? '로그인 없이 두 사람 생년월일만 넣으면 바로 결과가 나와요.'
                : 'No sign-up — just two birth dates and you get the result.'}
          </p>
        </div>
      </div>
    </SitePage>
  )
}
