'use client';
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import {  createFileRoute, Link  } from "@/src/lib/router-compat";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useState, useMemo } from "react";
import { AnimatedFileUpload } from "@/components/file-upload";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  Briefcase,
  Plus,
  Search,
  Edit,
  Trash2,
  Loader2,
  Image as ImageIcon,
  CheckCircle2,
  Building2,
  TrendingUp,
  FolderPlus,
  Tag,
} from "lucide-react";
import type { CmsPage } from "@/src/app/super/cms/page";



import { PageHeader } from "@/components/ui/page-header";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";

const DEFAULT_INDUSTRIES = [
  "Manufacturing & Plant Ops",
  "Healthcare & Hospital Systems",
  "Retail & Multi-Location E-Com",
  "Logistics & Supply Chain",
  "Telecommunications & Tech",
  "Financial Services & Banking",
];

function DedicatedCaseStudiesManager() {
  const qc = useQueryClient();

  const [selectedIndustry, setSelectedIndustry] = useState<string>("All Industries");
  const [search, setSearch] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [newCatInput, setNewCatInput] = useState("");
  const [editingCaseStudy, setEditingCaseStudy] = useState<CmsPage | null>(null);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [titleManuallyEdited, setTitleManuallyEdited] = useState(false);

  // Form State
  const [form, setForm] = useState({
    title: "",
    slug: "",
    clientCompany: "",
    industry: "Manufacturing & Plant Ops",
    roiResult: "Cut operational costs by 45%",
    coverImage: "",
    excerpt: "",
    body: "",
    published: true,
  });

  // 1. REALTIME QUERY: Fetch custom categories
  const { data: industriesList = DEFAULT_INDUSTRIES } = useQuery({
    queryKey: ["realtime-case-study-categories"],
    queryFn: async () => {
      try {
        const page = await api.get("/cms/pages/system-case-study-categories");
        if (page?.content && Array.isArray(page.content.categories)) {
          return page.content.categories as string[];
        }
        return DEFAULT_INDUSTRIES;
      } catch {
        return DEFAULT_INDUSTRIES;
      }
    },
  });

  // 2. REALTIME QUERY: Fetch all Case Studies from CMS API
  const { data: caseStudies = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["super-dedicated-case-studies"],
    queryFn: async () => {
      const res = await api.get("/cms/pages");
      const list = Array.isArray(res) ? res : Array.isArray((res as any)?.data) ? (res as any).data : [];
      return list.filter(
        (p: any) =>
          p.slug.startsWith("case-study-") ||
          p.slug === "resource-case-studies" ||
          p.content?.category === "Case Studies",
      ) as CmsPage[];
    },
  });

  // Save Case Study Categories Mutation
  async function persistCategories(updated: string[]) {
    await api.put("/cms/pages/system-case-study-categories", {
      title: "System Case Study Categories",
      content: { categories: updated },
      published: true,
    });
    qc.invalidateQueries({ queryKey: ["realtime-case-study-categories"] });
  }

  // Create Category Handler
  async function handleAddCategory() {
    if (!newCatInput.trim()) return toast.error("Category name required");
    const cat = newCatInput.trim();
    if (industriesList.includes(cat)) return toast.error("Category already exists");

    try {
      await persistCategories([...industriesList, cat]);
      toast.success(`Category/Industry "${cat}" created.`);
      setNewCatInput("");
    } catch (err: any) {
      toast.error(err.message || "Failed to create category");
    }
  }

  // Delete Category Handler
  async function handleDeleteCategory(catToDelete: string) {
    if (!(await confirmAction(`Delete category "${catToDelete}"?`))) return;
    try {
      const updated = industriesList.filter((c) => c !== catToDelete);
      await persistCategories(updated);
      if (selectedIndustry === catToDelete) setSelectedIndustry("All Industries");
      toast.success(`Category "${catToDelete}" deleted`);
    } catch (err: any) {
      toast.error(err.message || "Failed to delete category");
    }
  }

  // Filter Case Studies by Search & Industry
  const filteredCaseStudies = useMemo(() => {
    return caseStudies.filter((cs) => {
      const ind = cs.content?.industry || "Manufacturing & Plant Ops";
      const indMatch = selectedIndustry === "All Industries" || ind === selectedIndustry;
      const searchMatch =
        !search ||
        cs.title.toLowerCase().includes(search.toLowerCase()) ||
        cs.slug.toLowerCase().includes(search.toLowerCase()) ||
        (cs.content?.clientCompany || "").toLowerCase().includes(search.toLowerCase());
      return indMatch && searchMatch;
    });
  }, [caseStudies, selectedIndustry, search]);

  // Handle Thumbnail Image Upload (with MIME & 1.5MB size guard)
  function handleThumbnailFile(file: File) {
    const allowed = ["image/png", "image/jpeg", "image/webp"];
    if (!allowed.includes(file.type)) {
      toast.error("Only PNG, JPEG, or WebP images are allowed for cover thumbnails.");
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      toast.error("Cover thumbnail must be 1.5 MB or smaller. Use an external CDN URL for larger assets.");
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const base64Url = ev.target?.result as string;
      setForm((prev) => ({ ...prev, coverImage: base64Url }));
      toast.success(`Case Study thumbnail "${file.name}" loaded!`);
    };
    reader.readAsDataURL(file);
  }

  // Open Dialog for Creating New Case Study
  function handleOpenCreate() {
    setEditingCaseStudy(null);
    setSlugManuallyEdited(false);
    setTitleManuallyEdited(false);
    setForm({
      title: "",
      slug: "",
      clientCompany: "",
      industry: industriesList[0] || "Manufacturing & Plant Ops",
      roiResult: "Cut operational costs by 45%",
      coverImage: "",
      excerpt: "",
      body: "",
      published: true,
    });
    setIsCreateOpen(true);
  }

  // Open Dialog for Editing Existing Case Study
  function handleOpenEdit(cs: CmsPage) {
    setEditingCaseStudy(cs);
    setSlugManuallyEdited(true);
    setTitleManuallyEdited(true);
    setForm({
      title: cs.title,
      slug: cs.slug.replace(/^case-study-/, ""),
      clientCompany: cs.content?.clientCompany || cs.title.split(" ")[0] || "Client Company",
      industry: cs.content?.industry || industriesList[0] || "Manufacturing & Plant Ops",
      roiResult: cs.content?.roiResult || cs.meta_description || "Cut operational costs by 45%",
      coverImage:
        cs.content?.coverImage || "",
      excerpt: cs.meta_description || cs.content?.hero?.subtitle || "",
      body: cs.content?.body || "",
      published: cs.published,
    });
    setIsCreateOpen(true);
  }

  // Save Case Study Mutation (Create / Update)
  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!form.title.trim() || !form.clientCompany.trim()) {
        throw new Error("Case Study Title and Client Company Name are required");
      }

      const cleanSlug = (
        form.slug || form.clientCompany.toLowerCase().replace(/[^a-z0-9-]/g, "-")
      ).replace(/^case-study-/, "");
      const finalSlug = `case-study-${cleanSlug}`;

      const contentObj = {
        category: "Case Studies",
        clientCompany: form.clientCompany,
        industry: form.industry,
        roiResult: form.roiResult,
        coverImage: form.coverImage,
        body: form.body,
        hero: {
          title: form.title,
          eyebrow: form.industry,
          subtitle: form.excerpt,
        },
      };

      if (editingCaseStudy) {
        await api.put(`/cms/pages/by-id/${editingCaseStudy.id}`, {
          title: form.title,
          slug: finalSlug,
          meta_description: form.roiResult || form.excerpt,
          content: contentObj,
          published: form.published,
        });
      } else {
        await api.post("/cms/pages", {
          title: form.title,
          slug: finalSlug,
          meta_description: form.roiResult || form.excerpt,
          content: contentObj,
          published: form.published,
        });
      }
    },
    onSuccess: () => {
      toast.success(
        editingCaseStudy
          ? "Case Study updated!"
          : "New Case Study published to public site!",
      );
      qc.invalidateQueries({ queryKey: ["super-dedicated-case-studies"] });
      qc.invalidateQueries({ queryKey: ["public-resources-articles"] });
      setIsCreateOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Delete Case Study Handler
  async function handleDeleteCaseStudy(slug: string, title: string) {
    if (!(await confirmAction(`Are you sure you want to delete case study "${title}"?`))) return;
    try {
      await api.delete(`/cms/pages/${slug}`);
      toast.success("Case Study deleted from CMS");
      qc.invalidateQueries({ queryKey: ["super-dedicated-case-studies"] });
      qc.invalidateQueries({ queryKey: ["public-resources-articles"] });
    } catch (err: any) {
      toast.error(err.message || "Failed to delete case study");
    }
  }

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <BreadcrumbNav className="mb-4" />
      {/* Header */}
      <PageHeader title="Case Studies & ROI Manager" description="Create customer success stories, manage industry categories, upload thumbnails, and publish ROI metrics." badge={<><Badge variant="secondary"className="gap-1 text-xs tabular-nums">
              <Briefcase className="size-3 text-primary" /> Dedicated Case Studies CMS
            </Badge></>} actions={<><div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsCategoryModalOpen(true)}
            className="gap-1.5 text-xs"
          >
            <FolderPlus className="size-4 text-primary" /> Manage Categories
          </Button>

          <Button size="sm" onClick={handleOpenCreate} className="gap-2 bg-primary font-bold">
            <Plus className="size-4" /> Create New Case Study
          </Button>
        </div></>} />

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card p-4 rounded-2xl border shadow-xs">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input
            placeholder="Search case studies by client, title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 text-xs"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto">
          <Select value={selectedIndustry} onValueChange={setSelectedIndustry}>
            <SelectTrigger className="h-9 text-xs w-[220px]">
              <SelectValue placeholder="Industry filter" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All Industries" className="text-xs">
                All Industries
              </SelectItem>
              {industriesList.map((ind) => (
                <SelectItem key={ind} value={ind} className="text-xs">
                  {ind}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Case Studies Grid */}
      {isLoading ? (
        <div className="py-20 grid place-items-center">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      ) : isError ? (
        <Card className="p-10 text-center border-destructive/30 bg-destructive/5 space-y-2">
          <p className="text-sm font-semibold text-destructive">Failed to load case studies</p>
          <p className="text-xs text-muted-foreground">{(error as any)?.message || "Request error"}</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
        </Card>
      ) : filteredCaseStudies.length === 0 ? (
        <Card className="p-12 text-center text-xs text-muted-foreground italic space-y-2">
          <Briefcase className="size-8 mx-auto opacity-30" />
          <p>
            No case studies found. Click "Create New Case Study" to add customer ROI success
            stories.
          </p>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCaseStudies.map((cs) => {
            const cover =
              cs.content?.coverImage || "";

            return (
              <Card
                key={cs.id}
                className="flex flex-col justify-between overflow-hidden hover:border-primary/60 transition-all group"
              >
                <div>
                  {/* Case Study Thumbnail Cover */}
                  <div className="h-44 relative bg-secondary/40 overflow-hidden">
                    <img
                      src={cover}
                      alt={cs.title}
                      className="size-full object-cover group-hover:scale-105 transition-transform duration-500"
                     loading="lazy"/>
                    <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-transparent to-transparent" />
                    <div className="absolute top-3 left-3">
                      <Badge className="bg-emerald-600 text-white text-[9px] shadow-sm">
                        {cs.content?.industry || "Manufacturing"}
                      </Badge>
                    </div>
                    <div className="absolute top-3 right-3">
                      <Badge
                        variant={cs.published ? "default" : "secondary"}
                        className="text-[9px]"
                      >
                        {cs.published ? "Published" : "Draft"}
                      </Badge>
                    </div>
                  </div>

                  <CardHeader className="p-4 pb-2 space-y-1.5">
                    <div className="flex items-center gap-1.5 font-bold text-xs text-primary">
                      <Building2 className="size-3.5" /> {cs.content?.clientCompany || cs.title}
                    </div>

                    <CardTitle className="text-base font-bold line-clamp-2 leading-snug group-hover:text-primary transition-colors">
                      {cs.title}
                    </CardTitle>

                    {/* ROI Metric Badge Strip */}
                    <div className="p-2.5 rounded-xl border bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold text-xs flex items-center gap-2">
                      <TrendingUp className="size-4 shrink-0 text-emerald-600" />
                      <span className="truncate">
                        {cs.content?.roiResult ||
                          cs.meta_description ||
                          "Transformed enterprise ops"}
                      </span>
                    </div>
                  </CardHeader>
                </div>

                <CardContent className="p-4 pt-0">
                  <div className="pt-3 border-t flex items-center justify-between">
                    <span
                      className="text-[10px] text-muted-foreground truncate max-w-[140px]"
                      title={cs.slug}
                    >
                      /{cs.slug}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button aria-label="Edit Case Study"
                        size="icon"
                        variant="ghost"
                        className="size-7"
                        onClick={() => handleOpenEdit(cs)}
                        title="Edit Case Study"
                      >
                        <Edit className="size-3.5 text-primary" />
                      </Button>
                      <Button aria-label="Delete"
                        size="icon"
                        variant="ghost"
                        className="size-7 text-destructive"
                        onClick={() => handleDeleteCaseStudy(cs.slug, cs.title)}
                        title="Delete"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* DEDICATED CASE STUDY EDITOR MODAL */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="sm:max-w-[620px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Briefcase className="size-5 text-primary" />{" "}
              {editingCaseStudy ? "Edit Customer Case Study" : "Create New Case Study"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Publish customer success story, record ROI metrics, and upload plant/office thumbnail
              images.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            {/* Client Company Name & Industry */}
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Client Company Name *</Label>
                <Input
                  placeholder="e.g. Apex Manufacturing Group"
                  value={form.clientCompany}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      clientCompany: val,
                      title: titleManuallyEdited ? prev.title : (val ? `${val} Cloud Transformation` : ""),
                      slug: slugManuallyEdited ? prev.slug : val.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
                    }));
                  }}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Industry Sector</Label>
                <Select
                  value={form.industry}
                  onValueChange={(val) => setForm((prev) => ({ ...prev, industry: val }))}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {industriesList.map((ind) => (
                      <SelectItem key={ind} value={ind} className="text-xs">
                        {ind}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Case Study Title & Slug */}
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Case Study Title *</Label>
                <Input
                  placeholder="e.g. Cut payroll processing time by 68% across 14 plants"
                  value={form.title}
                  onChange={(e) => {
                    setTitleManuallyEdited(true);
                    setForm((prev) => ({ ...prev, title: e.target.value }));
                  }}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">URL Slug (slug: case-study-*)</Label>
                <div className="flex items-center">
                  <span className="bg-secondary px-2.5 py-1.5 rounded-l-md border border-r-0 tabular-nums text-[10px] text-muted-foreground">
                    case-study-
                  </span>
                  <Input
                    placeholder="apex-manufacturing"
                    value={form.slug}
                    onChange={(e) => {
                      setSlugManuallyEdited(true);
                      setForm((prev) => ({ ...prev, slug: e.target.value }));
                    }}
                    className="rounded-l-none text-xs"
                  />
                </div>
              </div>
            </div>

            {/* ROI Result Badge */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Key ROI / Impact Result Badge</Label>
              <Input
                placeholder="e.g. Cut payroll processing time by 68% across 14 plants"
                value={form.roiResult}
                onChange={(e) => setForm((prev) => ({ ...prev, roiResult: e.target.value }))}
                className="text-xs font-semibold text-emerald-600"
              />
            </div>

            {/* Thumbnail Cover Image Upload */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold flex items-center justify-between">
                <span>Case Study Cover / Facility Thumbnail</span>
                <span className="text-[10px] text-muted-foreground">Upload file or paste URL</span>
              </Label>

              <AnimatedFileUpload
                variant="compact"
                title={form.coverImage ? "Replace Cover Thumbnail" : "Upload Cover Thumbnail"}
                subtitle="PNG, JPG or WebP · facility or office cover image"
                badgeLabel="Thumbnail"
                accept="image/*"
                multiple={false}
                currentFileUrl={form.coverImage || null}
                currentFileName={
                  form.coverImage
                    ? form.coverImage.startsWith("data:")
                      ? "Uploaded thumbnail"
                      : form.coverImage.split("/").pop()?.split("?")[0] || "Cover thumbnail"
                    : null
                }
                onClearCurrent={
                  form.coverImage
                    ? () => setForm((prev) => ({ ...prev, coverImage: "" }))
                    : undefined
                }
                onFileSelect={handleThumbnailFile}
                onRemoveFile={() => setForm((prev) => ({ ...prev, coverImage: "" }))}
              />

              <Input
                placeholder="/uploads/case-studies/cover.png or paste image URL"
                value={form.coverImage}
                onChange={(e) => setForm((prev) => ({ ...prev, coverImage: e.target.value }))}
                className="text-xs"
              />

              {/* Thumbnail Image Preview Box */}
              {form.coverImage && (
                <div className="h-28 relative rounded-xl border bg-secondary/30 overflow-hidden mt-2">
                  <img
                    src={form.coverImage}
                    alt="Thumbnail Preview"
                    className="size-full object-cover"
                   loading="lazy"/>
                  <Badge
                    variant="outline"
                    className="absolute bottom-2 left-2 text-[9px] bg-background/80"
                  >
                    Facility / Office Thumbnail Preview
                  </Badge>
                </div>
              )}
            </div>

            {/* Full Story & Solution Body */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold">
                Full Case Study Solution & Results (Markdown / HTML)
              </Label>
              <Textarea
                placeholder="Write the complete case study story: Challenge, Solution, and Results..."
                rows={6}
                value={form.body}
                onChange={(e) => setForm((prev) => ({ ...prev, body: e.target.value }))}
                className="text-xs leading-relaxed"
              />
            </div>

            {/* Published Toggle */}
            <div className="flex items-center justify-between p-3 rounded-xl border bg-secondary/30 pt-2">
              <div>
                <p className="font-bold text-xs">Publish to Customer Success Portal</p>
                <p className="text-[11px] text-muted-foreground">
                  Make this case study visible on public /resources and customer pages
                </p>
              </div>
              <Switch
                checked={form.published}
                onCheckedChange={(val) => setForm((prev) => ({ ...prev, published: val }))}
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending}
              className="bg-primary font-bold gap-2"
            >
              {saveMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              {editingCaseStudy ? "Save Changes" : "Publish Case Study"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MANAGE CASE STUDY CATEGORIES / INDUSTRIES MODAL */}
      <Dialog open={isCategoryModalOpen} onOpenChange={setIsCategoryModalOpen}>
        <DialogContent variant="modal" className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Tag className="size-5 text-primary" /> Manage Industry Sectors & Categories
            </DialogTitle>
            <DialogDescription className="text-xs">
              Create new categories or delete existing categories for customer case studies.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            {/* Create Category Input */}
            <div className="flex gap-2">
              <Input
                placeholder="New Industry Name (e.g. Automotive & EV)"
                value={newCatInput}
                onChange={(e) => setNewCatInput(e.target.value)}
                className="text-xs flex-1"
              />
              <Button
                onClick={handleAddCategory}
                className="bg-primary font-bold text-xs shrink-0 gap-1"
              >
                <Plus className="size-3.5" /> Add Sector
              </Button>
            </div>

            {/* Existing Categories List */}
            <div className="space-y-1.5 border rounded-xl p-3 bg-secondary/20 max-h-56 overflow-y-auto">
              <div className="text-[10px] uppercase font-bold text-muted-foreground mb-1">
                Active Industry Sectors ({industriesList.length})
              </div>
              {industriesList.map((cat) => (
                <div
                  key={cat}
                  className="flex items-center justify-between p-2 rounded-lg border bg-card text-xs"
                >
                  <span className="font-semibold">{cat}</span>
                  <Button aria-label="Delete Industry Sector"
                    size="icon"
                    variant="ghost"
                    className="size-6 text-destructive"
                    onClick={() => handleDeleteCategory(cat)}
                    title="Delete Industry Sector"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <DialogFooter>
            <Button onClick={() => setIsCategoryModalOpen(false)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default DedicatedCaseStudiesManager;
