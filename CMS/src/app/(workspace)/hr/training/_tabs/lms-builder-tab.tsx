"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { HrSubTabBar } from "@/src/app/(workspace)/hr/_shared/use-hr-hub-tab";
import {
  BookOpen,
  Plus,
  Edit,
  Trash2,
  Package,
  HelpCircle,
  Video,
  FileText,
  Users,
  Award,
  Sparkles,
  UserPlus,
  Upload,
  FileCode2,
  CheckCircle2,
} from "lucide-react";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";


type LmsSubTab = "courses" | "plans" | "certificates";

interface QuizQuestionDraft {
  id?: string;
  prompt: string;
  options: [string, string, string, string];
  correctOptionIndex: number;
  explanation: string;
  points: number;
}

interface LessonDraft {
  id?: string;
  title: string;
  type: "video" | "article" | "scorm_package" | "quiz";
  durationMinutes: number;
  isRequired: boolean;
  videoUrl: string;
  articleContent: string;
  scormVersion: "1.2" | "2004";
  scormPackageUrl: string;
  scormLaunchUrl?: string;
  scormIdentifier?: string;
  scormManifestTitle?: string;
  scormMasteryScore: number;
  scormParsedNote?: string;
  quizPassingScore: number;
  quizShuffleQuestions: boolean;
  quizShuffleOptions: boolean;
  quizMaxAttempts: number;
  quizQuestions: QuizQuestionDraft[];
}

function emptyLesson(type: LessonDraft["type"] = "article"): LessonDraft {
  return {
    title: "",
    type,
    durationMinutes: 15,
    isRequired: true,
    videoUrl: "",
    articleContent: "",
    scormVersion: "1.2",
    scormPackageUrl: "",
    scormMasteryScore: 80,
    quizPassingScore: 80,
    quizShuffleQuestions: true,
    quizShuffleOptions: true,
    quizMaxAttempts: 3,
    quizQuestions:
      type === "quiz"
        ? [
            {
              prompt: "",
              options: ["", "", "", ""],
              correctOptionIndex: 0,
              explanation: "",
              points: 1,
            },
          ]
        : [],
  };
}

function toLessonDraft(lesson: any): LessonDraft {
  return {
    id: lesson.id,
    title: lesson.title || "",
    type: lesson.type || "article",
    durationMinutes: Number(lesson.durationMinutes || 15),
    isRequired: lesson.isRequired !== false,
    videoUrl: lesson.videoUrl || "",
    articleContent: lesson.articleContent || "",
    scormVersion: lesson.scorm?.version === "2004" ? "2004" : "1.2",
    scormPackageUrl: lesson.scorm?.packageUrl || "",
    scormLaunchUrl: lesson.scorm?.launchUrl || "",
    scormIdentifier: lesson.scorm?.identifier || "",
    scormManifestTitle: lesson.scorm?.manifestTitle || "",
    scormMasteryScore: Number(lesson.scorm?.masteryScore ?? 80),
    quizPassingScore: Number(lesson.quiz?.passingScore ?? 80),
    quizShuffleQuestions: lesson.quiz?.shuffleQuestions !== false,
    quizShuffleOptions: lesson.quiz?.shuffleOptions !== false,
    quizMaxAttempts: Number(lesson.quiz?.maxAttempts ?? 3),
    quizQuestions: Array.isArray(lesson.quiz?.questions)
      ? lesson.quiz.questions.map((q: any) => ({
          id: q.id,
          prompt: q.prompt || "",
          options: [
            q.options?.[0] || "",
            q.options?.[1] || "",
            q.options?.[2] || "",
            q.options?.[3] || "",
          ],
          correctOptionIndex: Number(q.correctOptionIndex ?? 0),
          explanation: q.explanation || "",
          points: Number(q.points || 1),
        }))
      : [],
  };
}

function serializeLessonDraft(draft: LessonDraft, idx: number) {
  const base: any = {
    ...(draft.id ? { id: draft.id } : {}),
    orderIndex: idx + 1,
    title: draft.title.trim(),
    type: draft.type,
    durationMinutes: Math.max(1, Number(draft.durationMinutes || 15)),
    isRequired: draft.isRequired,
  };
  if (draft.type === "video") {
    base.videoUrl = draft.videoUrl.trim();
  } else if (draft.type === "article") {
    base.articleContent = draft.articleContent.trim();
  } else if (draft.type === "scorm_package") {
    base.scorm = {
      version: draft.scormVersion,
      packageUrl: draft.scormPackageUrl.trim(),
      launchUrl: (draft.scormLaunchUrl || draft.scormPackageUrl).trim(),
      ...(draft.scormIdentifier ? { identifier: draft.scormIdentifier.trim() } : {}),
      ...(draft.scormManifestTitle ? { manifestTitle: draft.scormManifestTitle.trim() } : {}),
      masteryScore: draft.scormMasteryScore,
    };
  } else if (draft.type === "quiz") {
    base.quiz = {
      passingScore: draft.quizPassingScore,
      shuffleQuestions: draft.quizShuffleQuestions,
      shuffleOptions: draft.quizShuffleOptions,
      maxAttempts: draft.quizMaxAttempts,
      questions: draft.quizQuestions.map((q) => {
        const cleanOpts = q.options.map((o) => o.trim()).filter(Boolean);
        return {
          ...(q.id ? { id: q.id } : {}),
          prompt: q.prompt.trim(),
          options: cleanOpts,
          correctOptionIndex: Math.min(q.correctOptionIndex, Math.max(0, cleanOpts.length - 1)),
          explanation: q.explanation.trim() || undefined,
          points: Math.max(1, Number(q.points || 1)),
        };
      }),
    };
  }
  return base;
}

const SUB_TABS: ReadonlyArray<{ id: LmsSubTab; label: string }> = [
  { id: "courses", label: "Courses & SCORM/Quiz Builder" },
  { id: "plans", label: "Onboarding & Skill-Gap Learning Plans" },
  { id: "certificates", label: "Issued LMS Certificates" },
];

export default function HrLmsBuilderTab() {
  const queryClient = useQueryClient();
  const [sub, setSub] = useState<LmsSubTab>("courses");

  // Course Editor State
  const [courseDialogOpen, setCourseDialogOpen] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [courseTitle, setCourseTitle] = useState("");
  const [courseCode, setCourseCode] = useState("");
  const [courseCategory, setCourseCategory] = useState("Compliance & Onboarding");
  const [courseDescription, setCourseDescription] = useState("");
  const [coursePassingScore, setCoursePassingScore] = useState("80");
  const [courseMandatory, setCourseMandatory] = useState(true);
  const [courseSkillTags, setCourseSkillTags] = useState("");
  const [lessons, setLessons] = useState<LessonDraft[]>([emptyLesson("scorm_package")]);
  const [manifestPasteIdx, setManifestPasteIdx] = useState<number | null>(null);
  const [manifestPasteXml, setManifestPasteXml] = useState("");
  const [parsingManifestIdx, setParsingManifestIdx] = useState<number | null>(null);

  // Learning Plan Editor State
  const [planDialogOpen, setPlanDialogOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [planTitle, setPlanTitle] = useState("");
  const [planDescription, setPlanDescription] = useState("");
  const [planTrigger, setPlanTrigger] = useState<
    "onboarding" | "department" | "role" | "skill_gap" | "manual"
  >("onboarding");
  const [planDeptIds, setPlanDeptIds] = useState<string[]>([]);
  const [planRolesText, setPlanRolesText] = useState("");
  const [planSkillsText, setPlanSkillsText] = useState("");
  const [planItems, setPlanItems] = useState<
    Array<{ courseId: string; dueDayOffset: number; isMandatory: boolean }>
  >([]);

  const { data: courses = [], isLoading: loadingCourses } = useQuery<any[]>({
    queryKey: ["hr-lms-courses"],
    queryFn: async () => unwrapArray(await api.get("/hr/training/lms/courses")),
  });

  const { data: plans = [], isLoading: loadingPlans } = useQuery<any[]>({
    queryKey: ["hr-lms-learning-plans"],
    queryFn: async () => unwrapArray(await api.get("/hr/training/lms/learning-plans")),
  });

  const { data: certificates = [], isLoading: loadingCerts } = useQuery<any[]>({
    queryKey: ["hr-lms-certificates"],
    enabled: sub === "certificates",
    queryFn: async () => unwrapArray(await api.get("/hr/training/lms/certificates")),
  });

  const { data: meta } = useQuery<any>({
    queryKey: ["hr-training-meta"],
    queryFn: async () => {
      const res: any = await api.get("/hr/training/meta");
      return res?.data ?? res;
    },
  });

  const departments: any[] = meta?.departments || [];

  const saveCourseMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        title: courseTitle.trim(),
        code: courseCode.trim() || undefined,
        category: courseCategory.trim() || "Compliance & Onboarding",
        description: courseDescription.trim() || undefined,
        passingScore: Number(coursePassingScore || 80),
        isMandatory: courseMandatory,
        skillTags: courseSkillTags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        status: "published",
        lessons: lessons.map(serializeLessonDraft),
      };
      return editingCourseId
        ? api.put(`/hr/training/lms/courses/${editingCourseId}`, payload)
        : api.post("/hr/training/lms/courses", payload);
    },
    onSuccess: () => {
      toast.success(editingCourseId ? "LMS course updated." : "LMS course published.");
      setCourseDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["hr-lms-courses"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save LMS course."),
  });

  const deleteCourseMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/hr/training/lms/courses/${id}`),
    onSuccess: () => {
      toast.success("LMS course deleted.");
      queryClient.invalidateQueries({ queryKey: ["hr-lms-courses"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete course."),
  });

  const savePlanMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        title: planTitle.trim(),
        description: planDescription.trim() || undefined,
        triggerType: planTrigger,
        targetDepartmentIds: planDeptIds,
        targetRoles: planRolesText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        targetSkillNames: planSkillsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        items: planItems.map((it, idx) => ({
          courseId: it.courseId,
          dueDayOffset: Number(it.dueDayOffset || 7),
          isMandatory: it.isMandatory,
          orderIndex: idx + 1,
        })),
      };
      return editingPlanId
        ? api.put(`/hr/training/lms/learning-plans/${editingPlanId}`, payload)
        : api.post("/hr/training/lms/learning-plans", payload);
    },
    onSuccess: () => {
      toast.success(editingPlanId ? "Learning Plan updated." : "Learning Plan created.");
      setPlanDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["hr-lms-learning-plans"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save learning plan."),
  });

  const deletePlanMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/hr/training/lms/learning-plans/${id}`),
    onSuccess: () => {
      toast.success("Learning Plan deleted.");
      queryClient.invalidateQueries({ queryKey: ["hr-lms-learning-plans"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete plan."),
  });

  const enrollPlanMutation = useMutation({
    mutationFn: async (planId: string) =>
      api.post(`/hr/training/lms/learning-plans/${planId}/enroll`, {}),
    onSuccess: (res: any) => {
      const data = res?.data ?? res;
      toast.success(
        `Matched ${data.matchedCount} employee(s): ${data.newlyEnrolledCount} newly enrolled, ${data.alreadyEnrolledCount} already enrolled.`
      );
      queryClient.invalidateQueries({ queryKey: ["hr-lms-learning-plans"] });
      queryClient.invalidateQueries({ queryKey: ["hr-lms-courses"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to enroll matching employees."),
  });

  const openNewCourse = () => {
    setEditingCourseId(null);
    setCourseTitle("");
    setCourseCode("");
    setCourseCategory("Compliance & Onboarding");
    setCourseDescription("");
    setCoursePassingScore("80");
    setCourseMandatory(true);
    setCourseSkillTags("");
    setLessons([emptyLesson("scorm_package"), emptyLesson("quiz")]);
    setCourseDialogOpen(true);
  };

  const loadSamplePoshCourse = () => {
    setEditingCourseId(null);
    setCourseTitle("POSH & Information Security Induction");
    setCourseCode("LMS-IND-101");
    setCourseCategory("Statutory Compliance");
    setCourseDescription(
      "Mandatory Day-7 induction covering Prevention of Sexual Harassment (POSH) and ISO-27001 workplace security controls."
    );
    setCoursePassingScore("80");
    setCourseMandatory(true);
    setCourseSkillTags("Compliance, InfoSec, Workplace Safety");
    setLessons([
      {
        ...emptyLesson("scorm_package"),
        title: "POSH Interactive e-Learning Module (SCORM 1.2)",
        durationMinutes: 20,
        scormVersion: "1.2",
        scormPackageUrl: "scorm://builtin/posh-induction-1.2",
        scormMasteryScore: 80,
      },
      {
        ...emptyLesson("quiz"),
        title: "POSH & InfoSec Certification Quiz",
        durationMinutes: 10,
        quizPassingScore: 80,
        quizShuffleQuestions: true,
        quizShuffleOptions: true,
        quizMaxAttempts: 3,
        quizQuestions: [
          {
            prompt: "Within how many days must an Internal Complaints Committee (ICC) complete an inquiry?",
            options: ["30 days", "90 days", "180 days", "365 days"],
            correctOptionIndex: 1,
            explanation: "Under the POSH Act, the ICC inquiry must conclude within 90 days.",
            points: 1,
          },
          {
            prompt: "What should you do immediately upon receiving a suspected phishing email?",
            options: [
              "Reply asking if it is legitimate",
              "Forward it to all colleagues",
              "Report it to InfoSec without clicking links",
              "Download the attachment to inspect it",
            ],
            correctOptionIndex: 2,
            explanation: "Never click links or attachments; report immediately to InfoSec.",
            points: 1,
          },
        ],
      },
    ]);
    setCourseDialogOpen(true);
  };

  const openEditCourse = (course: any) => {
    setEditingCourseId(course.id);
    setCourseTitle(course.title || "");
    setCourseCode(course.code || "");
    setCourseCategory(course.category || "Compliance & Onboarding");
    setCourseDescription(course.description || "");
    setCoursePassingScore(String(course.passingScore ?? 80));
    setCourseMandatory(Boolean(course.isMandatory));
    setCourseSkillTags((course.skillTags || []).join(", "));
    setLessons(
      Array.isArray(course.lessons) && course.lessons.length > 0
        ? course.lessons.map(toLessonDraft)
        : [emptyLesson("article")]
    );
    setCourseDialogOpen(true);
  };

  const openNewPlan = () => {
    setEditingPlanId(null);
    setPlanTitle("");
    setPlanDescription("");
    setPlanTrigger("onboarding");
    setPlanDeptIds([]);
    setPlanRolesText("");
    setPlanSkillsText("");
    setPlanItems(
      courses.length > 0
        ? [{ courseId: courses[0].id, dueDayOffset: 7, isMandatory: true }]
        : []
    );
    setPlanDialogOpen(true);
  };

  const openEditPlan = (plan: any) => {
    setEditingPlanId(plan.id);
    setPlanTitle(plan.title || "");
    setPlanDescription(plan.description || "");
    setPlanTrigger(plan.triggerType || "onboarding");
    setPlanDeptIds(plan.targetDepartmentIds || []);
    setPlanRolesText((plan.targetRoles || []).join(", "));
    setPlanSkillsText((plan.targetSkillNames || []).join(", "));
    setPlanItems(
      (plan.items || []).map((i: any) => ({
        courseId: i.courseId,
        dueDayOffset: Number(i.dueDayOffset ?? 7),
        isMandatory: i.isMandatory !== false,
      }))
    );
    setPlanDialogOpen(true);
  };

  const updateLesson = (idx: number, patch: Partial<LessonDraft>) => {
    setLessons((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const applyParsedScormManifest = (idx: number, parsed: any) => {
    const version: "1.2" | "2004" = parsed?.version === "2004" ? "2004" : "1.2";
    const entry = String(parsed?.launchHref || parsed?.entryPoint || "index.html");
    const pkgUrl = String(parsed?.packageUrl || parsed?.launchUrl || `scorm://manifest/${entry}`);
    const mastery = Number(parsed?.masteryScore ?? 80);
    const title = String(parsed?.title || "").trim();

    setLessons((prev) =>
      prev.map((l, i) =>
        i !== idx
          ? l
          : {
              ...l,
              title: l.title.trim() ? l.title : title || l.title,
              scormVersion: version,
              scormPackageUrl: pkgUrl,
              scormLaunchUrl: String(parsed?.launchUrl || pkgUrl),
              scormIdentifier: String(parsed?.identifier || ""),
              scormManifestTitle: title || l.title,
              scormMasteryScore: mastery,
              scormParsedNote: `SCORM ${version} · Entry: ${entry} · Mastery: ${mastery}%${
                parsed?.entryPointExistsInZip === true ? " · ZIP Verified" : ""
              }`,
            }
      )
    );
    if (!courseTitle.trim() && title) {
      setCourseTitle(title);
    }
    toast.success(`Parsed SCORM ${version} manifest (${title || entry}, mastery ${mastery}%).`);
  };

  const handleParseScormFile = async (idx: number, file: File) => {
    setParsingManifestIdx(idx);
    try {
      const isZip = /\.zip$/i.test(file.name);
      const payload: Record<string, any> = {
        fileName: file.name,
        packageUrl: lessons[idx]?.scormPackageUrl?.trim() || undefined,
      };
      if (isZip) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("Failed to read .zip file"));
          reader.readAsDataURL(file);
        });
        payload.zipBase64 = dataUrl;
      } else {
        payload.manifestXml = await file.text();
      }
      const res: any = await api.post("/hr/training/lms/scorm/parse-manifest", payload);
      const data = res?.data ?? res;
      applyParsedScormManifest(idx, data?.manifest ?? data);
    } catch (err: any) {
      toast.error(err?.message || "Failed to parse SCORM package or imsmanifest.xml.");
    } finally {
      setParsingManifestIdx(null);
    }
  };

  const handleParseManifestXmlText = async (idx: number) => {
    if (!manifestPasteXml.trim()) {
      toast.error("Paste imsmanifest.xml content first.");
      return;
    }
    setParsingManifestIdx(idx);
    try {
      const res: any = await api.post("/hr/training/lms/scorm/parse-manifest", {
        manifestXml: manifestPasteXml.trim(),
        packageUrl: lessons[idx]?.scormPackageUrl?.trim() || undefined,
      });
      const data = res?.data ?? res;
      applyParsedScormManifest(idx, data?.manifest ?? data);
      setManifestPasteIdx(null);
      setManifestPasteXml("");
    } catch (err: any) {
      toast.error(err?.message || "Invalid imsmanifest.xml content.");
    } finally {
      setParsingManifestIdx(null);
    }
  };

  const updateQuestion = (
    lessonIdx: number,
    qIdx: number,
    patch: Partial<QuizQuestionDraft>
  ) => {
    setLessons((prev) =>
      prev.map((l, i) =>
        i !== lessonIdx
          ? l
          : {
              ...l,
              quizQuestions: l.quizQuestions.map((q, qi) =>
                qi === qIdx ? { ...q, ...patch } : q
              ),
            }
      )
    );
  };

  return (
    <div className="space-y-4">
      <HrSubTabBar
        items={SUB_TABS}
        active={sub}
        onChange={setSub}
        extra={
          sub === "courses" ? (
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={loadSamplePoshCourse}>
                <Sparkles className="size-3.5" /> Starter SCORM + Quiz Template
              </Button>
              <Button size="sm" variant="primary" className="h-8 gap-1.5 text-xs" onClick={openNewCourse}>
                <Plus className="size-3.5" /> New LMS Course
              </Button>
            </div>
          ) : sub === "plans" ? (
            <Button size="sm" variant="primary" className="h-8 gap-1.5 text-xs" onClick={openNewPlan}>
              <Plus className="size-3.5" /> New Learning Plan
            </Button>
          ) : null
        }
      />

      {/* SUB-TAB 1: COURSES & CURRICULUM */}
      {sub === "courses" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <BookOpen className="size-4 text-primary" />
              Corporate LMS Multi-Lesson Curriculum ({courses.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Author courses combining Video, Article, SCORM 1.2/2004 Packages, and anti-cheat Randomized Quizzes with automatic certification.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {loadingCourses ? (
              <p className="py-8 text-center text-xs text-muted-foreground">Loading LMS courses...</p>
            ) : courses.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm font-medium">No LMS courses built yet</p>
                <p className="text-xs text-muted-foreground">
                  Use &quot;Starter SCORM + Quiz Template&quot; or create a custom multi-lesson course.
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Course</TableHead>
                    <TableHead>Curriculum Mix</TableHead>
                    <TableHead>Pass Score</TableHead>
                    <TableHead>Enrolled / Certified</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {courses.map((c: any) => (
                    <TableRow key={c.id}>
                      <TableCell>
                        <div className="font-mono text-[11px] text-primary font-semibold">{c.code}</div>
                        <div className="font-semibold text-sm">{c.title}</div>
                        <div className="text-xs text-muted-foreground">
                          {c.category} · {c.estimatedMinutes} min
                          {c.isMandatory ? " · Mandatory" : ""}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {(c.lessons || []).map((l: any) => (
                            <Badge key={l.id} variant="outline" className="text-[10px] gap-1">
                              {l.type === "scorm_package" && <Package className="size-2.5 text-indigo-600" />}
                              {l.type === "quiz" && <HelpCircle className="size-2.5 text-amber-600" />}
                              {l.type === "video" && <Video className="size-2.5 text-sky-600" />}
                              {l.type === "article" && <FileText className="size-2.5 text-emerald-600" />}
                              {l.type === "scorm_package"
                                ? `SCORM ${l.scorm?.version || "1.2"}`
                                : l.type === "quiz"
                                ? `Quiz (${l.quiz?.questions?.length || 0}Q)`
                                : l.type}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs font-semibold tabular-nums">
                        {c.passingScore}%
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">
                        <span className="font-medium">{c.enrolledCount || 0}</span> enrolled ·{" "}
                        <span className="text-emerald-700 font-semibold">{c.certifiedCount || 0}</span> certified
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button aria-label="Edit" size="icon" variant="ghost" className="size-8" onClick={() => openEditCourse(c)}>
                            <Edit className="size-3.5" />
                          </Button>
                          <Button aria-label="Delete"
                            size="icon"
                            variant="ghost"
                            className="size-8 text-rose-600"
                            onClick={async () => {
                              if (await confirmAction(`Delete course "${c.title}"?`)) {
                                deleteCourseMutation.mutate(c.id);
                              }
                            }}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* SUB-TAB 2: LEARNING PLANS */}
      {sub === "plans" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="size-4 text-primary" />
              Role, Department, Onboarding &amp; Skill-Gap Learning Plans ({plans.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Bundle mandatory courses with relative due-day offsets (e.g., Day +7 POSH, Day +14 Security) and enroll matching employees in 1 click.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {loadingPlans ? (
              <p className="py-8 text-center text-xs text-muted-foreground">Loading learning plans...</p>
            ) : plans.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No learning plans configured yet. Create a course first, then bundle it into an Onboarding or Skill-Gap Learning Plan.
              </p>
            ) : (
              plans.map((p: any) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-border/80 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-muted/10"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm">{p.title}</span>
                      <Badge variant="secondary" className="text-[10px] capitalize">
                        {String(p.triggerType || "").replace(/_/g, " ")}
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        {p.enrolledEmployeesCount || 0} enrolled
                      </Badge>
                    </div>
                    {p.description && (
                      <p className="text-xs text-muted-foreground">{p.description}</p>
                    )}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(p.items || []).map((item: any, i: number) => (
                        <Badge key={`${p.id}-${i}`} variant="outline" className="text-[11px] bg-background">
                          Day +{item.dueDayOffset}: {item.courseTitle}
                        </Badge>
                      ))}
                    </div>
                    {(p.targetRoles?.length > 0 || p.targetSkillNames?.length > 0) && (
                      <div className="text-[11px] text-muted-foreground">
                        {p.targetRoles?.length > 0 && `Roles: ${p.targetRoles.join(", ")} `}
                        {p.targetSkillNames?.length > 0 && `· Skill Gaps: ${p.targetSkillNames.join(", ")}`}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="primary"
                      className="h-8 gap-1.5 text-xs"
                      disabled={enrollPlanMutation.isPending}
                      onClick={() => enrollPlanMutation.mutate(p.id)}
                    >
                      <UserPlus className="size-3.5" />
                      1-Click Enroll Matching
                    </Button>
                    <Button aria-label="Edit" size="icon" variant="outline" className="size-8" onClick={() => openEditPlan(p)}>
                      <Edit className="size-3.5" />
                    </Button>
                    <Button aria-label="Delete"
                      size="icon"
                      variant="ghost"
                      className="size-8 text-rose-600"
                      onClick={async () => {
                        if (await confirmAction(`Delete learning plan "${p.title}"?`)) {
                          deletePlanMutation.mutate(p.id);
                        }
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {/* SUB-TAB 3: ISSUED CERTIFICATES */}
      {sub === "certificates" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Award className="size-4 text-primary" />
              Verifiable LMS Completion Certificates ({certificates.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Automatically minted with SHA-256 verification hashes when learners pass quizzes or complete SCORM courses.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {loadingCerts ? (
              <p className="py-8 text-center text-xs text-muted-foreground">Loading certificates...</p>
            ) : certificates.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No LMS completion certificates issued yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Certificate Code</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Course</TableHead>
                    <TableHead className="text-right">Score</TableHead>
                    <TableHead>Verification Hash</TableHead>
                    <TableHead>Issued On</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {certificates.map((cert: any) => (
                    <TableRow key={cert.id}>
                      <TableCell className="font-mono text-xs font-semibold text-primary">
                        {cert.certificateCode}
                      </TableCell>
                      <TableCell className="text-xs font-medium">
                        {cert.employeeName}
                        {cert.employeeCode ? ` (${cert.employeeCode})` : ""}
                      </TableCell>
                      <TableCell className="text-xs">{cert.courseTitle}</TableCell>
                      <TableCell className="text-right text-xs font-semibold tabular-nums">
                        {cert.scorePercent !== null ? `${cert.scorePercent}%` : "Passed"}
                      </TableCell>
                      <TableCell className="font-mono text-[10px] text-muted-foreground">
                        {cert.verificationHash}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {new Date(cert.issuedAt).toLocaleDateString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* COURSE BUILDER DIALOG */}
      <Dialog open={courseDialogOpen} onOpenChange={setCourseDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingCourseId ? "Edit LMS Course" : "Create Multi-Lesson LMS Course"}</DialogTitle>
            <DialogDescription className="text-xs">
              Configure curriculum lessons (Video, Article, SCORM 1.2/2004, Randomized Quiz Bank) and certification thresholds.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Course Title *</Label>
                <Input
                  value={courseTitle}
                  onChange={(e) => setCourseTitle(e.target.value)}
                  placeholder="e.g. POSH & Workplace Ethics Compliance"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Course Code</Label>
                <Input
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  placeholder="LMS-POSH-101"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Category</Label>
                <Input
                  value={courseCategory}
                  onChange={(e) => setCourseCategory(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Passing Score (%)</Label>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  value={coursePassingScore}
                  onChange={(e) => setCoursePassingScore(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Skill Tags (comma-separated)</Label>
                <Input
                  value={courseSkillTags}
                  onChange={(e) => setCourseSkillTags(e.target.value)}
                  placeholder="Compliance, Security, Leadership"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Description</Label>
              <Textarea
                rows={2}
                value={courseDescription}
                onChange={(e) => setCourseDescription(e.target.value)}
                className="text-xs"
              />
            </div>

            <div className="flex items-center gap-2">
              <Checkbox
                id="course-mandatory"
                checked={courseMandatory}
                onCheckedChange={(v) => setCourseMandatory(Boolean(v))}
              />
              <Label htmlFor="course-mandatory" className="text-xs cursor-pointer">
                Mandatory compliance course
              </Label>
            </div>

            {/* Lessons Builder */}
            <div className="space-y-3 border-t pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Curriculum Lessons ({lessons.length})
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => setLessons((prev) => [...prev, emptyLesson("video")])}
                  >
                    + Video
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => setLessons((prev) => [...prev, emptyLesson("article")])}
                  >
                    + Article
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => setLessons((prev) => [...prev, emptyLesson("scorm_package")])}
                  >
                    + SCORM 1.2/2004
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => setLessons((prev) => [...prev, emptyLesson("quiz")])}
                  >
                    + Quiz Bank
                  </Button>
                </div>
              </div>

              {lessons.map((lesson, idx) => (
                <div key={idx} className="rounded-xl border border-border/80 bg-muted/15 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" className="text-[10px]">
                        Lesson #{idx + 1} · {lesson.type.replace("_", " ").toUpperCase()}
                      </Badge>
                    </div>
                    <Button aria-label="Delete"
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-7 text-rose-600"
                      onClick={() => setLessons((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="sm:col-span-2 space-y-1">
                      <Label className="text-[11px]">Lesson Title *</Label>
                      <Input
                        value={lesson.title}
                        onChange={(e) => updateLesson(idx, { title: e.target.value })}
                        placeholder="Lesson title"
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Duration (mins)</Label>
                      <Input
                        type="number"
                        min="1"
                        value={lesson.durationMinutes}
                        onChange={(e) =>
                          updateLesson(idx, { durationMinutes: Number(e.target.value || 15) })
                        }
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>

                  {lesson.type === "video" && (
                    <div className="space-y-1">
                      <Label className="text-[11px]">Video Stream / Embed URL</Label>
                      <Input
                        value={lesson.videoUrl}
                        onChange={(e) => updateLesson(idx, { videoUrl: e.target.value })}
                        placeholder="https://..."
                        className="h-8 text-xs"
                      />
                    </div>
                  )}

                  {lesson.type === "article" && (
                    <div className="space-y-1">
                      <Label className="text-[11px]">Article / Policy Content</Label>
                      <Textarea
                        rows={3}
                        value={lesson.articleContent}
                        onChange={(e) => updateLesson(idx, { articleContent: e.target.value })}
                        placeholder="Enter lesson reading content..."
                        className="text-xs"
                      />
                    </div>
                  )}

                  {lesson.type === "scorm_package" && (
                    <div className="space-y-3">
                      <div className="rounded-lg border border-dashed border-primary/30 bg-background/80 p-2.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-foreground">
                            <Package className="size-3.5 text-primary" />
                            Auto-extract SCORM 1.2 / 2004 metadata from <code className="font-mono">.zip</code> or <code className="font-mono">imsmanifest.xml</code>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <label className="inline-flex items-center gap-1 rounded-md border bg-background px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:bg-muted">
                              <Upload className="size-3" />
                              {parsingManifestIdx === idx ? "Parsing..." : "Upload .zip / .xml"}
                              <input
                                type="file"
                                accept=".zip,.xml,application/zip,text/xml,application/xml"
                                className="hidden"
                                disabled={parsingManifestIdx === idx}
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) void handleParseScormFile(idx, f);
                                  e.target.value = "";
                                }}
                              />
                            </label>
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              className="h-6 gap-1 text-[11px]"
                              onClick={() => {
                                setManifestPasteIdx(manifestPasteIdx === idx ? null : idx);
                                setManifestPasteXml("");
                              }}
                            >
                              <FileCode2 className="size-3" /> Paste XML
                            </Button>
                          </div>
                        </div>

                        {lesson.scormParsedNote && (
                          <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                            <CheckCircle2 className="size-3.5 shrink-0" />
                            <span>{lesson.scormParsedNote}</span>
                          </div>
                        )}

                        {manifestPasteIdx === idx && (
                          <div className="space-y-1.5 pt-1">
                            <Textarea
                              rows={4}
                              value={manifestPasteXml}
                              onChange={(e) => setManifestPasteXml(e.target.value)}
                              placeholder="<manifest identifier='...'><metadata><schemaversion>1.2</schemaversion></metadata>...</manifest>"
                              className="text-[11px] font-mono"
                            />
                            <div className="flex justify-end gap-1.5">
                              <Button
                                type="button"
                                size="xs"
                                variant="ghost"
                                onClick={() => setManifestPasteIdx(null)}
                              >
                                Cancel
                              </Button>
                              <Button
                                type="button"
                                size="xs"
                                variant="primary"
                                disabled={parsingManifestIdx === idx}
                                onClick={() => void handleParseManifestXmlText(idx)}
                              >
                                {parsingManifestIdx === idx ? "Parsing..." : "Parse Manifest"}
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="space-y-1">
                          <Label className="text-[11px]">SCORM Spec Version</Label>
                          <Select
                            value={lesson.scormVersion}
                            onValueChange={(v) =>
                              updateLesson(idx, { scormVersion: v === "2004" ? "2004" : "1.2" })
                            }
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="1.2">SCORM 1.2 (window.API)</SelectItem>
                              <SelectItem value="2004">SCORM 2004 (window.API_1484_11)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Manifest / Launch URL *</Label>
                          <Input
                            value={lesson.scormPackageUrl}
                            onChange={(e) =>
                              updateLesson(idx, {
                                scormPackageUrl: e.target.value,
                                scormLaunchUrl: e.target.value,
                              })
                            }
                            placeholder="scorm://builtin/module or https://.../index.html"
                            className="h-8 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Mastery Score (%)</Label>
                          <Input
                            type="number"
                            min="0"
                            max="100"
                            value={lesson.scormMasteryScore}
                            onChange={(e) =>
                              updateLesson(idx, { scormMasteryScore: Number(e.target.value || 80) })
                            }
                            className="h-8 text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {lesson.type === "quiz" && (
                    <div className="space-y-3 border-t pt-2.5">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-center">
                        <div className="space-y-1">
                          <Label className="text-[11px]">Pass Score (%)</Label>
                          <Input
                            type="number"
                            value={lesson.quizPassingScore}
                            onChange={(e) =>
                              updateLesson(idx, { quizPassingScore: Number(e.target.value || 80) })
                            }
                            className="h-8 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Max Attempts (0=∞)</Label>
                          <Input
                            type="number"
                            min="0"
                            value={lesson.quizMaxAttempts}
                            onChange={(e) =>
                              updateLesson(idx, { quizMaxAttempts: Number(e.target.value || 0) })
                            }
                            className="h-8 text-xs"
                          />
                        </div>
                        <label className="flex items-center gap-1.5 text-xs pt-4 cursor-pointer">
                          <Checkbox
                            checked={lesson.quizShuffleQuestions}
                            onCheckedChange={(v) =>
                              updateLesson(idx, { quizShuffleQuestions: Boolean(v) })
                            }
                          />
                          Shuffle Questions
                        </label>
                        <label className="flex items-center gap-1.5 text-xs pt-4 cursor-pointer">
                          <Checkbox
                            checked={lesson.quizShuffleOptions}
                            onCheckedChange={(v) =>
                              updateLesson(idx, { quizShuffleOptions: Boolean(v) })
                            }
                          />
                          Shuffle Options
                        </label>
                      </div>

                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold">
                            Question Bank ({lesson.quizQuestions.length})
                          </span>
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() =>
                              updateLesson(idx, {
                                quizQuestions: [
                                  ...lesson.quizQuestions,
                                  {
                                    prompt: "",
                                    options: ["", "", "", ""],
                                    correctOptionIndex: 0,
                                    explanation: "",
                                    points: 1,
                                  },
                                ],
                              })
                            }
                          >
                            + Add Question
                          </Button>
                        </div>

                        {lesson.quizQuestions.map((q, qIdx) => (
                          <div key={qIdx} className="rounded-lg border bg-background p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-muted-foreground">
                                Q{qIdx + 1}
                              </span>
                              <Button
                                type="button"
                                size="xs"
                                variant="ghost"
                                className="text-rose-600 h-6"
                                onClick={() =>
                                  updateLesson(idx, {
                                    quizQuestions: lesson.quizQuestions.filter(
                                      (_, qi) => qi !== qIdx
                                    ),
                                  })
                                }
                              >
                                Remove
                              </Button>
                            </div>
                            <Input
                              value={q.prompt}
                              onChange={(e) =>
                                updateQuestion(idx, qIdx, { prompt: e.target.value })
                              }
                              placeholder="Enter question prompt..."
                              className="h-8 text-xs"
                            />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {q.options.map((opt, oIdx) => (
                                <div key={oIdx} className="flex items-center gap-1.5">
                                  <input
                                    type="radio"
                                    name={`correct-${idx}-${qIdx}`}
                                    checked={q.correctOptionIndex === oIdx}
                                    onChange={() =>
                                      updateQuestion(idx, qIdx, { correctOptionIndex: oIdx })
                                    }
                                    title="Mark as correct option"
                                  />
                                  <Input
                                    value={opt}
                                    onChange={(e) => {
                                      const nextOpts: [string, string, string, string] = [
                                        ...q.options,
                                      ] as [string, string, string, string];
                                      nextOpts[oIdx] = e.target.value;
                                      updateQuestion(idx, qIdx, { options: nextOpts });
                                    }}
                                    placeholder={`Option ${oIdx + 1}${q.correctOptionIndex === oIdx ? " (Correct)" : ""}`}
                                    className="h-7 text-xs flex-1"
                                  />
                                </div>
                              ))}
                            </div>
                            <Input
                              value={q.explanation}
                              onChange={(e) =>
                                updateQuestion(idx, qIdx, { explanation: e.target.value })
                              }
                              placeholder="Optional post-grading explanation..."
                              className="h-7 text-xs"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setCourseDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={saveCourseMutation.isPending || !courseTitle.trim()}
              onClick={() => saveCourseMutation.mutate()}
            >
              {saveCourseMutation.isPending ? "Saving..." : "Save & Publish Course"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* LEARNING PLAN DIALOG */}
      <Dialog open={planDialogOpen} onOpenChange={setPlanDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingPlanId ? "Edit Learning Plan" : "Create Learning Plan"}</DialogTitle>
            <DialogDescription className="text-xs">
              Configure automatic Onboarding, Department, Role, or Skill-Gap matching with mandatory due-day offsets.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Plan Title *</Label>
                <Input
                  value={planTitle}
                  onChange={(e) => setPlanTitle(e.target.value)}
                  placeholder="e.g. New Joiner Mandatory Compliance Track"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Auto-Assignment Trigger</Label>
                <Select
                  value={planTrigger}
                  onValueChange={(v: any) => setPlanTrigger(v)}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="onboarding">Onboarding (New Joiners)</SelectItem>
                    <SelectItem value="department">Department Rule</SelectItem>
                    <SelectItem value="role">Role / Designation Rule</SelectItem>
                    <SelectItem value="skill_gap">Skill-Gap Auto-Remediation</SelectItem>
                    <SelectItem value="manual">Manual Cohort</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Description</Label>
              <Textarea
                rows={2}
                value={planDescription}
                onChange={(e) => setPlanDescription(e.target.value)}
                className="text-xs"
              />
            </div>

            {departments.length > 0 && (
              <div className="space-y-1.5">
                <Label className="text-xs">Target Departments (optional)</Label>
                <div className="flex flex-wrap gap-2 rounded-lg border p-2.5 bg-muted/20">
                  {departments.map((d: any) => {
                    const checked = planDeptIds.includes(d.id);
                    return (
                      <label key={d.id} className="flex items-center gap-1.5 text-xs cursor-pointer">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(v) =>
                            setPlanDeptIds((prev) =>
                              v ? [...prev, d.id] : prev.filter((id) => id !== d.id)
                            )
                          }
                        />
                        {d.name}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Target Roles / Positions (comma-separated)</Label>
                <Input
                  value={planRolesText}
                  onChange={(e) => setPlanRolesText(e.target.value)}
                  placeholder="Engineer, Manager, Sales"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Target Skill Gaps (comma-separated)</Label>
                <Input
                  value={planSkillsText}
                  onChange={(e) => setPlanSkillsText(e.target.value)}
                  placeholder="Kubernetes, SQL, Compliance"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="space-y-2 border-t pt-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold">Assigned Courses &amp; Due-Day Offsets</Label>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  disabled={courses.length === 0}
                  onClick={() =>
                    setPlanItems((prev) => [
                      ...prev,
                      { courseId: courses[0]?.id || "", dueDayOffset: 14, isMandatory: true },
                    ])
                  }
                >
                  + Add Course
                </Button>
              </div>
              {planItems.length === 0 ? (
                <p className="text-xs text-muted-foreground">Add at least one LMS course to this plan.</p>
              ) : (
                planItems.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <Select
                      value={item.courseId}
                      onValueChange={(val) =>
                        setPlanItems((prev) =>
                          prev.map((p, i) => (i === idx ? { ...p, courseId: val } : p))
                        )
                      }
                    >
                      <SelectTrigger className="h-8 text-xs flex-1">
                        <SelectValue placeholder="Select LMS course" />
                      </SelectTrigger>
                      <SelectContent>
                        {courses.map((c: any) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.code} — {c.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-muted-foreground">Day +</span>
                      <Input
                        type="number"
                        min="0"
                        value={item.dueDayOffset}
                        onChange={(e) =>
                          setPlanItems((prev) =>
                            prev.map((p, i) =>
                              i === idx ? { ...p, dueDayOffset: Number(e.target.value || 0) } : p
                            )
                          )
                        }
                        className="h-8 text-xs w-16"
                      />
                    </div>
                    <Button aria-label="Delete"
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-8 text-rose-600"
                      onClick={() => setPlanItems((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setPlanDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={savePlanMutation.isPending || !planTitle.trim() || planItems.length === 0}
              onClick={() => savePlanMutation.mutate()}
            >
              {savePlanMutation.isPending ? "Saving..." : "Save Learning Plan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
