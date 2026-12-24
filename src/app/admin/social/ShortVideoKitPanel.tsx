'use client'

// 숏폼 영상 키트 — 틱톡·유튜브 쇼츠 수동 업로드(하루 10분). 틱톡은 심사받지 않은 앱의 게시를
// 비공개로 막아서, 여기서 영상을 내려받고 캡션을 복사해 앱에서 직접 올린다.
// 데이터: GET /api/admin/social/shortkit?date= (초안에서 결정론으로 만든 문구, LLM 없음).
// 다운로드: 이미 만든 릴스는 Blob 파일 그대로, 없으면 POST /api/admin/social/shortkit/render
// 로 즉석 렌더(한 번에 1개, 최대 몇 분).

import { useState } from 'react'
import { CATEGORY_META } from '@/lib/social/types'
import type { ShortVideoKitItem } from '@/lib/social/shortVideoKit'
import { SHORTS_TITLE_MAX, TIKTOK_CAPTION_MAX } from '@/lib/social/shortVideoCopy'
import { describeAdminError } from '../adminErrorMessages'
import { FailedBox, useAdminLoad } from '../LoadState'

interface KitData {
  date: string
  today: string
  days: string[]
  bioLinks: { tiktok: string; youtube: string } | null
  items: ShortVideoKitItem[]
}

function triggerDownload(href: string, fileName: string): void {
  const a = document.createElement('a')
  a.href = href
  a.download = fileName
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

function CopyButton({ text, label = '복사' }: { text: string; label?: string }) {
  const [result, setResult] = useState<string | null>(null)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setResult('복사됨 ✓')
    } catch {
      setResult('복사 안 됨')
    }
    setTimeout(() => setResult(null), 1500)
  }
  return (
    <button
      type="button"
      onClick={() => void copy()}
      className="shrink-0 whitespace-nowrap rounded-full border border-stone-300 bg-white px-3 py-1 text-base font-medium text-stone-700 hover:bg-stone-50"
    >
      {result ?? label}
    </button>
  )
}

function CopyField({
  label,
  text,
  max,
  rows,
}: {
  label: string
  text: string
  max: number
  rows: number
}) {
  const n = Array.from(text).length
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-base font-semibold text-stone-600">
          {label}{' '}
          <span className={n > max ? 'text-rose-600' : 'font-normal text-stone-500'}>
            {n.toLocaleString('en-US')}/{max.toLocaleString('en-US')}자
          </span>
        </span>
        <CopyButton text={text} />
      </div>
      <textarea
        readOnly
        value={text}
        rows={rows}
        className="w-full resize-y rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 font-mono text-base text-stone-800"
      />
    </div>
  )
}

const VIDEO_KIND = { kinetic: '글자 영상', kenburns: '사진 영상' } as const

function KitItemCard({
  item,
  busy,
  disabled,
  onRender,
}: {
  item: ShortVideoKitItem
  busy: boolean
  disabled: boolean
  onRender: (item: ShortVideoKitItem) => void
}) {
  const meta = CATEGORY_META[item.category]
  return (
    <div className="rounded-lg border border-stone-200 p-3" data-testid="short-video-kit-item">
      <div className="mb-2 flex flex-wrap items-center gap-1.5 text-base">
        <span className="rounded-full bg-stone-100 px-2 py-0.5 font-medium text-stone-700">
          {meta.emoji} {meta.labelKo} · {item.angle}
        </span>
        {item.storedVideo ? (
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
            만든 릴스 있음{item.storedVideo.kind ? ` (${VIDEO_KIND[item.storedVideo.kind]})` : ''}
          </span>
        ) : item.renderKind ? (
          <span className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-700">
            바로 만들 수 있어요 ({VIDEO_KIND[item.renderKind]})
          </span>
        ) : (
          <span className="rounded-full bg-stone-100 px-2 py-0.5 text-stone-500">영상 없음</span>
        )}
        {item.instagramPublished ? (
          <span className="rounded-full bg-violet-50 px-2 py-0.5 text-violet-700">
            인스타에 올라감
          </span>
        ) : null}
      </div>
      <p className="mb-2 text-base font-medium text-stone-900">{item.hook}</p>

      {!item.storedVideo && item.beats ? (
        <ol className="mb-2 list-decimal space-y-0.5 pl-6 text-base text-stone-600">
          {item.beats.map((b, i) => (
            <li key={i}>
              {b.text} <span className="text-stone-400">· {b.seconds}초</span>
            </li>
          ))}
        </ol>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {item.storedVideo ? (
          <a
            href={item.storedVideo.downloadUrl}
            download={item.fileName}
            className="inline-flex min-h-[44px] items-center rounded-full bg-stone-900 px-4 text-base font-medium text-white hover:bg-stone-700"
          >
            ⬇ 영상 다운로드
          </a>
        ) : null}
        {item.storedVideo && item.renderKind ? (
          // 만든 릴스는 IG 용이라 마지막 줄이 'link in bio' 일 수 있다(유튜브엔 bio 가 없다) — 키트
          // 렌더는 마지막 줄을 'link on profile' 로 바꿔 새로 만든다.
          <button
            type="button"
            disabled={busy || disabled}
            onClick={() => onRender(item)}
            title="마지막 줄을 'free reading — link on profile' 로 바꿔 새로 만들어요"
            className="rounded-full border border-stone-300 px-4 py-1.5 text-base text-stone-700 hover:bg-stone-50 disabled:opacity-50"
          >
            {busy ? '만드는 중… (2~4분 걸려요)' : '↻ 틱톡·쇼츠용으로 새로 만들기'}
          </button>
        ) : !item.storedVideo && item.renderKind ? (
          <button
            type="button"
            disabled={busy || disabled}
            onClick={() => onRender(item)}
            className="rounded-full bg-stone-900 px-4 py-1.5 text-base font-medium text-white hover:bg-stone-700 disabled:opacity-50"
          >
            {busy ? '만드는 중… (2~4분 걸려요)' : '⬇ 영상 만들어서 받기'}
          </button>
        ) : null}
        <span className="break-all font-mono text-sm text-stone-500">{item.fileName}</span>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <CopyField
          label="틱톡 캡션"
          text={item.copy.tiktokCaption}
          max={TIKTOK_CAPTION_MAX}
          rows={6}
        />
        <div className="space-y-2">
          <CopyField
            label="쇼츠 제목"
            text={item.copy.shortsTitle}
            max={SHORTS_TITLE_MAX}
            rows={2}
          />
          <CopyField label="쇼츠 설명" text={item.copy.shortsDescription} max={5000} rows={4} />
        </div>
      </div>
    </div>
  )
}

export default function ShortVideoKitPanel() {
  const [date, setDate] = useState<string | null>(null)
  const {
    data: kit,
    stale,
    last,
    loading,
    error,
    reload,
  } = useAdminLoad<KitData>(
    `/api/admin/social/shortkit${date ? `?date=${encodeURIComponent(date)}` : ''}`,
    // 응답 모양이 다르면(배포 직후 예전 서버 등) 패널만 오류로 — 소셜 화면 전체를 깨지 않는다.
    (d) => Array.isArray(d.items)
  )
  const [renderError, setRenderError] = useState<string | null>(null)
  const [rendering, setRendering] = useState<string | null>(null)
  const [open, setOpen] = useState(true)

  // 날짜 단추와 프로필 링크는 날짜와 상관없다 — 한 날짜를 못 불러와도 남긴다.
  const days = Array.isArray(last?.days) ? last.days : []
  const links = last?.bioLinks
  const bioLinks =
    links && typeof links.tiktok === 'string' && typeof links.youtube === 'string' ? links : null

  const render = async (item: ShortVideoKitItem) => {
    setRendering(item.draftId)
    setRenderError(null)
    try {
      const res = await fetch('/api/admin/social/shortkit/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: item.date, draftId: item.draftId }),
      })
      const type = res.headers.get('content-type') || ''
      if (res.ok && type.includes('video/mp4')) {
        const url = URL.createObjectURL(await res.blob())
        triggerDownload(url, item.fileName)
        setTimeout(() => URL.revokeObjectURL(url), 60_000)
        return
      }
      const json = (await res.json().catch(() => null)) as {
        data?: { downloadUrl?: string }
        error?: { message?: string }
      } | null
      if (res.ok && json?.data?.downloadUrl) {
        triggerDownload(json.data.downloadUrl, item.fileName)
        return
      }
      setRenderError(`영상을 만들지 못했어요. ${describeAdminError(json, res.status)}`)
    } catch {
      setRenderError(
        '영상을 받지 못했어요. 인터넷 연결을 확인하고 잠시 뒤 다시 눌러 주세요. 영상은 만드는 데 몇 분 걸려요.'
      )
    } finally {
      setRendering(null)
    }
  }

  const current = date ?? last?.date
  return (
    <div
      className="mb-6 rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm"
      data-testid="short-video-kit"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-base font-semibold text-stone-600">
          🎬 숏폼 영상 키트 (틱톡·유튜브 쇼츠 직접 올리기)
        </p>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="shrink-0 text-base text-stone-600 underline underline-offset-2"
        >
          {open ? '접기' : '펼치기'}
        </button>
      </div>

      {open ? (
        <>
          <p className="mt-1 text-base leading-relaxed text-stone-600">
            틱톡은 우리 앱이 올린 글을 비공개로 막아서 직접 올려야 해요. 영상을 내려받고, 캡션을
            복사해 틱톡·유튜브 앱에서 올리세요(하루 10분). 인스타 릴스는 저절로 올라가요.
          </p>

          {bioLinks ? (
            <div className="mt-2 grid grid-cols-1 gap-2 text-base md:grid-cols-2">
              {(
                [
                  ['틱톡 프로필 링크', bioLinks.tiktok],
                  ['유튜브 채널 링크', bioLinks.youtube],
                ] as const
              ).map(([label, link]) => (
                <div
                  key={label}
                  className="flex items-center justify-between gap-2 rounded-lg bg-stone-50 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-stone-700">{label}</p>
                    <p className="truncate font-mono text-sm text-stone-600">{link}</p>
                  </div>
                  <CopyButton text={link} />
                </div>
              ))}
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {days.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDate(d)}
                className={
                  d === current
                    ? 'rounded-full bg-stone-900 px-3 py-1 text-base font-medium text-white'
                    : 'rounded-full bg-stone-100 px-3 py-1 text-base text-stone-600 hover:bg-stone-200'
                }
              >
                {d === last?.today ? `오늘 ${d.slice(5)}` : d.slice(5)}
              </button>
            ))}
            <span className="text-base text-stone-500">미국 동부 날짜 · 최근 7일</span>
          </div>

          {renderError ? (
            <p
              role="alert"
              className="mt-3 rounded-xl bg-rose-50 px-4 py-3 text-base leading-relaxed text-rose-800"
            >
              {renderError}
            </p>
          ) : null}
          {error ? (
            <div className="mt-3">
              <FailedBox
                what="숏폼 키트를"
                reason={error}
                onRetry={reload}
                retrying={loading}
                hasOlder={!!kit}
              />
            </div>
          ) : null}

          <div className="mt-3 space-y-3">
            {!kit || stale ? (
              error ? null : (
                <p role="status" className="py-6 text-center text-base text-stone-500">
                  불러오는 중…
                </p>
              )
            ) : kit.items.length === 0 ? (
              <p className="py-6 text-center text-base text-stone-600">
                이 날짜에는 영상으로 만들 글이 없어요.
              </p>
            ) : (
              kit.items.map((item) => (
                <KitItemCard
                  key={item.draftId}
                  item={item}
                  busy={rendering === item.draftId}
                  disabled={rendering !== null}
                  onRender={(it) => void render(it)}
                />
              ))
            )}
          </div>

          <p className="mt-3 text-base leading-relaxed text-stone-600">
            ※ 캡션·제목은 그날 초안 문구에서 자동으로 만든 것(링크·참여 유도 문구 제외)이에요. 올릴
            때 앱 안 음악을 하나 깔면 좋아요. 쇼츠 설명란 링크는 눌리지 않아서 채널 링크로 안내해요.
          </p>
        </>
      ) : null}
    </div>
  )
}
