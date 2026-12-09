import { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { blogPosts } from '@/data/blog-posts'
import { isBlockedBlogPost } from '@/data/blog/publicFilters'
import { JsonLd } from '@/components/seo/JsonLd'
import { generateJsonLd, toKoUrl } from '@/components/seo/SEO'
import BlogPostClient from './BlogPostClient'
import { KO_ENABLED } from '@/i18n/localeSwitch'

type Props = {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  if (isBlockedBlogPost({ slug })) {
    return {
      title: 'Blog',
      description: 'Explore DestinyPal blog posts and guides.',
      keywords: ['blog', 'destiny', 'saju', 'astrology', 'tarot', 'i ching', 'dream'],
      alternates: {
        canonical: `${process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'}/blog`,
        languages: {
          'en-US': `${process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'}/blog`,
          ...(KO_ENABLED
            ? { 'ko-KR': `${process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'}/ko/blog` }
            : {}),
          'x-default': `${process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'}/blog`,
        },
      },
    }
  }
  const post = blogPosts.find((p) => p.slug === slug)

  if (!post || isBlockedBlogPost(post)) {
    return {
      title: 'Post Not Found - Blog',
      description: 'The requested blog post could not be found.',
    }
  }

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'
  const postUrl = `${baseUrl}/blog/${post.slug}`
  const koPostUrl = toKoUrl(postUrl, baseUrl)

  return {
    title: post.title,
    description: post.excerpt,
    keywords: [
      post.category,
      'fortune telling',
      'divination',
      'destiny',
      'saju',
      'astrology',
      'tarot',
    ],
    openGraph: {
      title: post.title,
      description: post.excerpt,
      type: 'article',
      // 제목·요약(post.title/excerpt)이 영어라 en_US. ko_KR 대체는 KO_ENABLED 일 때만.
      locale: 'en_US',
      ...(KO_ENABLED ? { alternateLocale: ['ko_KR'] } : {}),
      publishedTime: post.date,
      authors: ['DestinyPal'],
      tags: [post.category],
      url: `${baseUrl}/blog/${post.slug}`,
      siteName: 'DestinyPal',
      images: [
        {
          url: `${baseUrl}/og-image.png`,
          width: 1200,
          height: 630,
          alt: post.title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: post.title,
      description: post.excerpt,
      images: [`${baseUrl}/og-image.png`],
    },
    alternates: {
      // hreflang 은 /ko 경로 프리픽스 규약(proxy.ts·SEO.tsx)을 따른다.
      // canonical 은 정적 생성(generateStaticParams) 페이지라 요청 로케일을
      // 읽을 수 없어 베어(en) URL 로 고정 — 본문이 locale SSR 로 바뀌면 그때
      // SEO.tsx 의 로케일별 canonical 로 승격.
      // 영어 전용(KO_ENABLED=false) 중엔 /ko 가 영어 URL 로 308 이라 en + x-default 만.
      canonical: postUrl,
      languages: {
        'en-US': postUrl,
        ...(KO_ENABLED ? { 'ko-KR': koPostUrl } : {}),
        'x-default': postUrl,
      },
    },
  }
}

export async function generateStaticParams() {
  return blogPosts.map((post) => ({
    slug: post.slug,
  }))
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params
  if (isBlockedBlogPost({ slug })) {
    redirect('/blog')
  }
  const post = blogPosts.find((p) => p.slug === slug)

  if (!post || isBlockedBlogPost(post)) {
    notFound()
  }

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

  const articleJsonLd = generateJsonLd({
    type: 'Article',
    name: post.title,
    description: post.excerpt,
    datePublished: post.date,
    dateModified: post.date,
    image: `${baseUrl}/og-image.png`,
    url: `${baseUrl}/blog/${post.slug}`,
    author: { name: 'DestinyPal', url: baseUrl },
  })

  const breadcrumbJsonLd = generateJsonLd({
    type: 'BreadcrumbList',
    breadcrumbs: [
      { name: 'Home', url: baseUrl },
      { name: 'Blog', url: `${baseUrl}/blog` },
      { name: post.title, url: `${baseUrl}/blog/${post.slug}` },
    ],
  })

  const relatedPosts = blogPosts
    .filter((p) => p.category === post.category && p.slug !== post.slug)
    .slice(0, 3)

  return (
    <>
      <JsonLd data={articleJsonLd} />
      <JsonLd data={breadcrumbJsonLd} />
      <BlogPostClient post={post} relatedPosts={relatedPosts} />
    </>
  )
}
