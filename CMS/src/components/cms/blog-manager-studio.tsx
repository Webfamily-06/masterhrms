'use client';
import { DatePickerInput } from "@/components/ui/date-picker-input";

import React, { useState, useMemo, useEffect } from 'react';
import { AnimatedFileUpload } from '@/components/file-upload';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getResolvedPublicDomain } from '@/lib/platform-domain';
import { api, unwrapArray } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import {
  BookOpen,
  Plus,
  Search,
  Edit,
  Trash2,
  Eye,
  Loader2,
  Image as ImageIcon,
  CheckCircle2,
  Calendar,
  User,
  Tag as TagIcon,
  ExternalLink,
  FolderPlus,
  Settings,
  Grid,
  List,
  Sparkles,
  Filter,
  RefreshCw,
  Clock,
  Layers,
  ChevronLeft,
  ChevronRight,
  X,
  Globe,
  Sliders,
  Bold,
  Italic,
  Strikethrough,
  Heading1,
  Heading2,
  ListOrdered,
  Quote,
  Code,
  Link2,
} from 'lucide-react';
import type { CmsPage } from '@/app/super/cms/page';

export interface BlogCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
}

export interface BlogTag {
  id: string;
  name: string;
  slug: string;
}

const DEFAULT_CATEGORIES: BlogCategory[] = [
  { id: 'cat-1', name: 'ERP Systems', slug: 'erp-systems', description: 'Core ERP architecture, databases, and enterprise planning.' },
  { id: 'cat-2', name: 'Global Payroll & Tax', slug: 'global-payroll-tax', description: 'Automated payroll calculations, statutory deductions, and cross-border pay runs.' },
  { id: 'cat-3', name: 'Workforce AI', slug: 'workforce-ai', description: 'Generative AI, talent analytics, and automated decision workflows.' },
  { id: 'cat-4', name: 'Supply Chain & Operations', slug: 'supply-chain-operations', description: 'Procurement, inventory tracking, and warehouse logistics.' },
  { id: 'cat-5', name: 'Compliance & HRMS', slug: 'compliance-hrms', description: 'Labor laws, audits, privacy standards, and statutory filings.' },
  { id: 'cat-6', name: 'Automation Insights', slug: 'automation-insights', description: 'Automated operational playbooks, schedulers, and routine elimination.' },
];

const DEFAULT_TAGS: BlogTag[] = [
  { id: 'tag-1', name: 'Payroll', slug: 'payroll' },
  { id: 'tag-2', name: 'AI', slug: 'ai' },
  { id: 'tag-3', name: 'Compliance', slug: 'compliance' },
  { id: 'tag-4', name: 'Automation', slug: 'automation' },
  { id: 'tag-5', name: 'Integration', slug: 'integration' },
  { id: 'tag-6', name: 'Security', slug: 'security' },
];

export function BlogManagerStudio() {
  const router = useRouter();
  const qc = useQueryClient();
  const [resolvedDomain, setResolvedDomain] = useState(getResolvedPublicDomain);

  useEffect(() => {
    setResolvedDomain(getResolvedPublicDomain());
    if (typeof window !== 'undefined') {
      const catParam = new URLSearchParams(window.location.search).get('category');
      if (catParam) {
        setSelectedCat(catParam);
        setCurrentPage(1);
      }
    }
  }, []);

  // View & Filter State
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'published' | 'draft'>('all');
  const [selectedTag, setSelectedTag] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 8;

  // Dialog State
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isTagModalOpen, setIsTagModalOpen] = useState(false);
  const [deletingBlog, setDeletingBlog] = useState<CmsPage | null>(null);

  // Category & Tag Form State
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newTagName, setNewTagName] = useState('');

  // 1. Fetch Categories
  const { data: categories = DEFAULT_CATEGORIES } = useQuery<BlogCategory[]>({
    queryKey: ['cms-blog-categories'],
    queryFn: async () => {
      try {
        const page = await api.get('/cms/pages/system-blog-categories');
        if (page?.content && Array.isArray(page.content.categories)) {
          return page.content.categories.map((c: any) =>
            typeof c === 'string'
              ? { id: `cat-${c.toLowerCase().replace(/[^a-z0-9]/g, '-')}`, name: c, slug: c.toLowerCase().replace(/[^a-z0-9]/g, '-') }
              : c
          );
        }
        return DEFAULT_CATEGORIES;
      } catch {
        return DEFAULT_CATEGORIES;
      }
    },
  });

  // 2. Fetch Tags
  const { data: tags = DEFAULT_TAGS } = useQuery<BlogTag[]>({
    queryKey: ['cms-blog-tags'],
    queryFn: async () => {
      try {
        const page = await api.get('/cms/pages/system-blog-tags');
        if (page?.content && Array.isArray(page.content.tags)) {
          return page.content.tags;
        }
        return DEFAULT_TAGS;
      } catch {
        return DEFAULT_TAGS;
      }
    },
  });

  // 3. Fetch Blogs from shared CMS Pages
  const { data: pages = [], isLoading, isError: isBlogsError, error: blogsError, refetch } = useQuery<CmsPage[]>({
    queryKey: ['cms-pages'],
    queryFn: async () => {
      const list = await api.get('/cms/pages');
      return unwrapArray<CmsPage>(list);
    },
  });

  const blogs = useMemo(() => {
    return pages.filter(
      (p: any) =>
        (p.slug && p.slug.startsWith('blog-')) ||
        p.slug === 'resource-blogs' ||
        p.content?.category === 'Blogs' ||
        p.content?.category === 'ERP Systems'
    );
  }, [pages]);

  // Category Mutations
  const categoryMutation = useMutation({
    mutationFn: async (updated: BlogCategory[]) => {
      await api.put('/cms/pages/system-blog-categories', {
        title: 'System Blog Categories',
        content: { categories: updated },
        published: true,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cms-blog-categories'] });
      toast.success('Categories updated successfully!');
      setNewCatName('');
      setNewCatDesc('');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to update categories'),
  });

  // Tag Mutations
  const tagMutation = useMutation({
    mutationFn: async (updated: BlogTag[]) => {
      await api.put('/cms/pages/system-blog-tags', {
        title: 'System Blog Tags',
        content: { tags: updated },
        published: true,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cms-blog-tags'] });
      toast.success('Tags updated successfully!');
      setNewTagName('');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to update tags'),
  });

  // Blog Delete Mutation
  const deleteBlogMutation = useMutation({
    mutationFn: async (slug: string) => {
      await api.delete(`/cms/pages/${slug}`);
    },
    onSuccess: () => {
      toast.success('Blog post deleted successfully');
      qc.invalidateQueries({ queryKey: ['super-dedicated-blogs'] });
      qc.invalidateQueries({ queryKey: ['cms-pages'] });
      qc.invalidateQueries({ queryKey: ['public-resources-articles'] });
      setDeletingBlog(null);
    },
    onError: (err: any) => toast.error(err.message || 'Failed to delete blog'),
  });

  // Filter Blogs
  const filteredBlogs = useMemo(() => {
    return blogs.filter((b) => {
      const cat = b.content?.category || 'ERP Systems';
      const catMatch = selectedCat === 'all' || cat === selectedCat;
      const statusMatch =
        selectedStatus === 'all' ||
        (selectedStatus === 'published' && b.published) ||
        (selectedStatus === 'draft' && !b.published);
      const postTags: string[] = Array.isArray(b.content?.tags) ? b.content.tags : [];
      const tagMatch = selectedTag === 'all' || postTags.includes(selectedTag);
      const searchLower = search.toLowerCase();
      const searchMatch =
        !search ||
        b.title.toLowerCase().includes(searchLower) ||
        b.slug.toLowerCase().includes(searchLower) ||
        (b.content?.excerpt || '').toLowerCase().includes(searchLower) ||
        (b.content?.author || '').toLowerCase().includes(searchLower);

      return catMatch && statusMatch && tagMatch && searchMatch;
    });
  }, [blogs, selectedCat, selectedStatus, selectedTag, search]);

  // Paginated Blogs
  const paginatedBlogs = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredBlogs.slice(start, start + pageSize);
  }, [filteredBlogs, currentPage, pageSize]);

  const totalPages = Math.ceil(filteredBlogs.length / pageSize) || 1;

  // Handlers
  function handleOpenCreate() {
    router.push('/super/blogs/new');
  }

  function handleOpenEdit(blog: CmsPage) {
    if (blog?.id) {
      router.push(`/super/blogs/${blog.id}/edit`);
    } else {
      router.push(`/super/blogs/${blog.slug.replace(/^blog-/, '')}/edit`);
    }
  }

  function handleAddCategorySubmit() {
    const trimmed = newCatName.trim();
    if (!trimmed) return toast.error('Category name required');
    if (categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
      return toast.error('Category already exists');
    }
    const newCat: BlogCategory = {
      id: `cat-${Date.now()}`,
      name: trimmed,
      slug: trimmed.toLowerCase().replace(/[^a-z0-9]/g, '-'),
      description: newCatDesc.trim() || undefined,
    };
    categoryMutation.mutate([...categories, newCat]);
  }

  function handleDeleteCategorySubmit(cat: BlogCategory) {
    // Safety check: count posts assigned to this category
    const assignedCount = blogs.filter((b) => (b.content?.category || 'ERP Systems') === cat.name).length;
    if (assignedCount > 0) {
      return toast.error(
        `Cannot delete category "${cat.name}". ${assignedCount} blog post(s) are assigned to it. Reassign them first.`
      );
    }
    categoryMutation.mutate(categories.filter((c) => c.id !== cat.id));
  }

  function handleAddTagSubmit() {
    const trimmed = newTagName.trim();
    if (!trimmed) return toast.error('Tag name required');
    if (tags.some((t) => t.name.toLowerCase() === trimmed.toLowerCase())) {
      return toast.error('Tag already exists');
    }
    const newT: BlogTag = {
      id: `tag-${Date.now()}`,
      name: trimmed,
      slug: trimmed.toLowerCase().replace(/[^a-z0-9]/g, '-'),
    };
    tagMutation.mutate([...tags, newT]);
  }

  return (
    <div className="space-y-6">
      {/* Top Action Toolbar */}
      <Card className="p-3.5 border-border/70 shadow-xs bg-card">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Left Toolbar Controls: Metrics & Filters */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="h-9 px-3 rounded-lg border border-border/70 bg-muted/40 flex items-center gap-2 text-xs font-semibold text-foreground shrink-0 shadow-2xs">
              <BookOpen className="size-4 text-primary shrink-0" />
              <span>{filteredBlogs.length} Articles</span>
            </div>

            <div className="h-5 w-px bg-border/70 hidden sm:block shrink-0" />

            {/* Category Filter */}
            <Select value={selectedCat} onValueChange={(v) => { setSelectedCat(v); setCurrentPage(1); }}>
              <SelectTrigger className="h-9 text-xs w-[160px] rounded-lg border-border/70 bg-background shadow-2xs">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.name}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Status Filter */}
            <Select value={selectedStatus} onValueChange={(v: any) => { setSelectedStatus(v); setCurrentPage(1); }}>
              <SelectTrigger className="h-9 text-xs w-[130px] rounded-lg border-border/70 bg-background shadow-2xs">
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="published">Published</SelectItem>
                <SelectItem value="draft">Drafts</SelectItem>
              </SelectContent>
            </Select>

            {/* View Mode Toggle */}
            <div className="flex items-center border border-border/70 rounded-lg p-0.5 bg-muted/30 shadow-2xs">
              <Button
                variant={viewMode === 'list' ? 'secondary' : 'ghost'}
                size="icon"
                className="size-7.5 rounded-md"
                onClick={() => setViewMode('list')}
                title="List View"
                aria-label="List View"
              >
                <List className="size-3.5" />
              </Button>
              <Button
                variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
                size="icon"
                className="size-7.5 rounded-md"
                onClick={() => setViewMode('grid')}
                title="Grid View"
                aria-label="Grid View"
              >
                <Grid className="size-3.5" />
              </Button>
            </div>
          </div>

          {/* Right Toolbar Controls: Search & Primary Actions */}
          <div className="flex items-center gap-2 flex-wrap justify-start lg:justify-end">
            <div className="relative flex-1 sm:w-64 min-w-[200px]">
              <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <Input
                placeholder="Search articles..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
                className="h-9 pl-9 pr-8 text-xs rounded-lg border-border/70 bg-background focus-visible:ring-1 focus-visible:ring-primary shadow-2xs"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => { setSearch(''); setCurrentPage(1); }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground size-4 flex items-center justify-center rounded-xs"
                  aria-label="Clear search"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsCategoryModalOpen(true)}
              className="h-9 text-xs font-medium gap-1.5 rounded-lg border-border/70 hover:bg-muted/60 shadow-2xs"
            >
              <FolderPlus className="size-3.5" /> Categories
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsTagModalOpen(true)}
              className="h-9 text-xs font-medium gap-1.5 rounded-lg border-border/70 hover:bg-muted/60 shadow-2xs"
            >
              <TagIcon className="size-3.5" /> Tags
            </Button>

            <Button
              size="sm"
              onClick={handleOpenCreate}
              className="h-9 text-xs font-semibold gap-1.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs px-4"
            >
              <Plus className="size-3.5" /> Create Article
            </Button>
          </div>
        </div>
      </Card>

      {/* Main Content: List or Grid */}
      {isBlogsError && (
        <Card className="p-4 border-destructive/30 bg-destructive/5 flex items-center justify-between gap-3">
          <div className="text-xs text-destructive">
            <strong>Failed to load blog posts:</strong> {(blogsError as any)?.message || 'Request failed'}
          </div>
          <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
        </Card>
      )}
      {isLoading ? (
        <div className="py-24 grid place-items-center bg-card rounded-xl border border-border/60">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="size-8 animate-spin text-primary" />
            <p className="text-xs text-muted-foreground">Loading articles from CMS...</p>
          </div>
        </div>
      ) : paginatedBlogs.length === 0 ? (
        <Card className="p-16 text-center text-muted-foreground border border-border/70">
          <BookOpen className="size-10 mx-auto mb-3 opacity-30 text-primary" />
          <h3 className="text-sm font-semibold text-foreground">No blog articles found</h3>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
            {search || selectedCat !== 'all' || selectedStatus !== 'all'
              ? 'No articles match your active search and filter criteria. Try clearing filters.'
              : 'Start building your platform blog library by creating your first article.'}
          </p>
          <div className="flex items-center justify-center gap-2 mt-5">
            {(search || selectedCat !== 'all' || selectedStatus !== 'all') && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => { setSearch(''); setSelectedCat('all'); setSelectedStatus('all'); }}
                className="h-9 text-xs"
              >
                Clear Filters
              </Button>
            )}
            <Button size="sm" onClick={handleOpenCreate} className="h-9 text-xs gap-1.5">
              <Plus className="size-3.5" /> Create Article
            </Button>
          </div>
        </Card>
      ) : viewMode === 'grid' ? (
        /* GRID VIEW */
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {paginatedBlogs.map((post) => {
              const c = post.content || {};
              const cleanSlug = post.slug.replace(/^blog-/, '');
              const publicUrl = `/blog/${cleanSlug}`;

              return (
                <Card key={post.id} className="overflow-hidden border border-border/70 flex flex-col justify-between hover:shadow-md transition-shadow bg-card">
                  <div>
                    <div className="h-44 bg-secondary/30 relative overflow-hidden flex items-center justify-center border-b border-border/50">
                      {c.coverImage ? (
                        <img
                          src={c.coverImage}
                          alt={c.coverImageAlt || post.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="text-muted-foreground flex flex-col items-center gap-1.5">
                          <ImageIcon className="size-8 opacity-40" />
                          <span className="text-[10px] font-medium">No Cover Image</span>
                        </div>
                      )}
                      <Badge
                        variant={post.published ? 'default' : 'outline'}
                        className={`absolute top-2.5 right-2.5 text-[10px] font-semibold tracking-wider ${
                          post.published
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-background/90 text-muted-foreground'
                        }`}
                      >
                        {post.published ? 'Live' : 'Draft'}
                      </Badge>
                    </div>

                    <CardContent className="p-4 space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <Badge variant="outline" className="text-[10px] font-medium border-primary/20 bg-primary/5 text-primary">
                          {c.category || 'ERP Systems'}
                        </Badge>
                        <span className="flex items-center gap-1 text-[11px]">
                          <Clock className="size-3" /> {c.readTime || '5 min read'}
                        </span>
                      </div>

                      <h3
                        onClick={() => handleOpenEdit(post)}
                        className="font-bold text-sm line-clamp-2 text-foreground hover:text-primary transition-colors cursor-pointer pt-1"
                      >
                        {post.title}
                      </h3>
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {c.excerpt || post.meta_description || 'No summary excerpt provided.'}
                      </p>
                    </CardContent>
                  </div>

                  <div className="p-3 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground bg-muted/20">
                    <span className="truncate max-w-[120px] tabular-nums text-[10px] text-muted-foreground/80">/{cleanSlug}</span>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground"
                        onClick={() => window.open(publicUrl, '_blank')}
                        title="View Live Page"
                        aria-label="View Live Page"
                      >
                        <ExternalLink className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 rounded-lg hover:bg-muted text-muted-foreground hover:text-primary"
                        onClick={() => handleOpenEdit(post)}
                        title="Edit Article"
                        aria-label="Edit Article"
                      >
                        <Edit className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 rounded-lg hover:bg-rose-500/10 text-rose-500 hover:text-rose-600"
                        onClick={() => setDeletingBlog(post)}
                        title="Delete Article"
                        aria-label="Delete Article"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Grid View Pagination */}
          <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 px-1">
            <span>
              Showing {(currentPage - 1) * pageSize + 1} to{' '}
              {Math.min(currentPage * pageSize, filteredBlogs.length)} of {filteredBlogs.length} articles
            </span>
            {totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => p - 1)}
                  className="h-8 gap-1 text-xs"
                >
                  <ChevronLeft className="size-3.5" /> Previous
                </Button>
                <span className="px-2 tabular-nums text-xs">
                  {currentPage} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => p + 1)}
                  className="h-8 gap-1 text-xs"
                >
                  Next <ChevronRight className="size-3.5" />
                </Button>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* LIST / TABLE VIEW */
        <Card className="border border-border/70 shadow-xs overflow-hidden bg-card">
          <div className="overflow-x-auto min-h-[300px] flex flex-col justify-between">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/50 font-semibold border-b border-border/70 text-[11px] text-muted-foreground uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-3 pl-4 w-12 text-center">#</th>
                  <th className="py-3 px-4">Article Title & Slug</th>
                  <th className="py-3 px-4 w-44">Category & Tags</th>
                  <th className="py-3 px-4 w-32 text-center">Status</th>
                  <th className="py-3 px-4 w-40">Author & Date</th>
                  <th className="py-3 px-4 pr-5 w-32 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {paginatedBlogs.map((post, idx) => {
                  const c = post.content || {};
                  const cleanSlug = post.slug.replace(/^blog-/, '');
                  const publicUrl = `/blog/${cleanSlug}`;

                  return (
                    <tr key={post.id} className="hover:bg-muted/30 transition-colors group">
                      <td className="py-3.5 px-3 pl-4 text-center tabular-nums text-muted-foreground align-middle">
                        {(currentPage - 1) * pageSize + idx + 1}
                      </td>
                      <td className="py-3.5 px-4 align-middle">
                        <div className="flex items-center gap-3">
                          <div className="size-10 rounded-lg bg-secondary/40 border border-border/60 overflow-hidden shrink-0 flex items-center justify-center shadow-2xs">
                            {c.coverImage ? (
                              <img src={c.coverImage} alt={post.title} className="w-full h-full object-cover" />
                            ) : (
                              <BookOpen className="size-4 opacity-40 text-muted-foreground" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div
                              onClick={() => handleOpenEdit(post)}
                              className="font-semibold text-foreground text-xs hover:text-primary transition-colors cursor-pointer line-clamp-1"
                            >
                              {post.title}
                            </div>
                            <div className="text-[11px] text-muted-foreground/80 truncate max-w-sm mt-0.5">
                              /blog/{cleanSlug}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-middle">
                        <Badge variant="outline" className="text-[10px] font-medium border-primary/20 bg-primary/5 text-primary">
                          {c.category || 'ERP Systems'}
                        </Badge>
                        {Array.isArray(c.tags) && c.tags.length > 0 && (
                          <div className="flex gap-1 mt-1.5 flex-wrap">
                            {c.tags.slice(0, 3).map((t: string) => (
                              <span key={t} className="text-[9px] bg-muted px-1.5 py-0.5 rounded-md text-muted-foreground border border-border/40">
                                #{t}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center align-middle">
                        <Badge
                          variant={post.published ? 'default' : 'outline'}
                          className={`text-[10px] font-semibold inline-flex items-center gap-1.5 ${
                            post.published
                              ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                              : 'bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          <span
                            className={`size-1.5 rounded-full ${
                              post.published ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                          />
                          {post.published ? 'Published' : 'Draft'}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-muted-foreground text-[11px] align-middle">
                        <div className="font-medium text-foreground">{c.author || 'Editorial Team'}</div>
                        <div className="text-[10px] opacity-70 flex items-center gap-1 mt-0.5">
                          <Calendar className="size-2.5" />
                          {c.publishedAt || (post.created_at ? new Date(post.created_at).toLocaleDateString() : '—')}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 pr-5 text-right align-middle">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground"
                            onClick={() => window.open(publicUrl, '_blank')}
                            title="Open Live Public Route"
                            aria-label="Open Live Public Route"
                          >
                            <ExternalLink className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 rounded-lg hover:bg-muted text-muted-foreground hover:text-primary"
                            onClick={() => handleOpenEdit(post)}
                            title="Edit Blog"
                            aria-label="Edit Blog"
                          >
                            <Edit className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 rounded-lg hover:bg-rose-500/10 text-rose-500 hover:text-rose-600"
                            onClick={() => setDeletingBlog(post)}
                            title="Delete Blog"
                            aria-label="Delete Blog"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Persistent Table Footer */}
            <div className="border-t border-border/70 p-3 bg-muted/20 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
              <span>
                Showing {(currentPage - 1) * pageSize + 1} to{' '}
                {Math.min(currentPage * pageSize, filteredBlogs.length)} of {filteredBlogs.length} articles
              </span>

              {totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => p - 1)}
                    className="h-8 gap-1 text-xs"
                  >
                    <ChevronLeft className="size-3.5" /> Previous
                  </Button>
                  <span className="px-2 tabular-nums text-xs">
                    {currentPage} / {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => p + 1)}
                    className="h-8 gap-1 text-xs"
                  >
                    Next <ChevronRight className="size-3.5" />
                  </Button>
                </div>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* ── Delete Confirmation Dialog ─── */}
      <Dialog open={!!deletingBlog} onOpenChange={(open) => !open && setDeletingBlog(null)}>
        <DialogContent variant="modal" className="max-w-md p-6">
          <DialogHeader>
            <DialogTitle className="text-destructive flex items-center gap-2">
              <Trash2 className="size-5" /> Delete Blog Article?
            </DialogTitle>
            <DialogDescription className="text-xs pt-1">
              Are you sure you want to permanently delete article &quot;{deletingBlog?.title}&quot;? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-4">
            <Button variant="outline" onClick={() => setDeletingBlog(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => deletingBlog && deleteBlogMutation.mutate(deletingBlog.slug)}
              disabled={deleteBlogMutation.isPending}
            >
              {deleteBlogMutation.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              Permanently Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Category Manager Modal ─── */}
      <Dialog open={isCategoryModalOpen} onOpenChange={setIsCategoryModalOpen}>
        <DialogContent className="max-w-md p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FolderPlus className="size-5 text-primary" /> Manage Blog Categories
            </DialogTitle>
            <DialogDescription className="text-xs">
              Create, view, and organize topics for your enterprise knowledge hub.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2 text-xs">
            {/* Add Category Form */}
            <div className="p-3 border rounded-lg bg-secondary/20 space-y-2">
              <Label className="font-semibold">Add New Category</Label>
              <Input
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Category Name (e.g. AI Automation)"
                className="h-8 text-xs"
              />
              <Input
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
                placeholder="Short Description (optional)"
                className="h-8 text-xs"
              />
              <Button
                size="sm"
                onClick={handleAddCategorySubmit}
                disabled={categoryMutation.isPending}
                className="w-full h-8 text-xs gap-1.5"
              >
                <Plus className="size-3.5" /> Add Category
              </Button>
            </div>

            {/* Existing Categories List */}
            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
              {categories.map((cat) => {
                const count = blogs.filter((b) => (b.content?.category || 'ERP Systems') === cat.name).length;
                return (
                  <div key={cat.id} className="flex items-center justify-between p-2 border rounded-md bg-card">
                    <div>
                      <div className="font-semibold text-foreground text-xs">{cat.name}</div>
                      <div className="text-[10px] text-muted-foreground tabular-nums">
                        slug: /{cat.slug} • {count} post{count !== 1 ? 's' : ''}
                      </div>
                    </div>
                    <Button aria-label="Delete Category"
                      variant="ghost"
                      size="icon"
                      className="size-7 text-rose-500 hover:text-rose-600 hover:bg-rose-50"
                      onClick={() => handleDeleteCategorySubmit(cat)}
                      title="Delete Category"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>

          <DialogFooter className="mt-2">
            <Button variant="outline" onClick={() => setIsCategoryModalOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Tag Manager Modal ─── */}
      <Dialog open={isTagModalOpen} onOpenChange={setIsTagModalOpen}>
        <DialogContent className="max-w-md p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <TagIcon className="size-5 text-primary" /> Manage Blog Tags
            </DialogTitle>
            <DialogDescription className="text-xs">
              Add and maintain topic tags for cross-filtering articles.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2 text-xs">
            <div className="flex items-center gap-2">
              <Input
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                placeholder="New tag name (e.g. Docker, Microservices)..."
                className="h-8 text-xs"
              />
              <Button
                size="sm"
                onClick={handleAddTagSubmit}
                disabled={tagMutation.isPending}
                className="h-8 text-xs gap-1 shrink-0"
              >
                <Plus className="size-3.5" /> Add Tag
              </Button>
            </div>

            <div className="flex flex-wrap gap-1.5 max-h-60 overflow-y-auto p-2 border rounded-lg bg-card">
              {tags.map((t) => (
                <Badge key={t.id} variant="secondary" className="gap-1.5 text-xs py-1">
                  #{t.name}
                  <X
                    className="size-3 cursor-pointer hover:text-destructive"
                    onClick={() => tagMutation.mutate(tags.filter((x) => x.id !== t.id))}
                  />
                </Badge>
              ))}
            </div>
          </div>

          <DialogFooter className="mt-2">
            <Button variant="outline" onClick={() => setIsTagModalOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default BlogManagerStudio;
