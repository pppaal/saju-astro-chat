import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Prose } from '@/components/site/Prose'
import { SmartLink } from '@/components/site/SmartLink'

const SAFE_LINK = /^(?:https?:|mailto:|tel:|\/|#)/i

/** The text of a post. Rendered on the server, so no markdown code reaches the browser. */
export function PostText({ markdown }: { markdown: string }) {
  return (
    <Prose>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={(url) => (SAFE_LINK.test(url.trim()) ? url : '')}
        components={{
          a: ({ href = '', children }) => (
            <SmartLink href={href} newTab={/^https?:/i.test(href)}>
              {children}
            </SmartLink>
          ),
        }}
      >
        {markdown}
      </ReactMarkdown>
    </Prose>
  )
}
