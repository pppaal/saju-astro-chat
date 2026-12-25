/* 신년 리포트 본문 렌더 — 보기 페이지(서버)와 구매 직후 스트리밍 미리보기(클라)가 같이 쓴다.
   모델 출력은 신뢰하지 않는다: raw HTML 은 react-markdown 기본값대로 렌더하지 않고, 이미지는
   빼고, 링크는 글자만 남긴다(외부로 나가는 링크·추적 픽셀 차단). */

import ReactMarkdown, { type Components } from 'react-markdown'
import { Prose } from '@/components/site/Prose'
import styles from './ReportMarkdown.module.css'

const COMPONENTS: Components = {
  h1: ({ children }) => <h1 className={styles.h1}>{children}</h1>,
  a: ({ children }) => <span>{children}</span>,
}

export default function ReportMarkdown({ content }: { content: string }) {
  return (
    <div className={styles.body}>
      <Prose>
        <ReactMarkdown components={COMPONENTS} disallowedElements={['img']} unwrapDisallowed>
          {content}
        </ReactMarkdown>
      </Prose>
    </div>
  )
}
