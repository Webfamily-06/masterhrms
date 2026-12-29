import { safeJsonLd } from "@/lib/safe-json-ld";
import DetailsInfo from '@/src/components/blog-details/details-info';
import CTA from '@/src/components/shared/cta';
import { BlogPost } from '@/src/interface/interface';
import {
  getTrustedCanonicalBlogUrl,
  getTrustedCanonicalDomain,
  validateCanonicalUrlOverride,
  resolveMediaAssetUrl,
} from '@/lib/platform-domain';
import getMarkDownContent from '@/src/utils/getMarkDownContent';
import getMarkDownData from '@/src/utils/getMarkDownData';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function generateStaticParams() {
  const posts = getMarkDownData<BlogPost>('src/data/blog', false, 'order');
  return posts.map((post) => ({ slug: post.slug }));
}

const internalApiBase = process.env.SERVER_URL || process.env.INTERNAL_API_URL || process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || (process.env.NEXT_PUBLIC_APP_URL ? `${process.env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, '')}/api` : '') || (process.env.NODE_ENV === 'production' ? '' : 'http://127.0.0.1:4000');

async function verifySuperAdmin(token: string): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch(new URL('/api/auth/me', internalApiBase).toString(), {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!res.ok) return false;
    const user = await res.json();
    return Array.isArray(user?.roles) && user.roles.includes('super_admin');
  } catch {
    return false;
  }
}

async function getPostData(
  slug: string,
  isPreview: boolean = false,
  authToken?: string
): Promise<{ data: Partial<BlogPost>; content: string; isDraftPreview?: boolean } | null> {
  const isSuperAdmin = authToken ? await verifySuperAdmin(authToken) : false;

  // 1. Check CMS MySQL database first via API
  try {
    const candidateSlugs = [slug, `blog-${slug}`];
    for (const s of candidateSlugs) {
      const headers: Record<string, string> = {};
      if (authToken) {
        headers['Authorization'] = `Bearer ${authToken}`;
      }
      const res = await fetch(new URL(`/api/cms/pages/${encodeURIComponent(s)}`, internalApiBase).toString(), {
        headers,
        cache: 'no-store',
      });
      if (res.ok) {
        const page = await res.json();
        if (page) {
          // If page is published, anyone can view it
          if (page.published) {
            const c = page.content || {};
            const fallbackCover = c.coverImage || '/images/blog/blog-1.jpg';
            return {
              data: {
                title: page.title || 'Untitled Post',
                slug: page.slug.replace(/^blog-/, ''),
                image: fallbackCover,
                heroImageLeft: fallbackCover,
                heroImageRight: fallbackCover,
                publishedAt: c.publishedAt || (page.created_at ? new Date(page.created_at).toLocaleDateString() : 'Recent'),
                dateTime: page.created_at || new Date().toISOString(),
                readTime: c.readTime || '5 min read',
                authorName: c.author || 'Master HRMS Editorial',
                authorImage: '/images/ns-avatar-8.jpg',
                footerAuthorName: c.author || 'Master HRMS Editorial',
                footerAuthorImage: '/images/ns-avatar-8.jpg',
                category: c.category || 'ERP Insights',
                tags: Array.isArray(c.tags) ? c.tags : [],
                excerpt: c.excerpt || page.meta_description || c.hero?.subtitle || '',
                coverImage: fallbackCover,
                coverImageAlt: c.coverImageAlt || page.title,
                seoTitle: c.seoTitle || page.title,
                seoDescription: c.seoDescription || page.meta_description || c.excerpt || '',
                canonicalUrl: c.canonicalUrl || '',
                socialImage: c.socialImage || fallbackCover,
              } as Partial<BlogPost>,
              content: c.body || c.richText || c.excerpt || '',
            };
          }

          // If page is an UNPUBLISHED DRAFT:
          // Strictly REQUIRE both explicit preview parameter AND verified Super Admin session
          if (isPreview && isSuperAdmin) {
            const c = page.content || {};
            const fallbackCover = c.coverImage || '/images/blog/blog-1.jpg';
            return {
              data: {
                title: page.title || 'Untitled Draft Post',
                slug: page.slug.replace(/^blog-/, ''),
                image: fallbackCover,
                heroImageLeft: fallbackCover,
                heroImageRight: fallbackCover,
                publishedAt: c.publishedAt || 'Unpublished Draft',
                dateTime: page.created_at || new Date().toISOString(),
                readTime: c.readTime || '5 min read',
                authorName: c.author || 'Master HRMS Editorial',
                authorImage: '/images/ns-avatar-8.jpg',
                footerAuthorName: c.author || 'Master HRMS Editorial',
                footerAuthorImage: '/images/ns-avatar-8.jpg',
                category: c.category || 'ERP Insights',
                tags: Array.isArray(c.tags) ? c.tags : [],
                excerpt: c.excerpt || page.meta_description || c.hero?.subtitle || '',
                coverImage: fallbackCover,
                coverImageAlt: c.coverImageAlt || page.title,
                seoTitle: c.seoTitle || page.title,
                seoDescription: c.seoDescription || page.meta_description || c.excerpt || '',
                canonicalUrl: c.canonicalUrl || '',
                socialImage: c.socialImage || fallbackCover,
              } as Partial<BlogPost>,
              content: c.body || c.richText || c.excerpt || '',
              isDraftPreview: true,
            };
          }

          // If it is a draft in the database and user is unauthorized, do NOT reveal or fall through
          return null;
        }
      }
    }
  } catch {
    // API unavailable, continue to local markdown
  }

  // 2. Fallback to local markdown file in src/data/blog/ (only for legacy static published posts)
  if (!isPreview) {
    try {
      const doc = getMarkDownContent('src/data/blog/', slug);
      if (doc?.data) {
        return {
          data: doc.data as Partial<BlogPost>,
          content: doc.content || '',
        };
      }
    } catch {
      // Markdown file not found
    }
  }

  return null;
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ preview?: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const sp = searchParams ? await searchParams : {};
  const isPreview = sp.preview === 'true';

  let token = '';
  try {
    const cookieStore = await cookies();
    token = cookieStore.get('hrms_auth_token')?.value || '';
  } catch {}

  const post = await getPostData(slug, isPreview, token);

  if (!post) {
    return {
      title: 'Post Not Found - Master HRMS',
      robots: { index: false, follow: false },
    };
  }

  // Unpublished drafts must NOT expose public SEO indexing or public metadata
  if (post.isDraftPreview) {
    return {
      title: `[DRAFT PREVIEW] ${post.data.title || 'Draft'} - Master HRMS`,
      robots: { index: false, follow: false },
    };
  }

  const cleanSlug = slug.replace(/^blog-/, '');
  const validatedOverride = validateCanonicalUrlOverride(post.data.canonicalUrl);
  const canonicalUrl = validatedOverride || getTrustedCanonicalBlogUrl(cleanSlug);
  const resolvedTitle = (post.data.seoTitle || post.data.title || 'Enterprise Blog') + ' - Master HRMS';
  const resolvedDescription =
    post.data.seoDescription ||
    post.data.excerpt ||
    'Insights, engineering guides, and workforce automation strategies from Master HRMS.';

  // Resolve absolute social image URL for Open Graph & Twitter crawlers
  const rawSocialImg = resolveMediaAssetUrl(post.data.socialImage || post.data.image || '/images/blog/blog-1.svg');
  let socialImg = rawSocialImg;
  if (socialImg.startsWith('/')) {
    const canonicalDomain = getTrustedCanonicalDomain();
    const isProd = typeof process !== 'undefined' && process.env?.NODE_ENV === 'production';
    const protocol = isProd ? 'https:' : canonicalDomain.startsWith('localhost') || canonicalDomain.startsWith('127.0.0.1') ? 'http:' : 'https:';
    socialImg = `${protocol}//${canonicalDomain}${socialImg}`;
  }

  return {
    title: { absolute: resolvedTitle },
    description: resolvedDescription,
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: resolvedTitle,
      description: resolvedDescription,
      url: canonicalUrl,
      type: 'article',
      siteName: 'Master HRMS',
      publishedTime: post.data.dateTime,
      authors: post.data.authorName ? [post.data.authorName] : ['Master HRMS Editorial'],
      images: [
        {
          url: socialImg,
          width: 1200,
          height: 630,
          alt: post.data.coverImageAlt || post.data.title || 'Article preview',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: resolvedTitle,
      description: resolvedDescription,
      images: [socialImg],
    },
  };
}

const Page = async ({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ preview?: string }>;
}) => {
  const { slug } = await params;
  const sp = searchParams ? await searchParams : {};
  const isPreview = sp.preview === 'true';

  let token = '';
  try {
    const cookieStore = await cookies();
    token = cookieStore.get('hrms_auth_token')?.value || '';
  } catch {}

  const post = await getPostData(slug, isPreview, token);

  if (!post) {
    notFound();
  }

  // Fetch related articles dynamically from authoritative API
  let relatedPosts: any[] = [];
  try {
    const res = await fetch(`${internalApiBase}/api/cms/blogs`, { cache: 'no-store' });
    if (res.ok) {
      const all = await res.json();
      if (Array.isArray(all)) {
        relatedPosts = all
          .filter((p: any) => p.published && p.slug.replace(/^blog-/, '') !== slug)
          .slice(0, 3)
          .map((p: any) => {
            const c = p.content || {};
            const rawSlug = p.slug.replace(/^blog-/, '');
            return {
              slug: rawSlug,
              title: p.title || 'Untitled Post',
              image: c.coverImage || '/images/blog/blog-1.svg',
              imageAlt: p.title || 'Master HRMS Blog Post',
              href: `/blog/${rawSlug}`,
              publishedAt: c.publishedAt || (p.created_at ? new Date(p.created_at).toLocaleDateString() : 'Recent'),
              dateTime: p.created_at || new Date().toISOString(),
              readTime: c.readTime || '5 min read',
              category: c.category || 'ERP Systems',
            };
          });
      }
    }
  } catch {}

  const cleanSlug = slug.replace(/^blog-/, '');
  const articleUrl = `https://www.masterhrms.com/blog/${cleanSlug}`;
  const articleJsonLd = !post.isDraftPreview
    ? {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'BlogPosting',
            headline: post.data.seoTitle || post.data.title || 'MasterHRMS Article',
            description:
              post.data.seoDescription ||
              post.data.excerpt ||
              'Insights and workforce compliance guides from MasterHRMS.',
            image: post.data.socialImage || post.data.image || 'https://www.masterhrms.com/og-image.png',
            datePublished: post.data.dateTime || new Date().toISOString(),
            dateModified: post.data.dateTime || new Date().toISOString(),
            author: {
              '@type': 'Person',
              name: post.data.authorName || 'MasterHRMS Editorial Team',
            },
            publisher: {
              '@type': 'Organization',
              name: 'MasterHRMS',
              logo: {
                '@type': 'ImageObject',
                url: 'https://www.masterhrms.com/logo.webp',
              },
            },
            mainEntityOfPage: {
              '@type': 'WebPage',
              '@id': articleUrl,
            },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.masterhrms.com' },
              { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://www.masterhrms.com/blog' },
              { '@type': 'ListItem', position: 3, name: post.data.title || cleanSlug, item: articleUrl },
            ],
          },
        ],
      }
    : null;

  return (
    <>
      {articleJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(articleJsonLd) }}
        />
      )}
      {post.isDraftPreview && (
        <div className="bg-amber-500/10 border-b border-amber-500/30 text-amber-700 dark:text-amber-400 px-4 py-3 text-center text-sm font-semibold flex items-center justify-center gap-2">
          <span className="inline-block size-2 rounded-full bg-amber-500 animate-pulse" />
          <span>SUPER ADMIN PREVIEW MODE — This draft article is unpublished and not visible to the public.</span>
        </div>
      )}
      <DetailsInfo data={post.data} content={post.content} relatedPosts={relatedPosts} />
      <CTA />
    </>
  );
};

export default Page;
