'use client';

import { createFileRoute, notFound } from '@/src/lib/router-compat';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { DynamicTemplateRenderer } from '@/components/cms/dynamic-template-renderer';
import { Loader2 } from 'lucide-react';
import Link from 'next/link';
import { ButtonPrimary } from '@/src/components/shared/ui/button';

const Route = createFileRoute('/p/$slug')({
  component: CmsPage,
});

type Content = {
  hero?: { eyebrow?: string; title?: string; subtitle?: string };
  body?: string;
  sections?: { title: string; body: string }[];
  vendors?: { name: string; us?: boolean; notes?: string }[];
};

function CmsPage() {
  const { slug } = Route.useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ['cms-page', slug],
    queryFn: async () => {
      try {
        const res = await api.get(`/cms/pages/${slug}`);
        const page = (res as any)?.data ?? res;
        if (!page) throw notFound();
        return page;
      } catch {
        throw notFound();
      }
    },
  });

  if (isLoading) {
    return (
      <section className="grid min-h-[65vh] place-items-center pt-[160px]">
        <Loader2 className="text-secondary/60 size-7 animate-spin" />
      </section>
    );
  }

  if (error || !data) {
    return (
      <section className="pt-[190px] pb-24">
        <div className="main-container max-w-2xl text-center space-y-5">
          <h1 className="text-heading-3 text-secondary">Page not found</h1>
          <p className="text-tagline-1 text-background-14/65">
            The published CMS page you requested does not exist or has been archived.
          </p>
          <div className="pt-2 flex justify-center">
            <Link href="/resources">
              <ButtonPrimary>Explore Resources Hub</ButtonPrimary>
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const content = (data.content ?? {}) as Content;

  return (
    <section className="pt-[150px] pb-20">
      <div className="main-container">
        <DynamicTemplateRenderer content={content} fallbackTitle={data.title} />
      </div>
    </section>
  );
}

export default CmsPage;
