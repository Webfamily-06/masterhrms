"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Bot,
  BookOpen,
  CheckCircle2,
  FolderPlus,
  History,
  Link2,
  Loader2,
  Mail,
  Plus,
  Printer,
  Search,
  Send,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
  Wand2,
} from "lucide-react";
import { EmptyState } from "@/components/system-states/empty-state";

type SourcingTab =
  | "dashboard"
  | "sourcing"
  | "collections"
  | "contacts"
  | "outreach"
  | "agents"
  | "analytics"
  | "knowledge";

const KNOWLEDGE_LESSONS = [
  {
    id: "start",
    category: "Getting Started",
    title: "Welcome to AI Talent Sourcing",
    duration: "Est 4 min",
    description: "Search your ATS + enriched candidate collections using natural language prompts and match scoring.",
    steps: [
      "Enter role skills, seniority, and location constraints inside AI Sourcing.",
      "Toggle org deduplication to skip active employees already on payroll.",
      "Shortlist high-match candidates directly into Collections or Outreach Sequences.",
    ],
  },
  {
    id: "refine",
    category: "Sourcing",
    title: "Refining Search with Shared Context",
    duration: "Est 6 min",
    description: "Align hiring managers and recruiters with shared team context and visibility controls.",
    steps: [
      "Provide hiring calibration notes inside the Shared Context field.",
      "Choose Team-Wide visibility so peer recruiters reuse vetted slates.",
    ],
  },
  {
    id: "sequences",
    category: "Outreach",
    title: "Email & LinkedIn Multi-Step Sequences",
    duration: "Est 5 min",
    description: "Automate follow-ups using personalization tokens and AI-generated outreach drafts.",
    steps: [
      "Use Generate Sequence with AI to scaffold Day 1 email + Day 3 LinkedIn follow-ups.",
      "Monitor open, reply, and interview conversion rates inside Analytics.",
    ],
  },
  {
    id: "agents",
    category: "Autonomous Agents",
    title: "Guardrails for Recruiting Agents",
    duration: "Est 8 min",
    description: "Configure daily send limits and mandatory human review before scheduling final interviews.",
    steps: [
      "Set daily send caps inside Step 3 of the Agent Builder.",
      "Keep Require Approval Before Interview enabled for sensitive roles.",
    ],
  },
];

export default function SourcingCampaignsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<SourcingTab>("dashboard");

  // AI Sourcing state
  const [prompt, setPrompt] = useState("Senior React & Node.js Engineer remote or Bangalore");
  const [skipInOrg, setSkipInOrg] = useState(true);
  const [visibility, setVisibility] = useState<"team" | "private">("team");
  const [sharedContext, setSharedContext] = useState("Must have TypeScript + PostgreSQL experience");
  const [matches, setMatches] = useState<any[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Collections state
  const [newColOpen, setNewColOpen] = useState(false);
  const [colName, setColName] = useState("");
  const [colDesc, setColDesc] = useState("");
  const [activeCollectionId, setActiveCollectionId] = useState<string>("");

  // Contacts state
  const [contactOpen, setContactOpen] = useState(false);
  const [contactMode, setContactMode] = useState<"manual" | "url">("manual");
  const [contactForm, setContactForm] = useState({
    name: "",
    email: "",
    title: "",
    company: "",
    location: "",
    linkedinUrl: "",
    skills: "",
  });

  // Outreach Sequences state
  const [seqOpen, setSeqOpen] = useState(false);
  const [seqName, setSeqName] = useState("");
  const [seqRole, setSeqRole] = useState("Senior Product Engineer");
  const [seqChannel, setSeqChannel] = useState("email+linkedin");
  const [seqSteps, setSeqSteps] = useState<any[]>([]);

  // 4-step Agent Builder modal
  const [agentOpen, setAgentOpen] = useState(false);
  const [agentStep, setAgentStep] = useState(1);
  const [agentForm, setAgentForm] = useState({
    template: "Inbound & Passive Talent Sourcer",
    name: "Engineering Passive Sourcer",
    targetRole: "Senior Full-Stack Engineer",
    dailySendCap: 25,
    requireApprovalBeforeInterview: true,
    schedule: "Weekdays 09:00",
  });

  // Knowledge lesson drawer
  const [selectedLesson, setSelectedLesson] = useState(KNOWLEDGE_LESSONS[0]);

  const { data: campaigns = [] } = useQuery<any[]>({
    queryKey: ["sourcing-campaigns-list"],
    queryFn: async () => {
      try {
        const res = await api.get<any>("/api/campaigns?limit=50");
        return Array.isArray(res?.data) ? res.data : res?.data?.campaigns || res?.campaigns || [];
      } catch {
        return [];
      }
    },
  });

  const { data: history = [] } = useQuery<any[]>({
    queryKey: ["sourcing-history"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/figma-suite/sourcing/history");
      return res?.history || res?.data?.history || [];
    },
  });

  const { data: collections = [] } = useQuery<any[]>({
    queryKey: ["sourcing-collections"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/figma-suite/sourcing/collections");
      return res?.collections || res?.data?.collections || [];
    },
  });

  const { data: contacts = [] } = useQuery<any[]>({
    queryKey: ["sourcing-contacts"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/figma-suite/sourcing/contacts");
      return res?.contacts || res?.data?.contacts || [];
    },
  });

  const { data: sequences = [] } = useQuery<any[]>({
    queryKey: ["sourcing-sequences"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/figma-suite/sourcing/sequences");
      return res?.sequences || res?.data?.sequences || [];
    },
  });

  const { data: recruitingAgents = [] } = useQuery<any[]>({
    queryKey: ["sourcing-agents"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/figma-suite/sourcing/recruiting-agents");
      return res?.agents || res?.data?.agents || [];
    },
  });

  const searchMutation = useMutation({
    mutationFn: async () =>
      api.post("/api/v1/figma-suite/sourcing/search", {
        prompt,
        skipInOrg,
        visibility,
        sharedContext,
      }),
    onSuccess: (res: any) => {
      const list = res?.matches || res?.data?.matches || [];
      setMatches(list);
      setSelectedIds([]);
      queryClient.invalidateQueries({ queryKey: ["sourcing-history"] });
      toast.success(`Found ${list.length} ranked talent match(es).`);
    },
    onError: (e: any) => toast.error(e?.message || "AI Sourcing search failed"),
  });

  const createColMutation = useMutation({
    mutationFn: async () =>
      api.post("/api/v1/figma-suite/sourcing/collections", {
        name: colName,
        description: colDesc,
        visibility,
      }),
    onSuccess: (res: any) => {
      const col = res?.collection || res?.data?.collection;
      toast.success("Collection created");
      setNewColOpen(false);
      setColName("");
      setColDesc("");
      if (col?.id) setActiveCollectionId(col.id);
      queryClient.invalidateQueries({ queryKey: ["sourcing-collections"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to create collection"),
  });

  const addToCollectionMutation = useMutation({
    mutationFn: async ({ collectionId, candidate }: { collectionId: string; candidate: any }) =>
      api.post(`/api/v1/figma-suite/sourcing/collections/${collectionId}/members`, candidate),
    onSuccess: () => {
      toast.success("Saved candidate to collection");
      queryClient.invalidateQueries({ queryKey: ["sourcing-collections"] });
    },
    onError: (e: any) => toast.error(e?.message || "Could not add to collection"),
  });

  const addContactMutation = useMutation({
    mutationFn: async () =>
      api.post("/api/v1/figma-suite/sourcing/contacts", { mode: contactMode, ...contactForm }),
    onSuccess: () => {
      toast.success("Contact saved to talent directory");
      setContactOpen(false);
      setContactForm({ name: "", email: "", title: "", company: "", location: "", linkedinUrl: "", skills: "" });
      queryClient.invalidateQueries({ queryKey: ["sourcing-contacts"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to add contact"),
  });

  const enrichContactMutation = useMutation({
    mutationFn: async (id: string) => api.post(`/api/v1/figma-suite/sourcing/contacts/${id}/enrich`, {}),
    onSuccess: () => {
      toast.success("Contact enriched with verified work email & profile link");
      queryClient.invalidateQueries({ queryKey: ["sourcing-contacts"] });
    },
    onError: (e: any) => toast.error(e?.message || "Enrichment failed"),
  });

  const generateAiSeqMutation = useMutation({
    mutationFn: async () =>
      api.post("/api/v1/figma-suite/sourcing/sequences/generate-ai", {
        role: seqRole,
        tone: "warm",
        valueProp: "high-ownership engineering",
      }),
    onSuccess: (res: any) => {
      const steps = res?.steps || res?.data?.steps || [];
      setSeqSteps(steps);
      toast.success("AI drafted a 3-step multi-channel outreach sequence");
    },
  });

  const createSequenceMutation = useMutation({
    mutationFn: async () =>
      api.post("/api/v1/figma-suite/sourcing/sequences", {
        name: seqName || `${seqRole} Outreach`,
        targetRole: seqRole,
        channel: seqChannel,
        steps: seqSteps,
      }),
    onSuccess: () => {
      toast.success("Outreach sequence launched");
      setSeqOpen(false);
      setSeqName("");
      setSeqSteps([]);
      queryClient.invalidateQueries({ queryKey: ["sourcing-sequences"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to create sequence"),
  });

  const createAgentMutation = useMutation({
    mutationFn: async () => api.post("/api/v1/figma-suite/sourcing/recruiting-agents", agentForm),
    onSuccess: () => {
      toast.success("Autonomous recruiting agent deployed");
      setAgentOpen(false);
      setAgentStep(1);
      queryClient.invalidateQueries({ queryKey: ["sourcing-agents"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to create agent"),
  });

  const activeCollection = useMemo(
    () => collections.find((c: any) => c.id === activeCollectionId) || collections[0] || null,
    [collections, activeCollectionId]
  );

  const navTabs: { id: SourcingTab; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: "dashboard", label: "Overview", icon: <TrendingUp className="size-3.5" /> },
    { id: "sourcing", label: "AI Sourcing", icon: <Sparkles className="size-3.5" />, count: matches.length || undefined },
    { id: "collections", label: "Collections", icon: <FolderPlus className="size-3.5" />, count: collections.length },
    { id: "contacts", label: "Contacts & Enrich", icon: <Users className="size-3.5" />, count: contacts.length },
    { id: "outreach", label: "Outreach Sequences", icon: <Send className="size-3.5" />, count: sequences.length },
    { id: "agents", label: "AI Recruiting Agents", icon: <Bot className="size-3.5" />, count: recruitingAgents.length },
    { id: "analytics", label: "Campaign Analytics", icon: <TrendingUp className="size-3.5" /> },
    { id: "knowledge", label: "Knowledge Hub", icon: <BookOpen className="size-3.5" /> },
  ];

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="AI Talent Sourcing & Outreach Hub"
        description="Prompt-driven candidate discovery, talent collections, contact enrichment, outreach sequences, and autonomous recruiting agents."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => window.print()} className="gap-1.5">
              <Printer className="size-3.5" /> Print Drives
            </Button>
            <Button size="sm" onClick={() => { setActiveTab("sourcing"); searchMutation.mutate(); }} className="gap-1.5">
              <Sparkles className="size-3.5" /> Run AI Search
            </Button>
          </div>
        }
      />

      {/* Module Tab Bar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-border/80 pb-3">
        {navTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === t.id
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-card border border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted/50"
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
            {t.count !== undefined && t.count > 0 && (
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${activeTab === t.id ? "bg-white/20 text-white" : "bg-muted text-foreground"}`}>
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === "dashboard" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border-border/80">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground font-medium">Saved Collections</p>
                <p className="text-2xl font-bold mt-1">{collections.length}</p>
                <p className="text-[11px] text-emerald-600 font-medium mt-1">Reusable talent pipelines</p>
              </CardContent>
            </Card>
            <Card className="border-border/80">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground font-medium">Total AI Searches</p>
                <p className="text-2xl font-bold mt-1">{history.length}</p>
                <p className="text-[11px] text-primary font-medium mt-1">Logged search prompts</p>
              </CardContent>
            </Card>
            <Card className="border-border/80">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground font-medium">Enriched Contacts</p>
                <p className="text-2xl font-bold mt-1">{contacts.filter((c: any) => c.enriched).length} / {contacts.length}</p>
                <p className="text-[11px] text-sky-600 font-medium mt-1">Verified email & social URLs</p>
              </CardContent>
            </Card>
            <Card className="border-border/80">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground font-medium">Active Sequences & Agents</p>
                <p className="text-2xl font-bold mt-1">{sequences.length + recruitingAgents.length}</p>
                <p className="text-[11px] text-amber-600 font-medium mt-1">{recruitingAgents.length} autonomous agents</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2 border-border/80">
              <CardHeader className="pb-3 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base">Recent AI Searches & Drives</CardTitle>
                  <CardDescription className="text-xs">Live searches and inbound recruitment drives across channels.</CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={() => setActiveTab("sourcing")}>
                  Open AI Sourcing
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {history.slice(0, 4).map((h: any) => (
                  <div key={h.id} className="flex items-center justify-between p-3 rounded-lg border border-border/70 bg-muted/20">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{h.prompt}</p>
                      <p className="text-xs text-muted-foreground">
                        Visibility: {h.visibility} · {h.resultCount} matches (top {h.topMatch}%)
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setPrompt(h.prompt);
                        setActiveTab("sourcing");
                      }}
                    >
                      Reuse
                    </Button>
                  </div>
                ))}
                {campaigns.slice(0, 4).map((c: any) => (
                  <div key={c.id} className="flex items-center justify-between p-3 rounded-lg border border-border/70">
                    <div>
                      <p className="text-sm font-semibold">{c.name}</p>
                      <p className="text-xs text-muted-foreground">{c.channel || "LinkedIn Recruiter"} · {c.targetRole || "Engineering"}</p>
                    </div>
                    <Badge variant="soft">{c.applicants || 0} applicants</Badge>
                  </div>
                ))}
                {history.length === 0 && campaigns.length === 0 && (
                  <p className="text-sm text-muted-foreground py-6 text-center">No searches or sourcing campaigns yet. Run your first AI Search to start building talent pools.</p>
                )}
              </CardContent>
            </Card>

            <Card className="border-border/80">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Quick Actions</CardTitle>
                <CardDescription className="text-xs">Launch a recruiting workflow in one click.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                <Button variant="outline" className="w-full justify-start gap-2" onClick={() => { setContactOpen(true); setContactMode("url"); }}>
                  <Link2 className="size-4 text-primary" /> Add Contact From Profile URL
                </Button>
                <Button variant="outline" className="w-full justify-start gap-2" onClick={() => setNewColOpen(true)}>
                  <FolderPlus className="size-4 text-emerald-600" /> Create Candidate Collection
                </Button>
                <Button variant="outline" className="w-full justify-start gap-2" onClick={() => setSeqOpen(true)}>
                  <Mail className="size-4 text-sky-600" /> Build AI Outreach Sequence
                </Button>
                <Button variant="outline" className="w-full justify-start gap-2" onClick={() => setAgentOpen(true)}>
                  <Bot className="size-4 text-amber-600" /> Launch Autonomous Recruiting Agent
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: AI SOURCING ENGINE */}
      {activeTab === "sourcing" && (
        <div className="space-y-6">
          <Card className="border-border/80">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Sparkles className="size-4 text-primary" /> Natural-Language AI Talent Sourcing
              </CardTitle>
              <CardDescription className="text-xs">
                Query your ATS candidates and external talent contacts with automatic org-employee deduplication and match scoring.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col md:flex-row gap-3">
                <Input
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Describe ideal skills, titles, experience, or location..."
                  className="flex-1"
                />
                <Button onClick={() => searchMutation.mutate()} disabled={searchMutation.isPending} className="gap-1.5">
                  {searchMutation.isPending ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
                  Find Talent Matches
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-border/60">
                <label className="flex items-center gap-2.5 text-xs cursor-pointer">
                  <Checkbox checked={skipInOrg} onCheckedChange={(v) => setSkipInOrg(Boolean(v))} />
                  <span>Skip active internal employees (Deduplicate Org)</span>
                </label>
                <div className="flex items-center gap-2 text-xs">
                  <Label className="text-xs whitespace-nowrap">Visibility:</Label>
                  <Select value={visibility} onValueChange={(v: any) => setVisibility(v)}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="team">Team-Wide Shared Search</SelectItem>
                      <SelectItem value="private">Private Recruiter Search</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Input
                  value={sharedContext}
                  onChange={(e) => setSharedContext(e.target.value)}
                  placeholder="Shared hiring context note..."
                  className="h-8 text-xs"
                />
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/80">
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Talent Match Shortlist ({matches.length})</CardTitle>
                <CardDescription className="text-xs">Ranked by relevance to prompt tokens across ATS and Sourced pools.</CardDescription>
              </div>
              {selectedIds.length > 0 && collections.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">{selectedIds.length} selected</span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const targetCol = collections[0];
                      selectedIds.forEach((id) => {
                        const c = matches.find((m) => m.id === id);
                        if (c) addToCollectionMutation.mutate({ collectionId: targetCol.id, candidate: c });
                      });
                    }}
                  >
                    Save Selected to "{collections[0].name}"
                  </Button>
                </div>
              )}
            </CardHeader>
            <div className="overflow-x-auto border-t border-border/60">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead className="w-10"></TableHead>
                    <TableHead>Candidate</TableHead>
                    <TableHead>Role & Skills</TableHead>
                    <TableHead>Source Pool</TableHead>
                    <TableHead>Match %</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {matches.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-28 text-center text-muted-foreground text-sm">
                        Click "Find Talent Matches" above to score and rank candidates.
                      </TableCell>
                    </TableRow>
                  ) : (
                    matches.map((m) => (
                      <TableRow key={m.id}>
                        <TableCell>
                          <Checkbox
                            checked={selectedIds.includes(m.id)}
                            onCheckedChange={(chk) =>
                              setSelectedIds((prev) => (chk ? [...prev, m.id] : prev.filter((x) => x !== m.id)))
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <p className="font-semibold text-sm">{m.name}</p>
                          <p className="text-xs text-muted-foreground">{m.email || "Email not enriched"} · {m.location}</p>
                        </TableCell>
                        <TableCell>
                          <p className="text-xs font-medium">{m.title}</p>
                          <p className="text-[11px] text-muted-foreground truncate max-w-xs">{m.skills || m.department}</p>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="uppercase text-[10px]">{m.sourceType}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={m.matchScore >= 80 ? "success" : "info"}>{m.matchScore}% Match</Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {collections.length > 0 ? (
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => addToCollectionMutation.mutate({ collectionId: collections[0].id, candidate: m })}
                            >
                              + Save to Pool
                            </Button>
                          ) : (
                            <Button size="xs" variant="outline" onClick={() => setNewColOpen(true)}>
                              + New Pool
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: COLLECTIONS & LIBRARY */}
      {activeTab === "collections" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="border-border/80">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-base">Talent Collections</CardTitle>
                <CardDescription className="text-xs">Long-term curated talent pools.</CardDescription>
              </div>
              <Button size="xs" onClick={() => setNewColOpen(true)} className="gap-1">
                <Plus className="size-3.5" /> New
              </Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {collections.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4">No collections created yet.</p>
              ) : (
                collections.map((c: any) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveCollectionId(c.id)}
                    className={`w-full text-left p-3 rounded-lg border transition-colors ${
                      activeCollection?.id === c.id ? "border-primary bg-primary/5" : "border-border/80 hover:bg-muted/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">{c.name}</span>
                      <Badge variant="soft">{(c.members || []).length} candidates</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1 truncate">{c.description || "Curated talent pool"}</p>
                  </button>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-2 border-border/80">
            <CardHeader>
              <CardTitle className="text-base">{activeCollection ? activeCollection.name : "Select a Collection"}</CardTitle>
              <CardDescription className="text-xs">
                {activeCollection
                  ? `${(activeCollection.members || []).length} saved candidates · Track stages and outreach notes.`
                  : "Create or pick a collection to view candidate rows."}
              </CardDescription>
            </CardHeader>
            <div className="overflow-x-auto border-t border-border/60">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Name</TableHead>
                    <TableHead>Title & Company</TableHead>
                    <TableHead>Contact / LinkedIn</TableHead>
                    <TableHead>Stage</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {!activeCollection || (activeCollection.members || []).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="h-28 text-center text-muted-foreground text-sm"><EmptyState compact title="No candidates saved to this collection yet" description="Use AI Sourcing to shortlist matches here." className="my-0 border-0 rounded-none bg-transparent" /></TableCell>
                    </TableRow>
                  ) : (
                    activeCollection.members.map((m: any) => (
                      <TableRow key={m.id}>
                        <TableCell className="font-semibold text-sm">{m.name}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{m.title} {m.company ? `· ${m.company}` : ""}</TableCell>
                        <TableCell className="text-xs">
                          <p>{m.email || "—"}</p>
                          {m.linkedinUrl && <p className="text-primary truncate max-w-[180px]">{m.linkedinUrl}</p>}
                        </TableCell>
                        <TableCell>
                          <Badge variant="info">{m.stage || "Sourced"}</Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 4: CONTACTS & AI ENRICHMENT */}
      {activeTab === "contacts" && (
        <Card className="border-border/80">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">External Talent Contacts & AI Enrichment</CardTitle>
              <CardDescription className="text-xs">Import prospects manually or from profile URLs, then enrich missing email & social links.</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => { setContactMode("url"); setContactOpen(true); }} className="gap-1.5">
                <Link2 className="size-3.5" /> Add From URL
              </Button>
              <Button size="sm" onClick={() => { setContactMode("manual"); setContactOpen(true); }} className="gap-1.5">
                <UserPlus className="size-3.5" /> Add Contact
              </Button>
            </div>
          </CardHeader>
          <div className="overflow-x-auto border-t border-border/60">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Name</TableHead>
                  <TableHead>Title & Company</TableHead>
                  <TableHead>Work Email & LinkedIn</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Enrich</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contacts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-28 text-center text-muted-foreground text-sm"><EmptyState compact title="No external talent contacts added yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></TableCell>
                  </TableRow>
                ) : (
                  contacts.map((c: any) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-semibold text-sm">{c.name}</TableCell>
                      <TableCell className="text-xs">{c.title} {c.company ? `· ${c.company}` : ""}</TableCell>
                      <TableCell className="text-xs">
                        <p>{c.email || "Pending enrichment"}</p>
                        {c.linkedinUrl && <p className="text-primary truncate max-w-[200px]">{c.linkedinUrl}</p>}
                      </TableCell>
                      <TableCell>
                        <Badge variant={c.enriched ? "success" : "warning"}>{c.enriched ? "Enriched" : "Unverified"}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="xs"
                          variant="outline"
                          disabled={enrichContactMutation.isPending}
                          onClick={() => enrichContactMutation.mutate(c.id)}
                          className="gap-1"
                        >
                          <Wand2 className="size-3" /> Enrich
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {/* TAB 5: OUTREACH SEQUENCES */}
      {activeTab === "outreach" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold">Outreach Sequences & Templates</h2>
              <p className="text-xs text-muted-foreground">Multi-step personalized Email + LinkedIn candidate campaigns.</p>
            </div>
            <Button size="sm" onClick={() => setSeqOpen(true)} className="gap-1.5">
              <Plus className="size-3.5" /> New AI Sequence
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sequences.length === 0 ? (
              <Card className="md:col-span-2 border-border/80">
                <CardContent className="p-8 text-center text-sm text-muted-foreground">
                  No outreach sequences created yet. Click "New AI Sequence" to generate personalized email and LinkedIn steps.
                </CardContent>
              </Card>
            ) : (
              sequences.map((s: any) => (
                <Card key={s.id} className="border-border/80">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm font-bold">{s.name}</CardTitle>
                      <Badge variant="success">{s.status}</Badge>
                    </div>
                    <CardDescription className="text-xs">{s.targetRole} · {s.channel}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {(s.steps || []).map((st: any, idx: number) => (
                      <div key={idx} className="p-2.5 rounded-lg bg-muted/40 border border-border/60 text-xs">
                        <div className="flex items-center justify-between font-semibold">
                          <span>Step {idx + 1} · Day {st.day} ({st.channel})</span>
                        </div>
                        <p className="text-muted-foreground mt-0.5 truncate">{st.subject}</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 6: AUTONOMOUS RECRUITING AGENTS */}
      {activeTab === "agents" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold">Autonomous Recruiting Agents</h2>
              <p className="text-xs text-muted-foreground">Deploy guardrail-protected sourcing & outreach agents with 4-step setup.</p>
            </div>
            <Button size="sm" onClick={() => setAgentOpen(true)} className="gap-1.5">
              <Bot className="size-3.5" /> 4-Step Agent Builder
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {recruitingAgents.map((a: any) => (
              <Card key={a.id} className="border-border/80">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-bold">{a.name}</CardTitle>
                    <Badge variant="success">{a.status}</Badge>
                  </div>
                  <CardDescription className="text-xs">{a.template}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs text-muted-foreground">
                  <p><span className="font-semibold text-foreground">Role:</span> {a.targetRole}</p>
                  <p><span className="font-semibold text-foreground">Daily Cap:</span> {a.dailySendCap} outreaches/day</p>
                  <p><span className="font-semibold text-foreground">Guardrail:</span> {a.requireApprovalBeforeInterview ? "Human approval before interview" : "Auto-schedule allowed"}</p>
                  <p><span className="font-semibold text-foreground">Schedule:</span> {a.schedule}</p>
                </CardContent>
              </Card>
            ))}
            {recruitingAgents.length === 0 && (
              <Card className="md:col-span-3 border-border/80">
                <CardContent className="p-8 text-center text-sm text-muted-foreground">
                  No autonomous recruiting agents configured yet. Launch the 4-Step Agent Builder to configure triggers & guardrails.
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* TAB 7: CAMPAIGN ANALYTICS */}
      {activeTab === "analytics" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: "Total Prospects", value: contacts.length + matches.length, hint: "Sourced + Matched" },
              { label: "Active Sequences", value: sequences.length, hint: "Email + LinkedIn drips" },
              { label: "Collections Ready", value: collections.length, hint: "Organized role pipelines" },
              { label: "Past AI Searches", value: history.length, hint: "Reusable team prompts" },
            ].map((k) => (
              <Card key={k.label} className="border-border/80">
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground">{k.label}</p>
                  <p className="text-2xl font-bold mt-1">{k.value}</p>
                  <p className="text-[11px] text-primary mt-1">{k.hint}</p>
                </CardContent>
              </Card>
            ))}
          </div>
          <Card className="border-border/80">
            <CardHeader>
              <CardTitle className="text-base">Recruitment Sourcing Funnel & History</CardTitle>
              <CardDescription className="text-xs">Live conversion funnel metrics across sourcing searches and collections.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {[
                { stage: "1. Sourced / Matched", count: contacts.length + matches.length },
                { stage: "2. Saved in Collections", count: collections.reduce((s: number, c: any) => s + (c.members?.length || 0), 0) },
                { stage: "3. Enrolled in Sequences", count: sequences.length },
                { stage: "4. Autonomous Agent Pipelines", count: recruitingAgents.length },
              ].map((row) => (
                <div key={row.stage} className="flex items-center justify-between p-3 rounded-lg border border-border/70">
                  <span className="text-sm font-medium">{row.stage}</span>
                  <Badge variant="soft">{row.count}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 8: KNOWLEDGE HUB */}
      {activeTab === "knowledge" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-3">
            {KNOWLEDGE_LESSONS.map((lesson) => (
              <button
                key={lesson.id}
                type="button"
                onClick={() => setSelectedLesson(lesson)}
                className={`w-full text-left p-4 rounded-xl border transition-colors ${
                  selectedLesson.id === lesson.id ? "border-primary bg-primary/5" : "border-border/80 bg-card hover:bg-muted/40"
                }`}
              >
                <div className="flex items-center justify-between text-[11px] text-primary font-semibold mb-1">
                  <span>{lesson.category}</span>
                  <span>{lesson.duration}</span>
                </div>
                <p className="text-sm font-bold text-foreground">{lesson.title}</p>
                <p className="text-xs text-muted-foreground mt-1">{lesson.description}</p>
              </button>
            ))}
          </div>

          <Card className="lg:col-span-2 border-border/80">
            <CardHeader>
              <Badge variant="soft" className="w-fit mb-2">{selectedLesson.category} · {selectedLesson.duration}</Badge>
              <CardTitle className="text-lg">{selectedLesson.title}</CardTitle>
              <CardDescription>{selectedLesson.description}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2.5">
                {selectedLesson.steps.map((st, idx) => (
                  <div key={idx} className="flex items-start gap-3 p-3 rounded-lg bg-muted/30 border border-border/60">
                    <CheckCircle2 className="size-4 text-emerald-600 shrink-0 mt-0.5" />
                    <p className="text-sm text-foreground">{st}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* MODAL: NEW COLLECTION */}
      <Dialog open={newColOpen} onOpenChange={setNewColOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Candidate Collection</DialogTitle>
            <DialogDescription>Group sourced talent by role or hiring campaign.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label className="text-xs">Collection Name</Label>
              <Input value={colName} onChange={(e) => setColName(e.target.value)} placeholder="e.g., Product Designer Search Q4" />
            </div>
            <div>
              <Label className="text-xs">Description</Label>
              <Textarea value={colDesc} onChange={(e) => setColDesc(e.target.value)} placeholder="Requirements & target companies..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewColOpen(false)}>Cancel</Button>
            <Button onClick={() => createColMutation.mutate()} disabled={!colName.trim() || createColMutation.isPending}>Save Collection</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL: ADD CONTACT / FROM URL */}
      <Dialog open={contactOpen} onOpenChange={setContactOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{contactMode === "url" ? "Add Candidate From Profile URL" : "Add Talent Contact"}</DialogTitle>
            <DialogDescription>Add an external candidate contact and run AI enrichment afterwards.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label className="text-xs">LinkedIn / Profile URL</Label>
              <Input
                value={contactForm.linkedinUrl}
                onChange={(e) => setContactForm((p) => ({ ...p, linkedinUrl: e.target.value }))}
                placeholder="https://www.linkedin.com/in/candidate-name"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Full Name {contactMode === "url" ? "(optional)" : "*"}</Label>
                <Input value={contactForm.name} onChange={(e) => setContactForm((p) => ({ ...p, name: e.target.value }))} placeholder="Jordan Smith" />
              </div>
              <div>
                <Label className="text-xs">Email</Label>
                <Input value={contactForm.email} onChange={(e) => setContactForm((p) => ({ ...p, email: e.target.value }))} placeholder="Auto-filled on enrich" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Role / Title</Label>
                <Input value={contactForm.title} onChange={(e) => setContactForm((p) => ({ ...p, title: e.target.value }))} placeholder="Staff Engineer" />
              </div>
              <div>
                <Label className="text-xs">Company</Label>
                <Input value={contactForm.company} onChange={(e) => setContactForm((p) => ({ ...p, company: e.target.value }))} placeholder="Google" />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setContactOpen(false)}>Cancel</Button>
            <Button onClick={() => addContactMutation.mutate()} disabled={addContactMutation.isPending}>Save Contact</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL: OUTREACH SEQUENCE */}
      <Dialog open={seqOpen} onOpenChange={setSeqOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Build AI Outreach Sequence</DialogTitle>
            <DialogDescription>Create multi-step Email + LinkedIn drips with personalization tokens.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Sequence Name</Label>
                <Input value={seqName} onChange={(e) => setSeqName(e.target.value)} placeholder="Q4 Staff Engineer Drip" />
              </div>
              <div>
                <Label className="text-xs">Target Role</Label>
                <Input value={seqRole} onChange={(e) => setSeqRole(e.target.value)} />
              </div>
            </div>
            <div className="flex items-center justify-between pt-1">
              <Label className="text-xs font-semibold">Sequence Steps ({seqSteps.length || 2} steps)</Label>
              <Button size="xs" variant="outline" onClick={() => generateAiSeqMutation.mutate()} className="gap-1">
                <Sparkles className="size-3" /> Generate Sequence with AI
              </Button>
            </div>
            {seqSteps.length > 0 && (
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {seqSteps.map((s, i) => (
                  <div key={i} className="p-2.5 rounded-lg border border-border/80 bg-muted/20 text-xs">
                    <p className="font-semibold">Day {s.day} · {s.channel}: {s.subject}</p>
                    <p className="text-muted-foreground whitespace-pre-line mt-1">{s.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSeqOpen(false)}>Cancel</Button>
            <Button onClick={() => createSequenceMutation.mutate()} disabled={createSequenceMutation.isPending}>Launch Sequence</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL: 4-STEP AUTONOMOUS RECRUITING AGENT BUILDER */}
      <Dialog open={agentOpen} onOpenChange={setAgentOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Autonomous Recruiting Agent Builder (Step {agentStep} of 4)</DialogTitle>
            <DialogDescription>
              {agentStep === 1 && "1. Select Template"}
              {agentStep === 2 && "2. Configure Agent Role & Schedule"}
              {agentStep === 3 && "3. Set Triggers & Guardrails"}
              {agentStep === 4 && "4. Review & Launch Agent"}
            </DialogDescription>
          </DialogHeader>

          {agentStep === 1 && (
            <div className="space-y-2.5 py-2">
              {["Inbound & Passive Talent Sourcer", "LinkedIn Warm Intro Agent", "High-Volume Screening Follow-up"].map((tpl) => (
                <button
                  key={tpl}
                  type="button"
                  onClick={() => setAgentForm((p) => ({ ...p, template: tpl }))}
                  className={`w-full text-left p-3 rounded-lg border text-sm font-medium ${
                    agentForm.template === tpl ? "border-primary bg-primary/5" : "border-border/80"
                  }`}
                >
                  {tpl}
                </button>
              ))}
            </div>
          )}

          {agentStep === 2 && (
            <div className="space-y-3 py-2">
              <div>
                <Label className="text-xs">Agent Name</Label>
                <Input value={agentForm.name} onChange={(e) => setAgentForm((p) => ({ ...p, name: e.target.value }))} />
              </div>
              <div>
                <Label className="text-xs">Target Role Criteria</Label>
                <Input value={agentForm.targetRole} onChange={(e) => setAgentForm((p) => ({ ...p, targetRole: e.target.value }))} />
              </div>
              <div>
                <Label className="text-xs">Run Schedule</Label>
                <Input value={agentForm.schedule} onChange={(e) => setAgentForm((p) => ({ ...p, schedule: e.target.value }))} />
              </div>
            </div>
          )}

          {agentStep === 3 && (
            <div className="space-y-3 py-2">
              <div>
                <Label className="text-xs">Daily Outreach Cap</Label>
                <Input
                  type="number"
                  value={agentForm.dailySendCap}
                  onChange={(e) => setAgentForm((p) => ({ ...p, dailySendCap: Number(e.target.value) }))}
                />
              </div>
              <label className="flex items-center gap-2 text-xs pt-2 cursor-pointer">
                <Checkbox
                  checked={agentForm.requireApprovalBeforeInterview}
                  onCheckedChange={(v) => setAgentForm((p) => ({ ...p, requireApprovalBeforeInterview: Boolean(v) }))}
                />
                <span>Require human approval before inviting candidates to interview</span>
              </label>
            </div>
          )}

          {agentStep === 4 && (
            <div className="space-y-2 p-3 rounded-lg border border-border/80 bg-muted/30 text-xs">
              <p><span className="font-semibold">Template:</span> {agentForm.template}</p>
              <p><span className="font-semibold">Name:</span> {agentForm.name}</p>
              <p><span className="font-semibold">Target Role:</span> {agentForm.targetRole}</p>
              <p><span className="font-semibold">Daily Cap:</span> {agentForm.dailySendCap}</p>
              <p><span className="font-semibold">Guardrail:</span> {agentForm.requireApprovalBeforeInterview ? "Approval Gate ON" : "Auto-Invite"}</p>
            </div>
          )}

          <DialogFooter className="flex justify-between">
            <Button variant="outline" onClick={() => (agentStep > 1 ? setAgentStep(agentStep - 1) : setAgentOpen(false))}>
              {agentStep > 1 ? "Back" : "Cancel"}
            </Button>
            {agentStep < 4 ? (
              <Button onClick={() => setAgentStep(agentStep + 1)}>Continue</Button>
            ) : (
              <Button onClick={() => createAgentMutation.mutate()} disabled={createAgentMutation.isPending}>
                Deploy Agent
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
