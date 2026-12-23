'use client'

// 숏폼 영상 키트 — 틱톡·유튜브 쇼츠 수동 업로드(하루 10분). 틱톡은 심사받지 않은 앱의 게시를
// 비공개로 막아서, 여기서 영상을 내려받고 캡션을 복사해 앱에서 직접 올린다.
// 데이터: GET /api/admin/social/shortkit?date= (초안에서 결정론으로 만든 문구, LLM 없음).
// 다운로드: 이미 만든 릴스는 Blob 파일 그대로, 없으면 POST /api/admin/social/shortkit/render
// 로 즉석 렌더(한 번에 1개, 최대 몇 분).

import { useCallback, useEffect, useState } from 'react'
import { CATEGORY_META } from '@/lib/social/types'
import type { ShortVideoKitItem } from '@/lib/social/shortVideoKit'
import { SHORTS_TITLE_MAX, TIKTOK_CAPTION_MAX } from '@/lib/social/shortVideoCopy'

interface KitData {
  date: string
  today: string
  days: string[]
  bioLinks: { tiktok: string; youtube: string } | null
  items: ShortVideoKitItem[]
}

const RENDER_ERROR_KO: Record<string, string> = {
  render_in_progress: '다른 영상을 렌더하는 중이에요. 1~2분 뒤 다시 눌러 주세요.',
  render_failed: '렌더에 실패했어요. 잠시 뒤 다시 시도해 주세요.',
  draft_not_found: '초안을 찾지 못했어요. 새로고침해 주세요.',
  nothing_to_render: '이 초안으로는 영상을 만들 수 없어요(문구·카드 없음).',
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
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard
          ?.writeText(text)
          .then(() => {
            setDone(true)
            setTimeout(() => setDone(false), 1500)
          })
          .catch(() => {})
      }}
      className="rounded-full border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
    >
      {done ? '복사됨 ✓' : label}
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
        <span className="text-[11px] font-semibold text-stone-500">
          {label}{' '}
          <span className={n > max ? 'text-rose-600' : 'font-normal text-stone-400'}>
            {n.toLocaleString('en-US')}/{max.toLocaleString('en-US')}자
          </span>
        </span>
        <CopyButton text={text} />
      </div>
      <textarea
        readOnly
        value={text}
        rows={rows}
        className="w-full resize-y rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 font-mono text-[12px] text-stone-800"
      />
    </div>
  )
}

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
      <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="rounded-full bg-stone-100 px-2 py-0.5 font-medium text-stone-700">
          {meta.emoji} {meta.labelKo} · {item.angle}
        </span>
        {item.storedVideo ? (
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
            만든 릴스 있음{item.storedVideo.kind ? ` (${item.storedVideo.kind})` : ''}
          </span>
        ) : item.renderKind ? (
          <span className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-700">
            즉석 렌더 ({item.renderKind === 'kinetic' ? '문구 영상' : '카드 줌 영상'})
          </span>
        ) : (
          <span className="rounded-full bg-stone-100 px-2 py-0.5 text-stone-500">영상 없음</span>
        )}
        {item.instagramPublished ? (
          <span className="rounded-full bg-violet-50 px-2 py-0.5 text-violet-700">IG 게시됨</span>
        ) : null}
      </div>
      <p className="mb-2 text-sm font-medium text-stone-900">{item.hook}</p>

      {!item.storedVideo && item.beats ? (
        <ol className="mb-2 list-decimal space-y-0.5 pl-5 text-[12px] text-stone-600">
          {item.beats.map((b, i) => (
            <li key={i}>
              {b.text} <span className="text-stone-400">· {b.seconds}s</span>
            </li>
          ))}
        </ol>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {item.storedVideo ? (
          <a
            href={item.storedVideo.downloadUrl}
            download={item.fileName}
            className="rounded-full bg-stone-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-stone-700"
          >
            ⬇ 영상 다운로드
          </a>
        ) : null}
        {item.storedVideo && item.renderKind ? (
          // 만든 릴스는 IG 용이라 마지막 줄이 'link in bio' 일 수 있다(틱톡엔 링크를 못 거는 계정이 많다) —
          // 키트 렌더는 마지막 줄을 우리 주소로 바꿔 새로 만든다.
          <button
            type="button"
            disabled={busy || disabled}
            onClick={() => onRender(item)}
            title="마지막 줄을 'free reading — destinypal.com/free' 로 바꿔 새로 만들어요"
            className="rounded-full border border-stone-300 px-3 py-1.5 text-xs text-stone-700 hover:bg-stone-50 disabled:opacity-50"
          >
            {busy ? '렌더 중… (최대 2~4분)' : '↻ 틱톡·쇼츠용으로 새로 렌더'}
          </button>
        ) : !item.storedVideo && item.renderKind ? (
          <button
            type="button"
            disabled={busy || disabled}
            onClick={() => onRender(item)}
            className="rounded-full bg-stone-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-stone-700 disabled:opacity-50"
          >
            {busy ? '렌더 중… (최대 2~4분)' : '⬇ 렌더해서 다운로드'}
          </button>
        ) : null}
        <span className="font-mono text-[11px] text-stone-400">{item.fileName}</span>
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
  const [data, setData] = useState<KitData | null>(null)
  const [date, setDate] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [rendering, setRendering] = useState<string | null>(null)
  const [open, setOpen] = useState(true)

  const load = useCallback(async (d: string | null) => {
    setLoading(true)
    setError(null)
    try {
      const qs = d ? `?date=${encodeURIComponent(d)}` : ''
      const res = await fetch(`/api/admin/social/shortkit${qs}`, { cache: 'no-store' })
      const json = (await res.json().catch(() => null)) as { data?: Partial<KitData> } | null
      const kit = json?.data
      // 응답 모양이 다르면(배포 직후 예전 서버 등) 패널만 오류로 — 소셜 화면 전체를 깨지 않는다.
      if (!res.ok || !kit || !Array.isArray(kit.items)) {
        setError('숏폼 키트를 불러오지 못했어요.')
        return
      }
      const links = kit.bioLinks
      setData({
        date: typeof kit.date === 'string' ? kit.date : '',
        today: typeof kit.today === 'string' ? kit.today : '',
        days: Array.isArray(kit.days) ? kit.days : [],
        bioLinks:
          links && typeof links.tiktok === 'string' && typeof links.youtube === 'string'
            ? links
            : null,
        items: kit.items,
      })
    } catch {
      setError('숏폼 키트를 불러오지 못했어요.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load(date)
  }, [date, load])

  const render = async (item: ShortVideoKitItem) => {
    setRendering(item.draftId)
    setError(null)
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
      const code = json?.error?.message || ''
      setError(RENDER_ERROR_KO[code] ?? `렌더에 실패했어요 (${res.status}).`)
    } catch {
      setError('렌더 중 오류가 발생했어요.')
    } finally {
      setRendering(null)
    }
  }

  const current = data?.date ?? date
  return (
    <div
      className="mb-6 rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm"
      data-testid="short-video-kit"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">
          🎬 숏폼 영상 키트 (틱톡·유튜브 쇼츠 직접 올리기)
        </p>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="text-xs text-stone-500 underline underline-offset-2"
        >
          {open ? '접기' : '펼치기'}
        </button>
      </div>

      {open ? (
        <>
          <p className="mt-1 text-xs text-stone-600">
            틱톡은 우리 앱이 올린 글을 비공개로 막아서 직접 올려야 해요. 영상을 내려받고, 캡션을
            복사해 틱톡·유튜브 앱에서 올리세요(하루 10분). 인스타 릴스는 자동으로 올라갑니다.
          </p>

          {data?.bioLinks ? (
            <div className="mt-2 grid gap-2 text-xs md:grid-cols-2">
              {(
                [
                  ['틱톡 프로필 링크 (팔로워 1,000명이나 확인된 사업자부터)', data.bioLinks.tiktok],
                  ['유튜브 채널 링크', data.bioLinks.youtube],
                ] as const
              ).map(([label, link]) => (
                <div
                  key={label}
                  className="flex items-center justify-between gap-2 rounded-lg bg-stone-50 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-stone-700">{label}</p>
                    <p className="truncate font-mono text-[11px] text-stone-600">{link}</p>
                  </div>
                  <CopyButton text={link} />
                </div>
              ))}
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {(data?.days ?? []).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDate(d)}
                className={
                  d === current
                    ? 'rounded-full bg-stone-900 px-3 py-1 text-xs font-medium text-white'
                    : 'rounded-full bg-stone-100 px-3 py-1 text-xs text-stone-600 hover:bg-stone-200'
                }
              >
                {d === data?.today ? `오늘 ${d.slice(5)}` : d.slice(5)}
              </button>
            ))}
            <span className="text-[11px] text-stone-400">미국 동부 날짜 · 최근 7일</span>
          </div>

          {error ? (
            <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          ) : null}

          <div className="mt-3 space-y-3">
            {loading ? (
              <p className="py-6 text-center text-xs text-stone-400">불러오는 중…</p>
            ) : !data || data.items.length === 0 ? (
              <p className="py-6 text-center text-xs text-stone-500">
                이 날짜엔 영상으로 만들 초안이 없어요.
              </p>
            ) : (
              data.items.map((item) => (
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

          <p className="mt-3 text-[11px] leading-relaxed text-stone-400">
            ※ 캡션·제목은 그날 초안 문구에서 자동으로 만든 것(링크·참여 유도 문구 제외)이에요. 올릴
            때 앱 안 음악을 하나 깔면 좋아요. 쇼츠 설명란 링크는 눌리지 않아서 채널 링크로
            안내합니다.
          </p>
        </>
      ) : null}
    </div>
  )
}
