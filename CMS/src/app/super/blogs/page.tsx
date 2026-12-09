'use client';

import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import { BlogManagerStudio } from "@/components/cms/blog-manager-studio";

import { PageHeader } from "@/components/ui/page-header";
export default function SuperBlogsPage() {
  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <PageHeader title={<><span className="p-1.5 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <i className="ph-duotone ph-book-open text-xl"></i>
            </span>
            Blog Insights & Publishing Studio</>} description="Author, organize, filter, and monitor public marketing insights, editorial articles, and technical playbooks." actions={<><BreadcrumbNav
          items={[
            { label: "Dashboard", href: "/super" },
            { label: "CMS Studio", href: "/super/cms" },
            { label: "Blogs & Insights", href: "/super/blogs" },
          ]}
        /></>} />
      <BlogManagerStudio />
    </div>
  );
}
