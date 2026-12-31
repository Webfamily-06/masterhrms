'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { DedicatedBlogEditor } from '@/components/cms/dedicated-blog-editor';

export default function BlogIdPage() {
  const params = useParams();
  const router = useRouter();
  const rawId = params?.id;
  const id = typeof rawId === 'string' ? rawId : Array.isArray(rawId) ? rawId[0] : '';

  useEffect(() => {
    if (id) {
      router.replace(`/super/blogs/${encodeURIComponent(id)}/edit`);
    }
  }, [id, router]);

  return <DedicatedBlogEditor articleId={id} isNew={false} />;
}
