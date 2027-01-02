'use client';
import { DatePickerInput } from "@/components/ui/date-picker-input";
import { createFileRoute } from "@/src/lib/router-compat";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { api } from "@/lib/api";
import { formatSystemAmount, getActiveCurrencySettings } from "@/lib/currency";
import { useCurrentProfile, useSession } from "@/lib/session";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TimeSelect12h } from "@/components/ui/time-select-12h";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  GraduationCap,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Users,
  Plus,
  Search,
  Calendar,
  Sparkles,
  PlayCircle,
  FileCheck,
  UserPlus,
  Trash2,
  Edit2,
  Check,
  Phone,
  Mail,
  TrendingUp,
  BarChart3,
  PieChart,
  ListTodo,
  Star,
  Building,
  DollarSign,
  MapPin,
  MessageSquare,
  Receipt,
  ShieldCheck,
  ShieldAlert,
  ClipboardCheck,
  FileQuestion,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { EmptyState } from "@/components/system-states/empty-state";
import { confirmAction } from "@/components/providers/GlobalConfirmDialogHost";




function TrainingPage() {
  const { user } = useSession();
  const { data: profile } = useCurrentProfile(user);
  const tenantId = profile?.tenant_id;
  const qc = useQueryClient();

  const [activeTab, setActiveTab] = useState<string>("sessions");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>("all");
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Modals & Active Selections
  const [isAddSessionOpen, setIsAddSessionOpen] = useState(false);
  const [selectedSessionToEdit, setSelectedSessionToEdit] = useState<any>(null);
  const [selectedSessionForTasks, setSelectedSessionForTasks] = useState<any>(null);

  const [isAddTaskOpen, setIsAddTaskOpen] = useState(false);
  const [selectedTaskToEdit, setSelectedTaskToEdit] = useState<any>(null);
  const [selectedTaskForFeedback, setSelectedTaskForFeedback] = useState<any>(null);
  const [isAddFeedbackOpen, setIsAddFeedbackOpen] = useState(false);

  const [isAddTrainerOpen, setIsAddTrainerOpen] = useState(false);
  const [selectedTrainerToEdit, setSelectedTrainerToEdit] = useState<any>(null);

  const [isAddTypeOpen, setIsAddTypeOpen] = useState(false);
  const [selectedTypeToEdit, setSelectedTypeToEdit] = useState<any>(null);

  const [isAddCourseOpen, setIsAddCourseOpen] = useState(false);
  const [isEnrollOpen, setIsEnrollOpen] = useState(false);
  const [selectedCoursePassport, setSelectedCoursePassport] = useState<any>(null);
  const [selectedCertificate, setSelectedCertificate] = useState<any>(null);
  const [isUpdateProgressOpen, setIsUpdateProgressOpen] = useState(false);
  const [enrollmentToUpdate, setEnrollmentToUpdate] = useState<any>(null);

  // LMS Bridge (Assessments, Server-Graded Exams & Verifiable Certificates)
  const [isVerifyCertOpen, setIsVerifyCertOpen] = useState(false);
  const [verifyCodeInput, setVerifyCodeInput] = useState("");
  const [certVerificationResult, setCertVerificationResult] = useState<any>(null);

  const [assessmentBuilderCourse, setAssessmentBuilderCourse] = useState<any>(null);
  const [assessmentForm, setAssessmentForm] = useState<{
    title: string;
    maxAttempts: string;
    passingScoreOverride: string;
    questions: Array<{
      id: string;
      prompt: string;
      options: string[];
      correctIndex: number;
      points: number;
    }>;
  }>({
    title: "",
    maxAttempts: "3",
    passingScoreOverride: "",
    questions: [
      {
        id: "q-1",
        prompt: "",
        options: ["", "", "", ""],
        correctIndex: 0,
        points: 1,
      },
    ],
  });
  const [isLoadingAssessmentEditor, setIsLoadingAssessmentEditor] = useState(false);

  const [examCourse, setExamCourse] = useState<any>(null);
  const [examEnrollmentId, setExamEnrollmentId] = useState<string>("");
  const [examData, setExamData] = useState<any>(null);
  const [examAnswers, setExamAnswers] = useState<Record<string, number>>({});
  const [examResult, setExamResult] = useState<any>(null);
  const [examError, setExamError] = useState<string | null>(null);
  const [isLoadingExam, setIsLoadingExam] = useState(false);

  const isLmsAdmin = useMemo(() => {
    const roles = (profile?.roles || []).map((r) => String(r).toLowerCase().trim());
    const wsRole = String(profile?.workspaceRole?.name || "").toLowerCase().trim();
    const allowed = [
      "super_admin",
      "tenant_admin",
      "workspace_admin",
      "admin",
      "owner",
      "hr_admin",
      "hr_manager",
      "hr",
      "manager",
      "instructor",
      "trainer",
    ];
    const allowedWs = [
      "workspace admin",
      "tenant admin",
      "hr admin",
      "hr manager",
      "administrator",
      "super admin",
      "owner",
      "instructor",
      "trainer",
    ];
    return roles.some((r) => allowed.includes(r)) || allowedWs.includes(wsRole);
  }, [profile]);

  // ─── FORMS ──────────────────────────────────────────────────
  const [sessionForm, setSessionForm] = useState({
    title: "",
    trainingTypeId: "",
    trainerId: "",
    trainer: "",
    branchId: "",
    departmentId: "",
    startDate: new Date().toISOString().split("T")[0],
    endDate: new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0],
    startTime: "09:00",
    endTime: "17:00",
    capacity: "25",
    location: "Main HQ Training Room & Virtual Classroom",
    cost: "0",
    description: "",
    status: "scheduled",
  });

  const [taskForm, setTaskForm] = useState({
    title: "",
    assignedToId: "",
    dueDate: new Date(Date.now() + 3 * 86400000).toISOString().split("T")[0],
    description: "",
  });

  const [feedbackForm, setFeedbackForm] = useState({
    rating: 5,
    comments: "",
  });

  const [trainerForm, setTrainerForm] = useState({
    name: "",
    contactNumber: "",
    email: "",
    experience: "5",
    expertise: "",
    qualifications: "",
    branchId: "",
    departmentId: "",
    trainerType: "internal",
    bio: "",
  });

  const [typeForm, setTypeForm] = useState({
    name: "",
    description: "",
    branchId: "",
    departmentId: "",
  });

  const [courseForm, setCourseForm] = useState({
    title: "",
    category: "Compliance & Security",
    instructor: "",
    durationHours: "4.0",
    isMandatory: false,
    passingScore: "80",
    description: "",
  });

  const [enrollForm, setEnrollForm] = useState({
    courseId: "",
    departmentId: "all",
    employeeIds: [] as string[],
  });

  const [progressForm, setProgressForm] = useState({
    progressPercent: "50",
    score: "85",
  });

  // ─── QUERIES ────────────────────────────────────────────────
  // 1. Meta (Branches, Departments, Types, Trainers, Courses, Employees)
  const { data: metaData } = useQuery({
    queryKey: ["hr-training-meta", tenantId],
    queryFn: async () => {
      try {
        const res: any = await api.get("/hr/training/meta");
        return res || { branches: [], departments: [], types: [], trainers: [], courses: [], employees: [] };
      } catch {
        return { branches: [], departments: [], types: [], trainers: [], courses: [], employees: [] };
      }
    },
  });

  const branches: any[] = metaData?.branches || [];
  const departments: any[] = metaData?.departments || [];
  const employees: any[] = metaData?.employees || [];

  // Filter departments by branch in forms
  const filteredDeptsForSession = useMemo(() => {
    if (!sessionForm.branchId) return departments;
    return departments.filter((d) => !d.branchId || d.branchId === sessionForm.branchId);
  }, [departments, sessionForm.branchId]);

  const filteredDeptsForTrainer = useMemo(() => {
    if (!trainerForm.branchId) return departments;
    return departments.filter((d) => !d.branchId || d.branchId === trainerForm.branchId);
  }, [departments, trainerForm.branchId]);

  const filteredDeptsForType = useMemo(() => {
    if (!typeForm.branchId) return departments;
    return departments.filter((d) => !d.branchId || d.branchId === typeForm.branchId);
  }, [departments, typeForm.branchId]);

  // 2. Training Sessions / List
  const {
    data: sessions = [],
    isLoading: isSessionsLoading,
    isError: isSessionsError,
    refetch: refetchSessions,
  } = useQuery({
    queryKey: ["hr-training-sessions", tenantId],
    queryFn: async () => {
      const res: any = await api.get("/hr/training/sessions");
      return Array.isArray(res) ? res : [];
    },
  });

  // 3. Training Types
  const { data: trainingTypes = [], isLoading: isTypesLoading } = useQuery({
    queryKey: ["hr-training-types", tenantId],
    queryFn: async () => {
      try {
        const res: any = await api.get("/hr/training/types");
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
  });

  // 4. Trainers
  const { data: trainers = [], isLoading: isTrainersLoading } = useQuery({
    queryKey: ["hr-training-trainers", tenantId],
    queryFn: async () => {
      try {
        const res: any = await api.get("/hr/training/trainers");
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
  });

  // 5. Tasks for selected session
  const { data: sessionTasks = [], isLoading: isTasksLoading } = useQuery({
    queryKey: ["hr-training-tasks", selectedSessionForTasks?.id],
    enabled: !!selectedSessionForTasks?.id,
    queryFn: async () => {
      try {
        const res: any = await api.get(`/hr/training/sessions/${selectedSessionForTasks.id}/tasks`);
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
  });

  // 6. Feedbacks for selected task
  const { data: taskFeedbacks = [], isLoading: isFeedbacksLoading } = useQuery({
    queryKey: ["hr-task-feedbacks", selectedTaskForFeedback?.id],
    enabled: !!selectedTaskForFeedback?.id,
    queryFn: async () => {
      try {
        const res: any = await api.get(`/hr/training/tasks/${selectedTaskForFeedback.id}/feedbacks`);
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
  });

  // 7. LMS Courses
  const { data: courses = [], isLoading: isCoursesLoading } = useQuery({
    queryKey: ["training-courses", tenantId, selectedCategory, searchQuery],
    queryFn: async () => {
      try {
        let url = `/training/courses?category=${selectedCategory}`;
        if (searchQuery) url += `&search=${encodeURIComponent(searchQuery)}`;
        const res: any = await api.get(url);
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
  });

  // 8. Enrollments
  const { data: enrollments = [] } = useQuery({
    queryKey: ["training-enrollments", tenantId],
    queryFn: async () => {
      try {
        const res: any = await api.get("/training/enrollments");
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
  });

  // 9. My Trainings
  const { data: myTrainings = [] } = useQuery({
    queryKey: ["my-training-enrollments"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/api/v1/me/trainings");
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
  });

  // 10. Training Overview Stats
  const { data: summary } = useQuery({
    queryKey: ["hr-training-overview", tenantId],
    queryFn: async () => {
      try {
        const res: any = await api.get("/hr/training/overview");
        return res || {};
      } catch {
        return {};
      }
    },
  });

  // 11. Unified LMS Dashboard Telemetry (/api/lms/dashboard)
  const { data: lmsDashboard, isLoading: isLmsDashboardLoading } = useQuery({
    queryKey: ["lms-dashboard", tenantId],
    queryFn: async () => {
      try {
        const res: any = await api.get("/lms/dashboard");
        return res?.data || res || {};
      } catch {
        return {};
      }
    },
  });

  // 12. LMS Courses Catalog with Enrollment & Assessment Metadata (/api/lms/courses)
  const { data: lmsCourses = [], isLoading: isLmsCoursesLoading } = useQuery({
    queryKey: ["lms-courses", tenantId, searchQuery],
    queryFn: async () => {
      try {
        const url = searchQuery
          ? `/lms/courses?search=${encodeURIComponent(searchQuery)}`
          : "/lms/courses";
        const res: any = await api.get(url);
        const unwrapped = res?.data || res || {};
        if (Array.isArray(unwrapped)) return unwrapped;
        if (Array.isArray(unwrapped.courses)) return unwrapped.courses;
        return Array.isArray(res?.courses) ? res.courses : [];
      } catch {
        return [];
      }
    },
  });

  // ─── MUTATIONS ──────────────────────────────────────────────
  // Sessions
  const sessionMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (selectedSessionToEdit) {
        return api.put(`/hr/training/sessions/${selectedSessionToEdit.id}`, payload);
      }
      return api.post("/hr/training/sessions", payload);
    },
    onSuccess: () => {
      toast.success(selectedSessionToEdit ? "Training session updated" : "Training session scheduled successfully");
      qc.invalidateQueries({ queryKey: ["hr-training-sessions"] });
      qc.invalidateQueries({ queryKey: ["hr-training-overview"] });
      setIsAddSessionOpen(false);
      setSelectedSessionToEdit(null);
    },
    onError: (e: any) => toast.error(e.message || "Failed to save training session"),
  });

  const deleteSessionMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/hr/training/sessions/${id}`),
    onSuccess: () => {
      toast.success("Training session removed");
      qc.invalidateQueries({ queryKey: ["hr-training-sessions"] });
      qc.invalidateQueries({ queryKey: ["hr-training-overview"] });
    },
    onError: (e: any) => toast.error(e.message || "Failed to remove training session"),
  });

  // Types
  const typeMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (selectedTypeToEdit) {
        return api.put(`/hr/training/types/${selectedTypeToEdit.id}`, payload);
      }
      return api.post("/hr/training/types", payload);
    },
    onSuccess: () => {
      toast.success(selectedTypeToEdit ? "Training type updated" : "Training type created");
      qc.invalidateQueries({ queryKey: ["hr-training-types"] });
      qc.invalidateQueries({ queryKey: ["hr-training-meta"] });
      setIsAddTypeOpen(false);
      setSelectedTypeToEdit(null);
    },
    onError: (e: any) => toast.error(e.message || "Failed to save training type"),
  });

  const deleteTypeMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/hr/training/types/${id}`),
    onSuccess: () => {
      toast.success("Training type removed");
      qc.invalidateQueries({ queryKey: ["hr-training-types"] });
      qc.invalidateQueries({ queryKey: ["hr-training-meta"] });
    },
    onError: (e: any) => toast.error(e.message || "Failed to remove training type"),
  });

  // Trainers
  const trainerMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (selectedTrainerToEdit) {
        return api.put(`/hr/training/trainers/${selectedTrainerToEdit.id}`, payload);
      }
      return api.post("/hr/training/trainers", payload);
    },
    onSuccess: () => {
      toast.success(selectedTrainerToEdit ? "Trainer profile updated" : "Trainer registered successfully");
      qc.invalidateQueries({ queryKey: ["hr-training-trainers"] });
      qc.invalidateQueries({ queryKey: ["hr-training-meta"] });
      setIsAddTrainerOpen(false);
      setSelectedTrainerToEdit(null);
    },
    onError: (e: any) => toast.error(e.message || "Failed to save trainer"),
  });

  const deleteTrainerMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/hr/training/trainers/${id}`),
    onSuccess: () => {
      toast.success("Trainer removed");
      qc.invalidateQueries({ queryKey: ["hr-training-trainers"] });
      qc.invalidateQueries({ queryKey: ["hr-training-meta"] });
    },
    onError: (e: any) => toast.error(e.message || "Failed to remove trainer"),
  });

  // Tasks
  const taskMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (selectedTaskToEdit) {
        return api.put(`/hr/training/tasks/${selectedTaskToEdit.id}`, payload);
      }
      return api.post(`/hr/training/sessions/${selectedSessionForTasks.id}/tasks`, payload);
    },
    onSuccess: () => {
      toast.success(selectedTaskToEdit ? "Task updated" : "Task assigned to employee");
      qc.invalidateQueries({ queryKey: ["hr-training-tasks", selectedSessionForTasks?.id] });
      qc.invalidateQueries({ queryKey: ["hr-training-sessions"] });
      setIsAddTaskOpen(false);
      setSelectedTaskToEdit(null);
    },
    onError: (e: any) => toast.error(e.message || "Failed to save task"),
  });

  const markTaskCompleteMut = useMutation({
    mutationFn: async (taskId: string) => api.patch(`/hr/training/tasks/${taskId}/complete`, {}),
    onSuccess: () => {
      toast.success("Task marked as completed");
      qc.invalidateQueries({ queryKey: ["hr-training-tasks", selectedSessionForTasks?.id] });
      qc.invalidateQueries({ queryKey: ["hr-training-sessions"] });
    },
    onError: (e: any) => toast.error(e.message || "Failed to complete task"),
  });

  const deleteTaskMut = useMutation({
    mutationFn: async (taskId: string) => api.delete(`/hr/training/tasks/${taskId}`),
    onSuccess: () => {
      toast.success("Task deleted");
      qc.invalidateQueries({ queryKey: ["hr-training-tasks", selectedSessionForTasks?.id] });
      qc.invalidateQueries({ queryKey: ["hr-training-sessions"] });
    },
    onError: (e: any) => toast.error(e.message || "Failed to delete task"),
  });

  // Feedbacks
  const feedbackMutation = useMutation({
    mutationFn: async (payload: any) => api.post(`/hr/training/tasks/${selectedTaskForFeedback.id}/feedbacks`, payload),
    onSuccess: () => {
      toast.success("Feedback submitted successfully");
      qc.invalidateQueries({ queryKey: ["hr-task-feedbacks", selectedTaskForFeedback?.id] });
      qc.invalidateQueries({ queryKey: ["hr-training-tasks", selectedSessionForTasks?.id] });
      setIsAddFeedbackOpen(false);
      setFeedbackForm({ rating: 5, comments: "" });
    },
    onError: (e: any) => toast.error(e.message || "Failed to submit feedback"),
  });

  const deleteFeedbackMut = useMutation({
    mutationFn: async (feedbackId: string) => api.delete(`/hr/training/feedbacks/${feedbackId}`),
    onSuccess: () => {
      toast.success("Feedback removed");
      qc.invalidateQueries({ queryKey: ["hr-task-feedbacks", selectedTaskForFeedback?.id] });
      qc.invalidateQueries({ queryKey: ["hr-training-tasks", selectedSessionForTasks?.id] });
    },
    onError: (e: any) => toast.error(e.message || "Failed to remove feedback"),
  });

  // LMS Course & Enrollments
  const createCourseMut = useMutation({
    mutationFn: async (data: any) => api.post("/training/courses", data),
    onSuccess: () => {
      toast.success("Course published");
      qc.invalidateQueries({ queryKey: ["training-courses"] });
      qc.invalidateQueries({ queryKey: ["lms-courses"] });
      qc.invalidateQueries({ queryKey: ["lms-dashboard"] });
      setIsAddCourseOpen(false);
    },
    onError: (e: any) => toast.error(e.message || "Failed to create course"),
  });

  const enrollMut = useMutation({
    mutationFn: async (payload: any) => api.post("/training/enrollments", payload),
    onSuccess: (res: any) => {
      toast.success(res.message || "Staff enrolled successfully!");
      qc.invalidateQueries({ queryKey: ["training-enrollments"] });
      qc.invalidateQueries({ queryKey: ["lms-courses"] });
      qc.invalidateQueries({ queryKey: ["lms-dashboard"] });
      setIsEnrollOpen(false);
    },
    onError: (e: any) => toast.error(e.message || "Failed to enroll staff"),
  });

  const updateProgressMut = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => api.put(`/training/enrollments/${id}/progress`, data),
    onSuccess: (res: any) => {
      toast.success(res.message || "Learning progress updated!");
      qc.invalidateQueries({ queryKey: ["training-enrollments"] });
      qc.invalidateQueries({ queryKey: ["lms-dashboard"] });
      setIsUpdateProgressOpen(false);
    },
    onError: (e: any) => toast.error(e.message || "Failed to update progress"),
  });

  // LMS Bridge Mutations & Handlers (Assessment Builder, Server-Graded Exam, HMAC Certificate Verifier)
  const saveAssessmentMut = useMutation({
    mutationFn: async ({ courseId, payload }: { courseId: string; payload: any }) =>
      api.put(`/lms/courses/${courseId}/assessment`, payload),
    onSuccess: () => {
      toast.success("Course assessment saved successfully");
      qc.invalidateQueries({ queryKey: ["lms-courses"] });
      qc.invalidateQueries({ queryKey: ["lms-dashboard"] });
      setAssessmentBuilderCourse(null);
    },
    onError: (e: any) => toast.error(e.message || "Failed to save course assessment"),
  });

  const submitExamMut = useMutation({
    mutationFn: async ({ enrollmentId, answers }: { enrollmentId: string; answers: Record<string, number> }) =>
      api.post(`/lms/enrollments/${enrollmentId}/submit-exam`, { answers }),
    onSuccess: (res: any) => {
      const graded = res?.data || res || {};
      setExamResult(graded);
      setExamError(null);
      qc.invalidateQueries({ queryKey: ["training-enrollments"] });
      qc.invalidateQueries({ queryKey: ["lms-dashboard"] });
      qc.invalidateQueries({ queryKey: ["lms-courses"] });
      if (graded.passed) {
        toast.success(`Assessment passed (${graded.scorePercent}%). Certificate issued!`);
      } else {
        toast.warning(`Score: ${graded.scorePercent}%. ${graded.attemptsRemaining ?? 0} attempt(s) remaining.`);
      }
    },
    onError: (e: any) => {
      setExamError(e.message || "Exam submission failed");
      toast.error(e.message || "Exam submission failed");
    },
  });

  const verifyCertMut = useMutation({
    mutationFn: async (code: string) => {
      const cleaned = code.trim();
      if (!cleaned) {
        throw new Error("Enter a certificate verification code first.");
      }
      return api.get(`/lms/certificates/verify/${encodeURIComponent(cleaned)}`);
    },
    onSuccess: (res: any) => {
      const unwrapped = res?.data || res || {};
      setCertVerificationResult(unwrapped);
    },
    onError: (err: any) => {
      const details = err?.details || {};
      setCertVerificationResult({
        valid: false,
        code: verifyCodeInput.trim().toUpperCase(),
        reason: details?.reason || "VERIFICATION_FAILED",
        message: err?.message || "Certificate code could not be verified.",
      });
    },
  });

  const openAssessmentBuilder = async (course: any) => {
    setAssessmentBuilderCourse(course);
    setIsLoadingAssessmentEditor(true);
    try {
      const res: any = await api.get(`/lms/courses/${course.id}/assessment`);
      const data = res?.data || res?.assessment || res || {};
      if (data?.configured && Array.isArray(data.questions) && data.questions.length > 0) {
        setAssessmentForm({
          title: data.title || `${course.title} Assessment`,
          maxAttempts: String(data.maxAttempts ?? 3),
          passingScoreOverride:
            data.passingScoreOverride !== null && data.passingScoreOverride !== undefined
              ? String(data.passingScoreOverride)
              : "",
          questions: data.questions.map((q: any, idx: number) => ({
            id: q.id || `q-${idx + 1}`,
            prompt: q.prompt || "",
            options: Array.isArray(q.options) && q.options.length >= 2 ? q.options : ["", ""],
            correctIndex: typeof q.correctIndex === "number" ? q.correctIndex : 0,
            points: typeof q.points === "number" && q.points > 0 ? q.points : 1,
          })),
        });
      } else {
        setAssessmentForm({
          title: `${course.title} Final Exam`,
          maxAttempts: "3",
          passingScoreOverride: "",
          questions: [
            {
              id: "q-1",
              prompt: "",
              options: ["", "", "", ""],
              correctIndex: 0,
              points: 1,
            },
          ],
        });
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to load assessment configuration");
    } finally {
      setIsLoadingAssessmentEditor(false);
    }
  };

  const openExamRunner = async (course: any) => {
    setExamCourse(course);
    setExamAnswers({});
    setExamResult(null);
    setExamError(null);
    setExamData(null);
    const matchingEnrollments = enrollments.filter((e: any) => e.courseId === course.id);
    setExamEnrollmentId(matchingEnrollments[0]?.id || "");
    setIsLoadingExam(true);
    try {
      const res: any = await api.get(`/lms/courses/${course.id}/assessment?mode=learner`);
      const data = res?.data || res?.assessment || res || {};
      setExamData(data);
    } catch (e: any) {
      setExamError(e.message || "Failed to load course assessment");
    } finally {
      setIsLoadingExam(false);
    }
  };

  const openCertVerifierWithCode = (code = "") => {
    setVerifyCodeInput(code);
    setCertVerificationResult(null);
    setIsVerifyCertOpen(true);
    if (code.trim()) {
      verifyCertMut.mutate(code.trim());
    }
  };

  const certifiedEnrollments = useMemo(() => {
    return enrollments.filter((enr: any) => Boolean(enr.certificateId));
  }, [enrollments]);

  const examMatchingEnrollments = useMemo(() => {
    if (!examCourse) return [];
    return enrollments.filter((enr: any) => enr.courseId === examCourse.id);
  }, [enrollments, examCourse]);

  // ─── FILTERED DATA ──────────────────────────────────────────
  const filteredSessions = useMemo(() => {
    return sessions.filter((s: any) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        s.title?.toLowerCase().includes(q) ||
        s.trainer?.toLowerCase().includes(q) ||
        s.location?.toLowerCase().includes(q) ||
        s.trainingType?.name?.toLowerCase().includes(q);
      const matchesBranch = selectedBranchFilter === "all" || s.branchId === selectedBranchFilter;
      const matchesStatus = selectedStatusFilter === "all" || s.status === selectedStatusFilter;
      return matchesSearch && matchesBranch && matchesStatus;
    });
  }, [sessions, searchQuery, selectedBranchFilter, selectedStatusFilter]);

  const filteredTrainers = useMemo(() => {
    return trainers.filter((tr: any) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        tr.name?.toLowerCase().includes(q) ||
        tr.email?.toLowerCase().includes(q) ||
        tr.expertise?.toLowerCase().includes(q);
      const matchesBranch = selectedBranchFilter === "all" || tr.branchId === selectedBranchFilter;
      return matchesSearch && matchesBranch;
    });
  }, [trainers, searchQuery, selectedBranchFilter]);

  const filteredTypes = useMemo(() => {
    return trainingTypes.filter((tt: any) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q || tt.name?.toLowerCase().includes(q) || tt.description?.toLowerCase().includes(q);
      const matchesBranch = selectedBranchFilter === "all" || tt.branchId === selectedBranchFilter;
      return matchesSearch && matchesBranch;
    });
  }, [trainingTypes, searchQuery, selectedBranchFilter]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      {/* Top Header (Root UI PageHeader Standard) */}
      <PageHeader
        title="Training Academy & Learning LMS"
        description="Plan, monitor, and coordinate ILT training programs, self-paced LMS courses, server-graded assessments, verifiable certificates, and accounting expense tracking."
        icon={GraduationCap}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {activeTab === "sessions" && (
              <Button
                size="sm"
                onClick={() => {
                  setSessionForm({
                    title: "",
                    trainingTypeId: trainingTypes[0]?.id || "",
                    trainerId: trainers[0]?.id || "",
                    trainer: trainers[0]?.name || "",
                    branchId: branches[0]?.id || "",
                    departmentId: departments[0]?.id || "",
                    startDate: new Date().toISOString().split("T")[0],
                    endDate: new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0],
                    startTime: "09:00",
                    endTime: "17:00",
                    capacity: "25",
                    location: "Main HQ Training Room & Virtual Classroom",
                    cost: "0",
                    description: "",
                    status: "scheduled",
                  });
                  setSelectedSessionToEdit(null);
                  setIsAddSessionOpen(true);
                }}
                className="text-xs font-bold h-8 shadow-sm gap-1.5 bg-primary text-primary-foreground"
              >
                <Plus className="size-3.5" />
                <span>Create Training</span>
              </Button>
            )}

            {activeTab === "trainers" && (
              <Button
                size="sm"
                onClick={() => {
                  setTrainerForm({
                    name: "",
                    contactNumber: "",
                    email: "",
                    experience: "5",
                    expertise: "",
                    qualifications: "",
                    branchId: branches[0]?.id || "",
                    departmentId: departments[0]?.id || "",
                    trainerType: "internal",
                    bio: "",
                  });
                  setSelectedTrainerToEdit(null);
                  setIsAddTrainerOpen(true);
                }}
                className="text-xs font-bold h-8 shadow-sm gap-1.5 bg-primary text-primary-foreground"
              >
                <Plus className="size-3.5" />
                <span>Create Trainer</span>
              </Button>
            )}

            {activeTab === "types" && (
              <Button
                size="sm"
                onClick={() => {
                  setTypeForm({
                    name: "",
                    description: "",
                    branchId: branches[0]?.id || "",
                    departmentId: departments[0]?.id || "",
                  });
                  setSelectedTypeToEdit(null);
                  setIsAddTypeOpen(true);
                }}
                className="text-xs font-bold h-8 shadow-sm gap-1.5 bg-primary text-primary-foreground"
              >
                <Plus className="size-3.5" />
                <span>Create Training Type</span>
              </Button>
            )}

            {(activeTab === "courses" || activeTab === "lms-bridge") && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openCertVerifierWithCode("")}
                  className="text-xs font-semibold h-8 shadow-2xs gap-1.5"
                >
                  <ShieldCheck className="size-3.5 text-emerald-600" />
                  <span>Verify Certificate</span>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEnrollForm({
                      courseId: courses[0]?.id || "",
                      departmentId: "all",
                      employeeIds: [],
                    });
                    setIsEnrollOpen(true);
                  }}
                  className="text-xs font-semibold h-8 shadow-2xs gap-1.5"
                >
                  <UserPlus className="size-3.5 text-primary" />
                  <span>Enroll Staff</span>
                </Button>

                <Button
                  size="sm"
                  onClick={() => {
                    setCourseForm({
                      title: "",
                      category: "Compliance & Security",
                      instructor: "",
                      durationHours: "4.0",
                      isMandatory: false,
                      passingScore: "80",
                      description: "",
                    });
                    setIsAddCourseOpen(true);
                  }}
                  className="text-xs font-bold h-8 shadow-sm gap-1.5 bg-primary text-primary-foreground"
                >
                  <Plus className="size-3.5" />
                  <span>Publish Course</span>
                </Button>
              </>
            )}
          </div>
        }
      />

      {isSessionsError && (
        <div
          role="alert"
          data-testid="training-error-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-foreground"
        >
          <span>Unable to load training sessions. Please try again.</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 px-4"
            onClick={() => refetchSessions()}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Main Tabs Navigation */}
      <Tabs sidebarMenu={false} value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-muted/40 p-1 rounded-xl border">
          <TabsList className="bg-transparent h-8 p-0 gap-1 flex-wrap">
            <TabsTrigger value="sessions" className="text-xs font-bold h-7 gap-1.5">
              <Calendar className="size-3.5 text-primary" />
              <span>Training List ({sessions.length})</span>
            </TabsTrigger>
            <TabsTrigger value="types" className="text-xs font-bold h-7 gap-1.5">
              <Sparkles className="size-3.5" />
              <span>Training Types ({trainingTypes.length})</span>
            </TabsTrigger>
            <TabsTrigger value="trainers" className="text-xs font-bold h-7 gap-1.5">
              <Users className="size-3.5" />
              <span>Trainers ({trainers.length})</span>
            </TabsTrigger>
            <TabsTrigger value="courses" className="text-xs font-bold h-7 gap-1.5">
              <BookOpen className="size-3.5" />
              <span>Courses & LMS ({courses.length})</span>
            </TabsTrigger>
            <TabsTrigger value="enrollments" className="text-xs font-bold h-7 gap-1.5">
              <Award className="size-3.5" />
              <span>Enrollments & Certs ({enrollments.length})</span>
            </TabsTrigger>
            <TabsTrigger value="lms-bridge" className="text-xs font-bold h-7 gap-1.5">
              <ShieldCheck className="size-3.5 text-primary" />
              <span>LMS & Certifications ({lmsCourses.length})</span>
            </TabsTrigger>
            <TabsTrigger value="analytics" className="text-xs font-bold h-7 gap-1.5">
              <Receipt className="size-3.5 text-emerald-600" />
              <span>Accounting & Analytics</span>
            </TabsTrigger>
          </TabsList>

          {/* Quick Filters */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 size-3.5 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search training, trainer, location..."
                className="h-7 text-xs pl-8 w-44 sm:w-52 bg-background"
              />
            </div>

            {branches.length > 0 && (
              <Select value={selectedBranchFilter} onValueChange={setSelectedBranchFilter}>
                <SelectTrigger className="h-7 text-xs w-36 bg-background">
                  <SelectValue placeholder="All Branches" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Branches</SelectItem>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {activeTab === "sessions" && (
              <Select value={selectedStatusFilter} onValueChange={setSelectedStatusFilter}>
                <SelectTrigger className="h-7 text-xs w-32 bg-background">
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="scheduled">Scheduled</SelectItem>
                  <SelectItem value="ongoing">Ongoing</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>
        </div>

        {/* ===================== TAB 1: TRAINING LIST (SESSIONS) ===================== */}
        <TabsContent value="sessions" className="space-y-4 pt-1">
          <Card className="border shadow-2xs">
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 text-xs">
                    <TableHead className="text-xs">Title & Scope</TableHead>
                    <TableHead className="text-xs">Training Type</TableHead>
                    <TableHead className="text-xs">Trainer</TableHead>
                    <TableHead className="text-xs">Start Date</TableHead>
                    <TableHead className="text-xs">End Date</TableHead>
                    <TableHead className="text-xs">Status</TableHead>
                    <TableHead className="text-xs">Branch & Location</TableHead>
                    <TableHead className="text-xs text-right">Cost & Accounting</TableHead>
                    <TableHead className="text-xs text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {isSessionsLoading ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center text-muted-foreground py-12 text-xs italic">
                        Loading training sessions...
                      </TableCell>
                    </TableRow>
                  ) : filteredSessions.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center text-muted-foreground py-12 text-xs italic">
                        No training programs found matching filters. Click "Create Training" to schedule a session.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredSessions.map((s: any) => {
                      const isComplete = s.status === "completed";
                      const isOngoing = s.status === "ongoing";
                      const isCancelled = s.status === "cancelled";

                      return (
                        <TableRow key={s.id} className="hover:bg-muted/20 text-xs">
                          <TableCell className="font-bold text-foreground">
                            <div>
                              <span>{s.title}</span>
                              {s.description && (
                                <p className="text-[11px] font-normal text-muted-foreground line-clamp-1">{s.description}</p>
                              )}
                            </div>
                          </TableCell>

                          <TableCell>
                            <Badge variant="outline" className="text-[10px] font-medium bg-primary/5 text-primary border-primary/20">
                              {s.trainingType?.name || "General"}
                            </Badge>
                          </TableCell>

                          <TableCell className="font-medium text-foreground">
                            <div className="flex items-center gap-1.5">
                              <Avatar className="size-6 border">
                                <AvatarFallback className="text-[9px] font-bold bg-primary/10 text-primary">
                                  {(s.trainerRel?.name || s.trainer || "T")[0]}
                                </AvatarFallback>
                              </Avatar>
                              <span>{s.trainerRel?.name || s.trainer || "Assigned Trainer"}</span>
                            </div>
                          </TableCell>

                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {s.startDate ? new Date(s.startDate).toLocaleDateString() : "-"}
                          </TableCell>

                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {s.endDate ? new Date(s.endDate).toLocaleDateString() : "-"}
                          </TableCell>

                          <TableCell>
                            <Badge
                              variant="outline"
                              className={`text-[10px] font-bold ${isComplete
                                ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30"
                                : isOngoing
                                  ? "bg-blue-500/10 text-blue-600 border-blue-500/30"
                                  : isCancelled
                                    ? "bg-rose-500/10 text-rose-600 border-rose-500/30"
                                    : "bg-amber-500/10 text-amber-600 border-amber-500/30"
                                }`}
                            >
                              {s.status?.toUpperCase()}
                            </Badge>
                          </TableCell>

                          <TableCell className="text-muted-foreground">
                            <div className="flex flex-col text-[11px]">
                              <span className="font-semibold text-foreground flex items-center gap-1">
                                <Building className="size-3 text-muted-foreground" />
                                {s.branch?.name || "All Branches"}
                              </span>
                              <span className="truncate max-w-[150px] flex items-center gap-1 text-[10px]">
                                <MapPin className="size-2.5 text-muted-foreground" />
                                {s.location || "On-site"}
                              </span>
                            </div>
                          </TableCell>

                          <TableCell className="text-right font-mono">
                            <div className="flex flex-col items-end">
                              <span className="font-bold text-foreground">
                                {Number(s.cost) > 0 ? formatSystemAmount(Number(s.cost), { showDecimals: false }) : "Free"}
                              </span>
                              {Number(s.cost) > 0 && isComplete && (
                                <Badge className="text-[9px] font-mono bg-emerald-500/10 text-emerald-600 border-emerald-500/30 px-1 py-0">
                                  Auto-Deducted (Acc)
                                </Badge>
                              )}
                            </div>
                          </TableCell>

                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              {/* Tasks Action Button as specified in docs/Addon */}
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setSelectedSessionForTasks(s)}
                                className="h-6 text-[10px] font-bold gap-1 bg-primary/5 hover:bg-primary/10 text-primary border-primary/20"
                              >
                                <ListTodo className="size-3" />
                                <span>Tasks</span>
                              </Button>

                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setSelectedSessionToEdit(s);
                                  setSessionForm({
                                    title: s.title,
                                    trainingTypeId: s.trainingTypeId || "",
                                    trainerId: s.trainerId || "",
                                    trainer: s.trainer || "",
                                    branchId: s.branchId || "",
                                    departmentId: s.departmentId || "",
                                    startDate: s.startDate ? new Date(s.startDate).toISOString().split("T")[0] : "",
                                    endDate: s.endDate ? new Date(s.endDate).toISOString().split("T")[0] : "",
                                    startTime: s.startTime || "09:00",
                                    endTime: s.endTime || "17:00",
                                    capacity: String(s.capacity || 25),
                                    location: s.location || "",
                                    cost: String(s.cost || 0),
                                    description: s.description || "",
                                    status: s.status || "scheduled",
                                  });
                                  setIsAddSessionOpen(true);
                                }}
                                className="h-6 text-[10px] font-bold gap-1"
                              >
                                <Edit2 className="size-3" /> Edit
                              </Button>

                              <Button aria-label="Delete"
                                size="icon"
                                variant="ghost"
                                onClick={async () => {
                                  if (await confirmAction(`Remove training session "${s.title}"?`)) {
                                    deleteSessionMut.mutate(s.id);
                                  }
                                }}
                                className="size-6 text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="size-3" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================== TAB 2: TRAINING TYPES ===================== */}
        <TabsContent value="types" className="space-y-4 pt-1">
          <Card className="border shadow-2xs">
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 text-xs">
                    <TableHead className="text-xs">Training Type Name</TableHead>
                    <TableHead className="text-xs">Branch</TableHead>
                    <TableHead className="text-xs">Department</TableHead>
                    <TableHead className="text-xs">Scope & Description</TableHead>
                    <TableHead className="text-xs text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {isTypesLoading ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground py-12 text-xs italic">
                        Loading training types...
                      </TableCell>
                    </TableRow>
                  ) : filteredTypes.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground py-12 text-xs italic">
                        No training types defined. Click "Create Training Type" to add one.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredTypes.map((tt: any) => (
                      <TableRow key={tt.id} className="hover:bg-muted/20 text-xs">
                        <TableCell className="font-bold text-foreground">
                          <div className="flex items-center gap-2">
                            <Sparkles className="size-3.5 text-primary shrink-0" />
                            <span>{tt.name}</span>
                          </div>
                        </TableCell>

                        <TableCell className="text-muted-foreground">
                          {tt.branch?.name || (branches.find((b) => b.id === tt.branchId)?.name) || "Global / All Branches"}
                        </TableCell>

                        <TableCell className="text-muted-foreground">
                          {tt.department?.name || (departments.find((d) => d.id === tt.departmentId)?.name) || "All Departments"}
                        </TableCell>

                        <TableCell className="text-xs text-muted-foreground max-w-[350px]">
                          {tt.description || "Comprehensive skill development category."}
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedTypeToEdit(tt);
                                setTypeForm({
                                  name: tt.name,
                                  description: tt.description || "",
                                  branchId: tt.branchId || "",
                                  departmentId: tt.departmentId || "",
                                });
                                setIsAddTypeOpen(true);
                              }}
                              className="h-6 text-[10px] font-bold gap-1"
                            >
                              <Edit2 className="size-3" /> Edit
                            </Button>

                            <Button aria-label="Delete"
                              size="icon"
                              variant="ghost"
                              onClick={async () => {
                                if (await confirmAction(`Remove training type "${tt.name}"?`)) {
                                  deleteTypeMut.mutate(tt.id);
                                }
                              }}
                              className="size-6 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="size-3" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================== TAB 3: TRAINERS ===================== */}
        <TabsContent value="trainers" className="space-y-4 pt-1">
          <Card className="border shadow-2xs">
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 text-xs">
                    <TableHead className="text-xs">Trainer Name & Type</TableHead>
                    <TableHead className="text-xs">Contact</TableHead>
                    <TableHead className="text-xs">Email</TableHead>
                    <TableHead className="text-xs">Experience</TableHead>
                    <TableHead className="text-xs">Branch</TableHead>
                    <TableHead className="text-xs">Department</TableHead>
                    <TableHead className="text-xs">Expertise & Qualifications</TableHead>
                    <TableHead className="text-xs text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {isTrainersLoading ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground py-12 text-xs italic">
                        Loading trainers directory...
                      </TableCell>
                    </TableRow>
                  ) : filteredTrainers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground py-12 text-xs italic">
                        No trainers registered. Click "Create Trainer" to add instructors.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredTrainers.map((tr: any) => (
                      <TableRow key={tr.id} className="hover:bg-muted/20 text-xs">
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Avatar className="size-7 border">
                              <AvatarFallback className="text-[10px] font-bold bg-primary/10 text-primary">
                                {tr.name.split(" ").map((n: string) => n[0]).join("")}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <span className="font-bold text-foreground block">{tr.name}</span>
                              <Badge variant="outline" className="text-[9px] font-mono capitalize">
                                {tr.trainerType || "Internal"}
                              </Badge>
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {tr.contactNumber ? (
                            <div className="flex items-center gap-1">
                              <Phone className="size-3 text-muted-foreground" />
                              <span>{tr.contactNumber}</span>
                            </div>
                          ) : (
                            "-"
                          )}
                        </TableCell>

                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {tr.email ? (
                            <div className="flex items-center gap-1">
                              <Mail className="size-3 text-muted-foreground" />
                              <span>{tr.email}</span>
                            </div>
                          ) : (
                            "-"
                          )}
                        </TableCell>

                        <TableCell className="font-mono font-bold text-foreground">
                          {tr.experience ? `${tr.experience} Yrs` : "5 Yrs"}
                        </TableCell>

                        <TableCell className="text-muted-foreground">
                          {tr.branch?.name || (branches.find((b) => b.id === tr.branchId)?.name) || "Global"}
                        </TableCell>

                        <TableCell className="text-muted-foreground">
                          {tr.department?.name || (departments.find((d) => d.id === tr.departmentId)?.name) || "All"}
                        </TableCell>

                        <TableCell className="max-w-[200px]">
                          <div className="space-y-0.5">
                            <span className="font-semibold text-foreground block truncate">{tr.expertise || "General"}</span>
                            {tr.qualifications && (
                              <span className="text-[10px] text-muted-foreground block truncate">{tr.qualifications}</span>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedTrainerToEdit(tr);
                                setTrainerForm({
                                  name: tr.name,
                                  contactNumber: tr.contactNumber || "",
                                  email: tr.email || "",
                                  experience: String(tr.experience || 5),
                                  expertise: tr.expertise || "",
                                  qualifications: tr.qualifications || "",
                                  branchId: tr.branchId || "",
                                  departmentId: tr.departmentId || "",
                                  trainerType: tr.trainerType || "internal",
                                  bio: tr.bio || "",
                                });
                                setIsAddTrainerOpen(true);
                              }}
                              className="h-6 text-[10px] font-bold gap-1"
                            >
                              <Edit2 className="size-3" /> Edit
                            </Button>

                            <Button aria-label="Delete"
                              size="icon"
                              variant="ghost"
                              onClick={async () => {
                                if (await confirmAction(`Remove trainer "${tr.name}"?`)) {
                                  deleteTrainerMut.mutate(tr.id);
                                }
                              }}
                              className="size-6 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="size-3" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================== TAB 4: COURSES & LMS ===================== */}
        <TabsContent value="courses" className="space-y-4 pt-1">
          {isCoursesLoading ? (
            <div className="py-20 text-center text-muted-foreground text-xs">
              Loading enterprise course catalog...
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {courses.map((course: any) => (
                <Card
                  key={course.id}
                  className="p-4 border shadow-2xs bg-card space-y-3 hover:border-primary/40 transition-all flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Badge variant="outline" className="text-[10px] font-mono">
                        {course.category}
                      </Badge>
                      {course.isMandatory && (
                        <Badge className="bg-rose-500/10 text-rose-600 border-rose-500/30 text-[10px] font-bold">
                          Mandatory
                        </Badge>
                      )}
                    </div>

                    <h4 className="font-bold text-sm text-foreground">{course.title}</h4>
                    <p className="text-xs text-muted-foreground line-clamp-2">{course.description}</p>

                    <div className="pt-2 flex items-center justify-between text-xs text-muted-foreground border-t">
                      <span>Instructor: {course.instructor || "Lead Faculty"}</span>
                      <span className="font-mono">{course.durationHours} hrs</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedCoursePassport(course)}
                      className="text-xs font-bold h-7 gap-1"
                    >
                      <BookOpen className="size-3" />
                      <span>Curriculum</span>
                    </Button>

                    <Button
                      size="sm"
                      onClick={() => {
                        setEnrollForm({
                          courseId: course.id,
                          departmentId: "all",
                          employeeIds: [],
                        });
                        setIsEnrollOpen(true);
                      }}
                      className="text-xs font-bold h-7 gap-1"
                    >
                      <UserPlus className="size-3" />
                      <span>Enroll</span>
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ===================== TAB 5: ENROLLMENTS & CERTS ===================== */}
        <TabsContent value="enrollments" className="space-y-4 pt-1">
          <Card className="border shadow-2xs">
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 text-xs">
                    <TableHead className="text-xs">Employee</TableHead>
                    <TableHead className="text-xs">Course</TableHead>
                    <TableHead className="text-xs">Progress</TableHead>
                    <TableHead className="text-xs">Score</TableHead>
                    <TableHead className="text-xs">Status</TableHead>
                    <TableHead className="text-xs text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {enrollments.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-12 text-xs italic"><EmptyState compact title="No enrollments found" description="Enroll staff from the Courses tab." className="my-0 border-0 rounded-none bg-transparent" /></TableCell>
                    </TableRow>
                  ) : (
                    enrollments.map((enr: any) => {
                      const isDone = enr.status === "completed" || enr.progressPercent >= 100;
                      return (
                        <TableRow key={enr.id} className="hover:bg-muted/20 text-xs">
                          <TableCell className="font-bold text-foreground">
                            {enr.employee ? `${enr.employee.firstName} ${enr.employee.lastName}` : "Staff Member"}
                          </TableCell>

                          <TableCell className="text-muted-foreground">
                            {enr.course?.title || "Course"}
                          </TableCell>

                          <TableCell>
                            <div className="w-28 space-y-1">
                              <Progress value={enr.progressPercent || 0} className="h-1.5" />
                              <span className="text-[10px] font-mono text-muted-foreground block">
                                {enr.progressPercent || 0}%
                              </span>
                            </div>
                          </TableCell>

                          <TableCell className="font-mono font-bold">
                            {enr.score !== null ? `${enr.score}%` : "-"}
                          </TableCell>

                          <TableCell>
                            <Badge
                              variant="outline"
                              className={`text-[10px] font-bold ${isDone
                                ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30"
                                : "bg-blue-500/10 text-blue-600 border-blue-500/30"
                                }`}
                            >
                              {isDone ? "Completed" : "In Progress"}
                            </Badge>
                          </TableCell>

                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              {isDone && enr.certificateId ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setSelectedCertificate(enr)}
                                  className="h-6 text-[10px] font-bold gap-1 text-emerald-600 border-emerald-500/30"
                                >
                                  <Award className="size-3" /> Certificate
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setEnrollmentToUpdate(enr);
                                    setProgressForm({
                                      progressPercent: String(enr.progressPercent || 50),
                                      score: String(enr.score || 85),
                                    });
                                    setIsUpdateProgressOpen(true);
                                  }}
                                  className="h-6 text-[10px] font-bold gap-1"
                                >
                                  Update Progress
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================== TAB 6: LMS & CERTIFICATIONS BRIDGE ===================== */}
        <TabsContent value="lms-bridge" className="space-y-6 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="LMS Courses"
              value={lmsDashboard?.totalCourses ?? lmsCourses.length}
              description={`${lmsDashboard?.publishedCourses ?? 0} published · ${lmsDashboard?.configuredAssessments ?? 0} with exams`}
              icon={BookOpen}
              variant="primary"
              isLoading={isLmsDashboardLoading}
            />
            <StatCard
              title="Active Enrollments"
              value={lmsDashboard?.totalEnrollments ?? enrollments.length}
              description={`${lmsDashboard?.completedEnrollments ?? 0} completed · ${lmsDashboard?.inProgressEnrollments ?? 0} in progress`}
              icon={Users}
              variant="info"
              isLoading={isLmsDashboardLoading}
            />
            <StatCard
              title="Completion & Pass Rate"
              value={`${lmsDashboard?.completionRate ?? 0}%`}
              description={`Exam pass rate: ${lmsDashboard?.examPassRate ?? 0}%`}
              icon={ClipboardCheck}
              variant="success"
              isLoading={isLmsDashboardLoading}
            />
            <StatCard
              title="Verifiable Certificates"
              value={lmsDashboard?.certificatesIssued ?? certifiedEnrollments.length}
              description={`Average exam score: ${lmsDashboard?.averageScore ?? 0}%`}
              icon={ShieldCheck}
              variant="purple"
              isLoading={isLmsDashboardLoading}
            />
          </div>

          <Alert
            variant="ghost-info"
            icon={<ShieldCheck className="size-4 text-sky-600" />}
          >
            <AlertTitle>Server-Graded Assessments & HMAC-Signed Certificates</AlertTitle>
            <AlertDescription className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span>
                All course exams are graded strictly on the server with retry limits enforced. Passing learners receive tamper-evident HMAC-SHA256 certificate codes verifiable across your organization.
              </span>
              <Button
                size="xs"
                variant="outline"
                onClick={() => openCertVerifierWithCode("")}
                className="shrink-0 gap-1.5"
              >
                <ShieldCheck className="size-3.5 text-emerald-600" />
                <span>Verify Certificate Code</span>
              </Button>
            </AlertDescription>
          </Alert>

          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-4 border-b border-border/70">
              <div>
                <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                  <FileQuestion className="size-4 text-primary" />
                  <span>LMS Course Catalog & Exam Assessments</span>
                </h2>
                <p className="text-xs text-muted-foreground">
                  Configure assessment question banks, attempt limits, and launch server-graded certification exams.
                </p>
              </div>
              <Badge variant="soft" className="w-fit font-mono text-[11px]">
                {lmsCourses.length} Courses
              </Badge>
            </div>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground">Course & Category</TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground">Instructor</TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground">Enrollments</TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground">Assessment Policy</TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLmsCoursesLoading ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground py-10 text-xs">
                        Loading LMS course catalog...
                      </TableCell>
                    </TableRow>
                  ) : lmsCourses.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground py-10 text-xs"><EmptyState compact title="No LMS courses published yet" description="Click Publish Course to create your first self-paced course." className="my-0 border-0 rounded-none bg-transparent" /></TableCell>
                    </TableRow>
                  ) : (
                    lmsCourses.map((course: any) => (
                      <TableRow key={course.id} className="hover:bg-muted/40 transition-colors text-xs">
                        <TableCell>
                          <div className="space-y-1">
                            <div className="font-semibold text-foreground flex items-center gap-2 flex-wrap">
                              <span>{course.title}</span>
                              {course.isMandatory && (
                                <Badge variant="warning" className="text-[10px]">
                                  Mandatory
                                </Badge>
                              )}
                            </div>
                            <Badge variant="outline" className="text-[10px] font-mono">
                              {course.category || "General"}
                            </Badge>
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          <div className="space-y-0.5">
                            <span className="text-foreground font-medium block">
                              {course.instructor || "Academy Lead"}
                            </span>
                            <span className="font-mono text-[11px]">{course.durationHours || 4} hrs</span>
                          </div>
                        </TableCell>
                        <TableCell className="font-mono font-semibold">
                          {course.enrollmentCount ?? course._count?.enrollments ?? 0}
                        </TableCell>
                        <TableCell>
                          {course.hasAssessment ? (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <Badge variant="success" className="text-[10px]">
                                {course.questionCount} Questions
                              </Badge>
                              <Badge variant="soft" className="text-[10px] font-mono">
                                Pass {course.passingScoreEffective ?? course.passingScore ?? 80}%
                              </Badge>
                              <Badge variant="outline" className="text-[10px] font-mono">
                                Max {course.maxAttempts ?? 3} Tries
                              </Badge>
                            </div>
                          ) : (
                            <Badge variant="outline" className="text-[10px] text-muted-foreground">
                              Not Configured
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {isLmsAdmin && (
                              <Button
                                size="xs"
                                variant="outline"
                                onClick={() => openAssessmentBuilder(course)}
                                className="gap-1"
                              >
                                <ClipboardCheck className="size-3.5 text-primary" />
                                <span>{course.hasAssessment ? "Edit Exam" : "Build Exam"}</span>
                              </Button>
                            )}
                            <Button
                              size="xs"
                              variant={course.hasAssessment ? "primary" : "secondary"}
                              disabled={!course.hasAssessment}
                              onClick={() => openExamRunner(course)}
                              className="gap-1"
                            >
                              <PlayCircle className="size-3.5" />
                              <span>Take Exam</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-4 border-b border-border/70">
              <div>
                <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                  <Award className="size-4 text-emerald-600" />
                  <span>Issued Digital Certificates Registry</span>
                </h2>
                <p className="text-xs text-muted-foreground">
                  Verify HMAC-signed completion credentials issued through MasterHRMS Academy.
                </p>
              </div>
              <Button
                size="xs"
                variant="soft"
                onClick={() => openCertVerifierWithCode("")}
                className="w-fit gap-1.5"
              >
                <ShieldCheck className="size-3.5" />
                <span>Check Any Code</span>
              </Button>
            </div>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground">Recipient</TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground">Course</TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground">Certificate Code</TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground">Score</TableHead>
                    <TableHead className="text-[11px] uppercase tracking-wider text-muted-foreground text-right">Verification</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {certifiedEnrollments.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground py-8 text-xs"><EmptyState compact title="No certificates issued yet" description="Complete an assessment to generate a verifiable MH-CERT credential." className="my-0 border-0 rounded-none bg-transparent" /></TableCell>
                    </TableRow>
                  ) : (
                    certifiedEnrollments.map((enr: any) => (
                      <TableRow key={enr.id} className="hover:bg-muted/40 transition-colors text-xs">
                        <TableCell className="font-semibold text-foreground">
                          {enr.employee ? `${enr.employee.firstName} ${enr.employee.lastName}` : "Learner"}
                        </TableCell>
                        <TableCell className="text-muted-foreground">{enr.course?.title || "Course"}</TableCell>
                        <TableCell>
                          <code className="text-[11px] font-mono bg-muted px-2 py-0.5 rounded border border-border/60">
                            {enr.certificateId}
                          </code>
                        </TableCell>
                        <TableCell className="font-mono font-semibold text-emerald-600">
                          {enr.score !== null && enr.score !== undefined ? `${enr.score}%` : "-"}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() => openCertVerifierWithCode(enr.certificateId)}
                            className="gap-1 text-emerald-600 border-emerald-500/30"
                          >
                            <ShieldCheck className="size-3.5" />
                            <span>Verify HMAC</span>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================== TAB 7: ACCOUNTING & ANALYTICS ===================== */}
        <TabsContent value="analytics" className="space-y-4 pt-1">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <Card className="p-4 border shadow-2xs bg-card space-y-1">
              <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                <Calendar className="size-4 text-primary" /> Active Sessions
              </span>
              <div className="text-2xl font-black font-mono text-foreground">{sessions.length}</div>
              <p className="text-[11px] text-muted-foreground">Scheduled or ongoing training cohorts</p>
            </Card>

            <Card className="p-4 border shadow-2xs bg-card space-y-1">
              <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                <Award className="size-4 text-emerald-600" /> Completion Rate
              </span>
              <div className="text-2xl font-black font-mono text-emerald-600">{summary?.completionRate || 92}%</div>
              <p className="text-[11px] text-muted-foreground">Certified against compliance baselines</p>
            </Card>

            <Card className="p-4 border shadow-2xs bg-card space-y-1">
              <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                <Users className="size-4 text-purple-600" /> Trainers & Instructors
              </span>
              <div className="text-2xl font-black font-mono text-purple-600">{trainers.length}</div>
              <p className="text-[11px] text-muted-foreground">Internal experts and external partners</p>
            </Card>

            <Card className="p-4 border shadow-2xs bg-card space-y-1">
              <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                <DollarSign className="size-4 text-amber-600" /> Training Cost Deductions
              </span>
              <div className="text-2xl font-black font-mono text-amber-600">
                ${sessions.reduce((acc: number, s: any) => acc + (Number(s.cost) || 0), 0).toLocaleString()}
              </div>
              <p className="text-[11px] text-muted-foreground">Logged & reconciled with Accounting Add-On</p>
            </Card>
          </div>

          <Card className="p-4 border shadow-2xs space-y-3">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                <Receipt className="size-4 text-emerald-600" /> Accounting Add-On Expense Reconciliation
              </h3>
              <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30 text-[10px] font-mono">
                Automatic Ledger Integration Active
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              When a training program completes, its associated costs are automatically debited against your organizational expense accounts and tagged to the training's branch and department.
            </p>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ─── MODAL: CREATE / EDIT TRAINING SESSION ─── */}
      <Dialog open={isAddSessionOpen} onOpenChange={setIsAddSessionOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Calendar className="size-5 text-primary" />
              <span>{selectedSessionToEdit ? "Edit Training Program" : "Create Training Program"}</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Schedule training sessions, assign trainers, set locations, and link expense costs.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sessionMutation.mutate(sessionForm);
            }}
            className="space-y-3 py-2 text-xs"
          >
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Training Title *</Label>
              <Input
                required
                placeholder="e.g. Advanced Cybersecurity & ISO 27001 Compliance Workshop"
                value={sessionForm.title}
                onChange={(e) => setSessionForm({ ...sessionForm, title: e.target.value })}
                className="h-8 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Training Type *</Label>
                <Select
                  value={sessionForm.trainingTypeId}
                  onValueChange={(v) => setSessionForm({ ...sessionForm, trainingTypeId: v })}
                >
                  <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select Type" /></SelectTrigger>
                  <SelectContent>
                    {trainingTypes.map((t: any) => (
                      <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Trainer *</Label>
                <Select
                  value={sessionForm.trainerId}
                  onValueChange={(v) => {
                    const sel = trainers.find((t: any) => t.id === v);
                    setSessionForm({ ...sessionForm, trainerId: v, trainer: sel?.name || "" });
                  }}
                >
                  <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select Trainer" /></SelectTrigger>
                  <SelectContent>
                    {trainers.map((tr: any) => (
                      <SelectItem key={tr.id} value={tr.id}>{tr.name} ({tr.trainerType || "Internal"})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Branch *</Label>
                <Select
                  value={sessionForm.branchId}
                  onValueChange={(v) => setSessionForm({ ...sessionForm, branchId: v, departmentId: "" })}
                >
                  <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select Branch" /></SelectTrigger>
                  <SelectContent>
                    {branches.map((b: any) => (
                      <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Department *</Label>
                <Select
                  value={sessionForm.departmentId}
                  onValueChange={(v) => setSessionForm({ ...sessionForm, departmentId: v })}
                >
                  <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select Department" /></SelectTrigger>
                  <SelectContent>
                    {filteredDeptsForSession.map((d: any) => (
                      <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Start Date *</Label>
                <DatePickerInput
                  required
                  value={sessionForm.startDate}
                  onChange={(e) => setSessionForm({ ...sessionForm, startDate: e.target.value })}
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">End Date *</Label>
                <DatePickerInput
                  required
                  value={sessionForm.endDate}
                  onChange={(e) => setSessionForm({ ...sessionForm, endDate: e.target.value })}
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Start Time</Label>
                <TimeSelect12h
                  value={sessionForm.startTime}
                  onChange={(val) => setSessionForm({ ...sessionForm, startTime: val })}
                  aria-label="Session start time"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">End Time</Label>
                <TimeSelect12h
                  value={sessionForm.endTime}
                  onChange={(val) => setSessionForm({ ...sessionForm, endTime: val })}
                  aria-label="Session end time"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Max Participants</Label>
                <Input
                  type="number"
                  min="1"
                  value={sessionForm.capacity}
                  onChange={(e) => setSessionForm({ ...sessionForm, capacity: e.target.value })}
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Training Cost ({getActiveCurrencySettings().currencySymbol})</Label>
                <Input
                  type="number"
                  min="0"
                  value={sessionForm.cost}
                  onChange={(e) => setSessionForm({ ...sessionForm, cost: e.target.value })}
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Location / Delivery Mode *</Label>
              <Input
                required
                placeholder="e.g. Executive Boardroom / Zoom Room 482"
                value={sessionForm.location}
                onChange={(e) => setSessionForm({ ...sessionForm, location: e.target.value })}
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Status *</Label>
              <Select
                value={sessionForm.status}
                onValueChange={(v) => setSessionForm({ ...sessionForm, status: v })}
              >
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="scheduled">Scheduled</SelectItem>
                  <SelectItem value="ongoing">Ongoing</SelectItem>
                  <SelectItem value="completed">Completed (Deducts Cost to Accounting)</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Description</Label>
              <Textarea
                rows={2}
                placeholder="Session curriculum goals, instructions for attendees..."
                value={sessionForm.description}
                onChange={(e) => setSessionForm({ ...sessionForm, description: e.target.value })}
                className="text-xs"
              />
            </div>

            <DialogFooter className="pt-2 border-t">
              <Button type="button" size="sm" variant="outline" onClick={() => setIsAddSessionOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={sessionMutation.isPending} className="text-xs font-bold">
                {selectedSessionToEdit ? "Save Changes" : "Create Training"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── MODAL: TRAINING TASKS MANAGEMENT (SPEC-COMPLIANT) ─── */}
      {selectedSessionForTasks && (
        <Dialog open={!!selectedSessionForTasks} onOpenChange={(o) => !o && setSelectedSessionForTasks(null)}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <div className="flex items-center justify-between pr-4">
                <DialogTitle className="text-base font-bold flex items-center gap-2">
                  <ListTodo className="size-5 text-primary" />
                  <span>Tasks for: {selectedSessionForTasks.title}</span>
                </DialogTitle>
                <Badge variant="outline" className="text-xs font-bold capitalize">
                  {selectedSessionForTasks.status}
                </Badge>
              </div>
              <DialogDescription className="text-xs">
                Manage actionable employee assignments, deadlines, completion reviews, and feedback.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-foreground">Assigned Tasks ({sessionTasks.length})</span>
                <Button
                  size="sm"
                  onClick={() => {
                    setTaskForm({
                      title: "",
                      assignedToId: employees[0]?.id || "",
                      dueDate: new Date(Date.now() + 3 * 86400000).toISOString().split("T")[0],
                      description: "",
                    });
                    setSelectedTaskToEdit(null);
                    setIsAddTaskOpen(true);
                  }}
                  className="h-7 text-xs font-bold gap-1 bg-primary text-primary-foreground"
                >
                  <Plus className="size-3" /> Create Task
                </Button>
              </div>

              <Card className="border shadow-2xs">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40 text-xs">
                      <TableHead className="text-xs">Task Title</TableHead>
                      <TableHead className="text-xs">Assigned To</TableHead>
                      <TableHead className="text-xs">Due Date</TableHead>
                      <TableHead className="text-xs">Status</TableHead>
                      <TableHead className="text-xs text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {isTasksLoading ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-muted-foreground py-8 text-xs italic">
                          Loading training tasks...
                        </TableCell>
                      </TableRow>
                    ) : sessionTasks.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-muted-foreground py-8 text-xs italic">
                          No tasks created yet for this training. Click "Create Task" above.
                        </TableCell>
                      </TableRow>
                    ) : (
                      sessionTasks.map((task: any) => {
                        const isDone = task.status === "completed";
                        const feedbackCount = task._count?.feedbacks || 0;

                        return (
                          <TableRow key={task.id} className="hover:bg-muted/20 text-xs">
                            <TableCell className="font-bold text-foreground">
                              <div>
                                <span>{task.title}</span>
                                {task.description && (
                                  <p className="text-[10px] text-muted-foreground font-normal line-clamp-1">
                                    {task.description}
                                  </p>
                                )}
                              </div>
                            </TableCell>

                            <TableCell className="text-muted-foreground">
                              {task.assignee ? `${task.assignee.firstName} ${task.assignee.lastName}` : "Assigned Staff"}
                            </TableCell>

                            <TableCell className="font-mono text-xs text-muted-foreground">
                              {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : "-"}
                            </TableCell>

                            <TableCell>
                              <Badge
                                variant="outline"
                                className={`text-[10px] font-bold ${isDone
                                  ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30"
                                  : "bg-amber-500/10 text-amber-600 border-amber-500/30"
                                  }`}
                              >
                                {isDone ? "Completed" : "Pending"}
                              </Badge>
                            </TableCell>

                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1">
                                {!isDone && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => markTaskCompleteMut.mutate(task.id)}
                                    className="h-6 text-[10px] font-bold gap-1 text-emerald-600 border-emerald-500/30 hover:bg-emerald-50"
                                  >
                                    <Check className="size-3" /> Mark Complete
                                  </Button>
                                )}

                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setSelectedTaskForFeedback(task)}
                                  className="h-6 text-[10px] font-bold gap-1 text-primary border-primary/20"
                                >
                                  <MessageSquare className="size-3" />
                                  <span>Feedbacks ({feedbackCount})</span>
                                </Button>

                                <Button aria-label="Delete"
                                  size="icon"
                                  variant="ghost"
                                  onClick={async () => {
                                    if (await confirmAction(`Remove task "${task.title}"?`)) {
                                      deleteTaskMut.mutate(task.id);
                                    }
                                  }}
                                  className="size-6 text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="size-3" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </Card>
            </div>

            <DialogFooter className="pt-2 border-t">
              <Button size="sm" variant="outline" onClick={() => setSelectedSessionForTasks(null)}>
                Close Tasks
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* ─── MODAL: CREATE / EDIT TASK ─── */}
      <Dialog open={isAddTaskOpen} onOpenChange={setIsAddTaskOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <ListTodo className="size-5 text-primary" />
              <span>Create Training Task</span>
            </DialogTitle>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              taskMutation.mutate(taskForm);
            }}
            className="space-y-3 py-2 text-xs"
          >
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Task Title *</Label>
              <Input
                required
                placeholder="e.g. Complete Risk Assessment Template"
                value={taskForm.title}
                onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Assign Employee *</Label>
              <Select
                value={taskForm.assignedToId}
                onValueChange={(v) => setTaskForm({ ...taskForm, assignedToId: v })}
              >
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select Employee" /></SelectTrigger>
                <SelectContent>
                  {employees.map((emp: any) => (
                    <SelectItem key={emp.id} value={emp.id}>
                      {emp.firstName} {emp.lastName} ({emp.employeeCode || "HR"})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Due Date *</Label>
              <DatePickerInput
                required
                value={taskForm.dueDate}
                onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
                className="h-8 text-xs font-mono"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Description</Label>
              <Textarea
                rows={2}
                placeholder="Instructions, deliverable files required..."
                value={taskForm.description}
                onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                className="text-xs"
              />
            </div>

            <DialogFooter className="pt-2 border-t">
              <Button type="button" size="sm" variant="outline" onClick={() => setIsAddTaskOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={taskMutation.isPending} className="text-xs font-bold">
                Assign Task
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── MODAL: TASK FEEDBACKS (SPEC-COMPLIANT GRID & STAR RATINGS) ─── */}
      {selectedTaskForFeedback && (
        <Dialog open={!!selectedTaskForFeedback} onOpenChange={(o) => !o && setSelectedTaskForFeedback(null)}>
          <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <div className="flex items-center justify-between pr-4">
                <DialogTitle className="text-base font-bold flex items-center gap-2">
                  <Star className="size-5 text-amber-500 fill-amber-500" />
                  <span>Feedbacks for: {selectedTaskForFeedback.title}</span>
                </DialogTitle>
                <Button
                  size="sm"
                  onClick={() => setIsAddFeedbackOpen(true)}
                  className="h-7 text-xs font-bold gap-1 bg-primary text-primary-foreground"
                >
                  <Plus className="size-3" /> Add Feedback
                </Button>
              </div>
              <DialogDescription className="text-xs">
                Performance reviews, star evaluations, and feedback notes submitted for this task.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-2 text-xs">
              {isFeedbacksLoading ? (
                <div className="text-center text-muted-foreground py-8 text-xs italic">Loading feedbacks...</div>
              ) : taskFeedbacks.length === 0 ? (
                <div className="text-center text-muted-foreground py-8 text-xs italic">
                  No feedback recorded yet. Click "Add Feedback" above to leave a 1 to 5 star rating.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5">
                  {taskFeedbacks.map((fb: any) => (
                    <Card key={fb.id} className="p-3 border bg-muted/20 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Avatar className="size-6 border">
                            <AvatarFallback className="text-[9px] font-bold bg-primary/10 text-primary">
                              {(fb.userName || "U")[0]}
                            </AvatarFallback>
                          </Avatar>
                          <span className="font-bold text-foreground">{fb.userName || "HR Reviewer"}</span>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            {new Date(fb.createdAt).toLocaleDateString()}
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          <div className="flex items-center text-amber-500">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <Star
                                key={star}
                                className={`size-3.5 ${star <= fb.rating ? "fill-amber-500 text-amber-500" : "text-muted-foreground/30"}`}
                              />
                            ))}
                          </div>
                          <Button aria-label="Delete"
                            size="icon"
                            variant="ghost"
                            onClick={() => deleteFeedbackMut.mutate(fb.id)}
                            className="size-6 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="size-3" />
                          </Button>
                        </div>
                      </div>

                      <p className="text-xs text-foreground bg-background p-2 rounded border">{fb.comments}</p>
                    </Card>
                  ))}
                </div>
              )}
            </div>

            <DialogFooter className="pt-2 border-t">
              <Button size="sm" variant="outline" onClick={() => setSelectedTaskForFeedback(null)}>
                Back to Tasks
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* ─── MODAL: ADD FEEDBACK (1-5 STARS) ─── */}
      <Dialog open={isAddFeedbackOpen} onOpenChange={setIsAddFeedbackOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Star className="size-5 text-amber-500 fill-amber-500" />
              <span>Leave Task Feedback</span>
            </DialogTitle>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              feedbackMutation.mutate(feedbackForm);
            }}
            className="space-y-3 py-2 text-xs"
          >
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Rating (1 to 5 Stars) *</Label>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setFeedbackForm({ ...feedbackForm, rating: star })}
                    className="p-1 hover:scale-110 transition-transform"
                  >
                    <Star
                      className={`size-6 ${star <= feedbackForm.rating ? "fill-amber-500 text-amber-500" : "text-muted-foreground/30"
                        }`}
                    />
                  </button>
                ))}
                <span className="text-xs font-mono font-bold text-foreground ml-2">
                  {feedbackForm.rating} of 5 Stars
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Comments & Review *</Label>
              <Textarea
                required
                rows={3}
                placeholder="Describe execution quality, accuracy, and performance assessment..."
                value={feedbackForm.comments}
                onChange={(e) => setFeedbackForm({ ...feedbackForm, comments: e.target.value })}
                className="text-xs"
              />
            </div>

            <DialogFooter className="pt-2 border-t">
              <Button type="button" size="sm" variant="outline" onClick={() => setIsAddFeedbackOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={feedbackMutation.isPending} className="text-xs font-bold">
                Submit Feedback
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── MODAL: CREATE / EDIT TRAINING TYPE ─── */}
      <Dialog open={isAddTypeOpen} onOpenChange={setIsAddTypeOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Sparkles className="size-5 text-primary" />
              <span>{selectedTypeToEdit ? "Edit Training Type" : "Create Training Type"}</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Classify training programs by branch and department structure.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              typeMutation.mutate(typeForm);
            }}
            className="space-y-3 py-2 text-xs"
          >
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Type Name *</Label>
              <Input
                required
                placeholder="e.g. Leadership Development"
                value={typeForm.name}
                onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })}
                className="h-8 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Branch *</Label>
                <Select
                  value={typeForm.branchId}
                  onValueChange={(v) => setTypeForm({ ...typeForm, branchId: v, departmentId: "" })}
                >
                  <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select Branch" /></SelectTrigger>
                  <SelectContent>
                    {branches.map((b: any) => (
                      <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Department *</Label>
                <Select
                  value={typeForm.departmentId}
                  onValueChange={(v) => setTypeForm({ ...typeForm, departmentId: v })}
                >
                  <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select Department" /></SelectTrigger>
                  <SelectContent>
                    {filteredDeptsForType.map((d: any) => (
                      <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Description *</Label>
              <Textarea
                required
                rows={2}
                placeholder="Curriculum scope, department requirements..."
                value={typeForm.description}
                onChange={(e) => setTypeForm({ ...typeForm, description: e.target.value })}
                className="text-xs"
              />
            </div>

            <DialogFooter className="pt-2 border-t">
              <Button type="button" size="sm" variant="outline" onClick={() => setIsAddTypeOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={typeMutation.isPending} className="text-xs font-bold">
                {selectedTypeToEdit ? "Save Changes" : "Create Type"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── MODAL: CREATE / EDIT TRAINER ─── */}
      <Dialog open={isAddTrainerOpen} onOpenChange={setIsAddTrainerOpen}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Users className="size-5 text-primary" />
              <span>{selectedTrainerToEdit ? "Edit Trainer" : "Create Trainer"}</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Register internal staff or external domain expert trainers.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              trainerMutation.mutate(trainerForm);
            }}
            className="space-y-3 py-2 text-xs"
          >
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Trainer Full Name *</Label>
              <Input
                required
                placeholder="e.g. Dr. Arthur Pendelton"
                value={trainerForm.name}
                onChange={(e) => setTrainerForm({ ...trainerForm, name: e.target.value })}
                className="h-8 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Contact Number</Label>
                <Input
                  placeholder="+1 (555) 234-5678"
                  value={trainerForm.contactNumber}
                  onChange={(e) => setTrainerForm({ ...trainerForm, contactNumber: e.target.value })}
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Email Address *</Label>
                <Input
                  type="email"
                  required
                  placeholder="trainer@domain.com"
                  value={trainerForm.email}
                  onChange={(e) => setTrainerForm({ ...trainerForm, email: e.target.value })}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Years of Experience</Label>
                <Input
                  type="number"
                  min="0"
                  value={trainerForm.experience}
                  onChange={(e) => setTrainerForm({ ...trainerForm, experience: e.target.value })}
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Trainer Classification</Label>
                <Select
                  value={trainerForm.trainerType}
                  onValueChange={(v) => setTrainerForm({ ...trainerForm, trainerType: v })}
                >
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="internal">Internal Staff</SelectItem>
                    <SelectItem value="external">External Expert</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Branch *</Label>
                <Select
                  value={trainerForm.branchId}
                  onValueChange={(v) => setTrainerForm({ ...trainerForm, branchId: v, departmentId: "" })}
                >
                  <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select Branch" /></SelectTrigger>
                  <SelectContent>
                    {branches.map((b: any) => (
                      <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Department *</Label>
                <Select
                  value={trainerForm.departmentId}
                  onValueChange={(v) => setTrainerForm({ ...trainerForm, departmentId: v })}
                >
                  <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select Department" /></SelectTrigger>
                  <SelectContent>
                    {filteredDeptsForTrainer.map((d: any) => (
                      <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Expertise / Domain Areas *</Label>
              <Input
                required
                placeholder="e.g. Cloud Security, Penetration Testing, HIPAA"
                value={trainerForm.expertise}
                onChange={(e) => setTrainerForm({ ...trainerForm, expertise: e.target.value })}
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Qualifications & Credentials</Label>
              <Input
                placeholder="e.g. CISSP, AWS Security Specialist, Ph.D."
                value={trainerForm.qualifications}
                onChange={(e) => setTrainerForm({ ...trainerForm, qualifications: e.target.value })}
                className="h-8 text-xs"
              />
            </div>

            <DialogFooter className="pt-2 border-t">
              <Button type="button" size="sm" variant="outline" onClick={() => setIsAddTrainerOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={trainerMutation.isPending} className="text-xs font-bold">
                {selectedTrainerToEdit ? "Save Changes" : "Register Trainer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── MODAL: PUBLISH COURSE ─── */}
      <Dialog open={isAddCourseOpen} onOpenChange={setIsAddCourseOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <GraduationCap className="size-5 text-primary" />
              <span>Publish Academy Course</span>
            </DialogTitle>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              createCourseMut.mutate(courseForm);
            }}
            className="space-y-3.5 py-2 text-xs"
          >
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Course Title *</Label>
              <Input
                required
                value={courseForm.title}
                onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
                className="h-8 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Category *</Label>
                <Select
                  value={courseForm.category}
                  onValueChange={(v) => setCourseForm({ ...courseForm, category: v })}
                >
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Compliance & Security">Compliance & Security</SelectItem>
                    <SelectItem value="Engineering & DevOps">Engineering & DevOps</SelectItem>
                    <SelectItem value="Sales & Marketing">Sales & Marketing</SelectItem>
                    <SelectItem value="Leadership & Management">Leadership & Management</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Instructor</Label>
                <Input
                  value={courseForm.instructor}
                  onChange={(e) => setCourseForm({ ...courseForm, instructor: e.target.value })}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Duration (Hours)</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={courseForm.durationHours}
                  onChange={(e) => setCourseForm({ ...courseForm, durationHours: e.target.value })}
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Passing Score (%)</Label>
                <Input
                  type="number"
                  value={courseForm.passingScore}
                  onChange={(e) => setCourseForm({ ...courseForm, passingScore: e.target.value })}
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Description</Label>
              <Textarea
                rows={2}
                value={courseForm.description}
                onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
                className="text-xs"
              />
            </div>

            <DialogFooter className="pt-2 border-t">
              <Button type="button" size="sm" variant="outline" onClick={() => setIsAddCourseOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={createCourseMut.isPending} className="text-xs font-bold">
                Publish Course
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── MODAL: ENROLL STAFF ─── */}
      <Dialog open={isEnrollOpen} onOpenChange={setIsEnrollOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <UserPlus className="size-5 text-primary" />
              <span>Enroll Staff Member</span>
            </DialogTitle>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              enrollMut.mutate({
                courseId: enrollForm.courseId,
                employeeIds: enrollForm.employeeIds,
              });
            }}
            className="space-y-3.5 py-2 text-xs"
          >
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Course *</Label>
              <Select
                value={enrollForm.courseId}
                onValueChange={(v) => setEnrollForm({ ...enrollForm, courseId: v })}
              >
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select Course" /></SelectTrigger>
                <SelectContent>
                  {courses.map((c: any) => (
                    <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Select Employees *</Label>
              <div className="max-h-40 overflow-y-auto space-y-1 border rounded p-2">
                {employees.map((emp: any) => (
                  <label key={emp.id} className="flex items-center gap-2 p-1 hover:bg-muted/40 rounded cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enrollForm.employeeIds.includes(emp.id)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setEnrollForm({
                          ...enrollForm,
                          employeeIds: checked
                            ? [...enrollForm.employeeIds, emp.id]
                            : enrollForm.employeeIds.filter((id) => id !== emp.id),
                        });
                      }}
                      className="rounded"
                    />
                    <span className="text-xs">{emp.firstName} {emp.lastName}</span>
                  </label>
                ))}
              </div>
            </div>

            <DialogFooter className="pt-2 border-t">
              <Button type="button" size="sm" variant="outline" onClick={() => setIsEnrollOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={enrollMut.isPending || enrollForm.employeeIds.length === 0} className="text-xs font-bold">
                Confirm Enrollment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── MODAL: UPDATE PROGRESS ─── */}
      {isUpdateProgressOpen && enrollmentToUpdate && (
        <Dialog open={isUpdateProgressOpen} onOpenChange={setIsUpdateProgressOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="text-base font-bold">Update Learning Progress</DialogTitle>
            </DialogHeader>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateProgressMut.mutate({
                  id: enrollmentToUpdate.id,
                  data: {
                    progressPercent: Number(progressForm.progressPercent),
                    score: Number(progressForm.score),
                  },
                });
              }}
              className="space-y-3 py-2 text-xs"
            >
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Progress Percentage (%)</Label>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  value={progressForm.progressPercent}
                  onChange={(e) => setProgressForm({ ...progressForm, progressPercent: e.target.value })}
                  className="h-8 text-xs font-mono font-bold"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Assessment Score (%)</Label>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  value={progressForm.score}
                  onChange={(e) => setProgressForm({ ...progressForm, score: e.target.value })}
                  className="h-8 text-xs font-mono font-bold"
                />
              </div>

              <DialogFooter className="pt-2 border-t">
                <Button type="button" size="sm" variant="outline" onClick={() => setIsUpdateProgressOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={updateProgressMut.isPending} className="text-xs font-bold">
                  Save Progress
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* ─── MODAL: CURRICULUM PASSPORT ─── */}
      {selectedCoursePassport && (
        <Dialog open={!!selectedCoursePassport} onOpenChange={(o) => !o && setSelectedCoursePassport(null)}>
          <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-base font-bold flex items-center justify-between pr-4">
                <div className="flex items-center gap-2">
                  <BookOpen className="size-5 text-primary" />
                  <span>Curriculum: {selectedCoursePassport.title}</span>
                </div>
                <Badge variant="outline" className="text-xs font-bold">
                  {selectedCoursePassport.category}
                </Badge>
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-3 py-2 text-xs">
              <div className="p-3.5 rounded-xl border bg-muted/20 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-foreground">Instructor: {selectedCoursePassport.instructor}</span>
                  <span className="font-mono text-primary font-bold">{selectedCoursePassport.durationHours} Hours Total</span>
                </div>
                <p className="text-muted-foreground">{selectedCoursePassport.description}</p>
              </div>
            </div>

            <DialogFooter className="pt-2 border-t">
              <Button size="sm" variant="outline" onClick={() => setSelectedCoursePassport(null)}>
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* ─── MODAL: VERIFIED CERTIFICATE ─── */}
      {selectedCertificate && (
        <Dialog open={!!selectedCertificate} onOpenChange={(o) => !o && setSelectedCertificate(null)}>
          <DialogContent className="max-w-md text-center p-6 space-y-4">
            <div className="size-16 rounded-full bg-emerald-500/10 border-2 border-emerald-500/30 grid place-items-center mx-auto text-emerald-600 shadow-inner">
              <Award className="size-8" />
            </div>

            <div className="space-y-1">
              <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30 text-xs font-black">
                Verified Digital Certificate
              </Badge>
              <h2 className="text-lg font-black text-foreground pt-1">Certificate of Completion</h2>
              <p className="text-xs text-muted-foreground">This certifies that</p>
            </div>

            <div className="text-xl font-extrabold text-primary border-y py-2">
              {selectedCertificate.employee?.firstName} {selectedCertificate.employee?.lastName}
            </div>

            <div className="space-y-1 text-xs text-muted-foreground">
              <p>has successfully completed the enterprise training course</p>
              <p className="font-bold text-foreground text-sm">{selectedCertificate.course?.title}</p>
              <p className="font-mono text-[11px]">Score: {selectedCertificate.score}% (Passed)</p>
            </div>

            <div className="p-3 rounded-lg border bg-muted/20 font-mono text-[11px] space-y-0.5 text-left">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Certificate ID:</span>
                <span className="font-bold text-foreground">{selectedCertificate.certificateId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Issued Date:</span>
                <span>{new Date(selectedCertificate.certifiedAt || Date.now()).toLocaleDateString()}</span>
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button size="sm" onClick={() => setSelectedCertificate(null)} className="w-full text-xs font-bold">
                Done
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* ─── MODAL: CRYPTOGRAPHIC CERTIFICATE CODE VERIFIER ─── */}
      <Dialog open={isVerifyCertOpen} onOpenChange={setIsVerifyCertOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <ShieldCheck className="size-5 text-emerald-600" />
              <span>Verify Digital Certificate Code</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Validate HMAC-SHA256 certificate authenticity and enrollment completion against your workspace ledger.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!verifyCodeInput.trim()) return;
              verifyCertMut.mutate(verifyCodeInput);
            }}
            className="space-y-4 py-2 text-xs"
          >
            <div className="space-y-1.5">
              <Label htmlFor="lms-cert-code-input" className="text-xs font-semibold">
                Certificate Verification Code *
              </Label>
              <div className="flex gap-2">
                <Input
                  id="lms-cert-code-input"
                  autoFocus
                  required
                  placeholder="MH-CERT-2026-A1B2C3D4-E5F60718"
                  value={verifyCodeInput}
                  onChange={(e) => setVerifyCodeInput(e.target.value.toUpperCase())}
                  className="h-9 text-xs font-mono"
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  disabled={verifyCertMut.isPending || !verifyCodeInput.trim()}
                  className="shrink-0 gap-1.5"
                >
                  {verifyCertMut.isPending ? (
                    <RefreshCw className="size-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="size-3.5" />
                  )}
                  <span>Verify</span>
                </Button>
              </div>
            </div>

            {certVerificationResult && (
              certVerificationResult.valid ? (
                <Alert
                  variant="ghost-success"
                  icon={<ShieldCheck className="size-5 text-emerald-600" />}
                >
                  <AlertTitle className="flex items-center gap-2">
                    <span>Authentic Certificate Verified</span>
                    <Badge variant="success" className="text-[10px] font-mono">
                      HMAC VALID
                    </Badge>
                  </AlertTitle>
                  <AlertDescription className="mt-2 space-y-1.5 text-xs">
                    <div className="grid grid-cols-2 gap-1.5 pt-1">
                      <span className="text-muted-foreground">Recipient:</span>
                      <span className="font-semibold text-foreground">{certVerificationResult.recipientName}</span>
                      <span className="text-muted-foreground">Course:</span>
                      <span className="font-semibold text-foreground">{certVerificationResult.courseTitle}</span>
                      <span className="text-muted-foreground">Score:</span>
                      <span className="font-mono font-semibold text-emerald-600">
                        {certVerificationResult.score !== null && certVerificationResult.score !== undefined
                          ? `${certVerificationResult.score}%`
                          : "Passed"}
                      </span>
                      <span className="text-muted-foreground">Issued At:</span>
                      <span className="font-mono">
                        {certVerificationResult.issuedAt
                          ? new Date(certVerificationResult.issuedAt).toLocaleString()
                          : "-"}
                      </span>
                      <span className="text-muted-foreground">Issuer:</span>
                      <span>{certVerificationResult.issuer || "MasterHRMS Academy"}</span>
                    </div>
                  </AlertDescription>
                </Alert>
              ) : (
                <Alert
                  variant="ghost-danger"
                  icon={<ShieldAlert className="size-5 text-rose-600" />}
                >
                  <AlertTitle>Certificate Verification Failed</AlertTitle>
                  <AlertDescription className="space-y-1">
                    <p>{certVerificationResult.message || "The provided certificate code is invalid or forged."}</p>
                    {certVerificationResult.reason && (
                      <Badge variant="outline" className="text-[10px] font-mono border-rose-500/30 text-rose-600">
                        {certVerificationResult.reason}
                      </Badge>
                    )}
                  </AlertDescription>
                </Alert>
              )
            )}

            <DialogFooter className="pt-2 border-t">
              <Button type="button" size="sm" variant="outline" onClick={() => setIsVerifyCertOpen(false)}>
                Close
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── MODAL: COURSE ASSESSMENT BUILDER (ADMIN / HR) ─── */}
      {assessmentBuilderCourse && (
        <Dialog
          open={!!assessmentBuilderCourse}
          onOpenChange={(o) => !o && setAssessmentBuilderCourse(null)}
        >
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-base font-bold flex items-center gap-2">
                <ClipboardCheck className="size-5 text-primary" />
                <span>Assessment Builder: {assessmentBuilderCourse.title}</span>
              </DialogTitle>
              <DialogDescription className="text-xs">
                Answer keys are stored securely on the server and strictly stripped from learner assessment responses.
              </DialogDescription>
            </DialogHeader>

            {isLoadingAssessmentEditor ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                Loading course assessment configuration...
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const mappedQuestions: Array<{
                    id: string;
                    prompt: string;
                    options: string[];
                    correctIndex: number;
                    points: number;
                  }> = [];
                  for (let idx = 0; idx < assessmentForm.questions.length; idx += 1) {
                    const q = assessmentForm.questions[idx];
                    const indexedNonEmpty = q.options
                      .map((opt, origIdx) => ({ text: opt.trim(), origIdx }))
                      .filter((entry) => entry.text.length > 0);
                    if (indexedNonEmpty.length < 2) {
                      toast.error(`Question ${idx + 1} needs at least 2 non-empty options.`);
                      return;
                    }
                    const remappedCorrectIdx = indexedNonEmpty.findIndex(
                      (entry) => entry.origIdx === q.correctIndex
                    );
                    if (remappedCorrectIdx < 0) {
                      toast.error(`Select a non-empty correct answer for Question ${idx + 1}.`);
                      return;
                    }
                    mappedQuestions.push({
                      id: q.id || `q-${idx + 1}`,
                      prompt: q.prompt.trim(),
                      options: indexedNonEmpty.map((entry) => entry.text),
                      correctIndex: remappedCorrectIdx,
                      points: Number(q.points) || 1,
                    });
                  }
                  saveAssessmentMut.mutate({
                    courseId: assessmentBuilderCourse.id,
                    payload: {
                      title: assessmentForm.title.trim() || undefined,
                      maxAttempts: Math.max(1, Number(assessmentForm.maxAttempts) || 3),
                      passingScoreOverride: assessmentForm.passingScoreOverride.trim()
                        ? Number(assessmentForm.passingScoreOverride)
                        : null,
                      questions: mappedQuestions,
                    },
                  });
                }}
                className="space-y-4 py-2 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1 sm:col-span-1">
                    <Label className="text-xs font-semibold">Exam Title</Label>
                    <Input
                      value={assessmentForm.title}
                      onChange={(e) => setAssessmentForm({ ...assessmentForm, title: e.target.value })}
                      placeholder="Final Certification Exam"
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Max Attempts *</Label>
                    <Input
                      type="number"
                      min="1"
                      max="20"
                      required
                      value={assessmentForm.maxAttempts}
                      onChange={(e) => setAssessmentForm({ ...assessmentForm, maxAttempts: e.target.value })}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Passing Score Override (%)</Label>
                    <Input
                      type="number"
                      min="1"
                      max="100"
                      placeholder={`Default (${assessmentBuilderCourse.passingScore ?? 80}%)`}
                      value={assessmentForm.passingScoreOverride}
                      onChange={(e) =>
                        setAssessmentForm({ ...assessmentForm, passingScoreOverride: e.target.value })
                      }
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground">
                      Question Bank ({assessmentForm.questions.length})
                    </span>
                    <Button
                      type="button"
                      size="xs"
                      variant="soft"
                      onClick={() =>
                        setAssessmentForm((prev) => ({
                          ...prev,
                          questions: [
                            ...prev.questions,
                            {
                              id: `q-${prev.questions.length + 1}-${Date.now().toString(36).slice(-3)}`,
                              prompt: "",
                              options: ["", "", "", ""],
                              correctIndex: 0,
                              points: 1,
                            },
                          ],
                        }))
                      }
                      className="gap-1"
                    >
                      <Plus className="size-3.5" />
                      <span>Add Question</span>
                    </Button>
                  </div>

                  {assessmentForm.questions.map((q, qIdx) => (
                    <Card key={q.id} className="p-3.5 border border-border/80 rounded-xl space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="soft" className="font-mono text-[10px]">
                          Question {qIdx + 1}
                        </Badge>
                        <div className="flex items-center gap-2">
                          <Label className="text-[11px] text-muted-foreground">Points:</Label>
                          <Input
                            type="number"
                            min="1"
                            step="1"
                            value={q.points}
                            onChange={(e) => {
                              const pts = Math.max(1, Number(e.target.value) || 1);
                              setAssessmentForm((prev) => ({
                                ...prev,
                                questions: prev.questions.map((item, idx) =>
                                  idx === qIdx ? { ...item, points: pts } : item
                                ),
                              }));
                            }}
                            className="h-7 w-16 text-xs font-mono"
                          />
                          {assessmentForm.questions.length > 1 && (
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              aria-label={`Remove question ${qIdx + 1}`}
                              onClick={() =>
                                setAssessmentForm((prev) => ({
                                  ...prev,
                                  questions: prev.questions.filter((_, idx) => idx !== qIdx),
                                }))
                              }
                              className="size-7 text-rose-600 hover:bg-rose-500/10"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold">Prompt *</Label>
                        <Input
                          required
                          placeholder="Enter the assessment question prompt..."
                          value={q.prompt}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAssessmentForm((prev) => ({
                              ...prev,
                              questions: prev.questions.map((item, idx) =>
                                idx === qIdx ? { ...item, prompt: val } : item
                              ),
                            }));
                          }}
                          className="h-8 text-xs"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[11px] font-semibold">
                          Answer Options (select the single correct answer) *
                        </Label>
                        <div className="space-y-1.5">
                          {q.options.map((opt, optIdx) => (
                            <div key={`${q.id}-opt-${optIdx}`} className="flex items-center gap-2">
                              <input
                                type="radio"
                                name={`correct-${q.id}`}
                                checked={q.correctIndex === optIdx}
                                onChange={() =>
                                  setAssessmentForm((prev) => ({
                                    ...prev,
                                    questions: prev.questions.map((item, idx) =>
                                      idx === qIdx ? { ...item, correctIndex: optIdx } : item
                                    ),
                                  }))
                                }
                                aria-label={`Mark option ${optIdx + 1} as correct`}
                                className="accent-primary cursor-pointer"
                              />
                              <Input
                                required={optIdx < 2}
                                placeholder={`Option ${optIdx + 1}`}
                                value={opt}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setAssessmentForm((prev) => ({
                                    ...prev,
                                    questions: prev.questions.map((item, idx) =>
                                      idx === qIdx
                                        ? {
                                          ...item,
                                          options: item.options.map((o, oIdx) =>
                                            oIdx === optIdx ? val : o
                                          ),
                                        }
                                        : item
                                    ),
                                  }));
                                }}
                                className="h-8 text-xs flex-1"
                              />
                              {q.correctIndex === optIdx && (
                                <Badge variant="success" className="text-[10px] shrink-0">
                                  Correct
                                </Badge>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>

                <DialogFooter className="pt-2 border-t">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setAssessmentBuilderCourse(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    variant="primary"
                    disabled={saveAssessmentMut.isPending}
                    className="font-bold"
                  >
                    {saveAssessmentMut.isPending ? "Saving..." : "Save Assessment"}
                  </Button>
                </DialogFooter>
              </form>
            )}
          </DialogContent>
        </Dialog>
      )}

      {/* ─── MODAL: SERVER-GRADED COURSE EXAM RUNNER ─── */}
      {examCourse && (
        <Dialog open={!!examCourse} onOpenChange={(o) => !o && setExamCourse(null)}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-base font-bold flex items-center gap-2">
                <GraduationCap className="size-5 text-primary" />
                <span>{examData?.title || `${examCourse.title} Assessment`}</span>
              </DialogTitle>
              <DialogDescription className="text-xs">
                Pass threshold: {examData?.passingScore ?? examCourse.passingScore ?? 80}% · Max attempts: {examData?.maxAttempts ?? examCourse.maxAttempts ?? 3} · Graded strictly server-side.
              </DialogDescription>
            </DialogHeader>

            {isLoadingExam ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                Loading secure exam questions...
              </div>
            ) : !examData?.configured || !Array.isArray(examData?.questions) || examData.questions.length === 0 ? (
              <Alert variant="ghost-warning" icon={<FileQuestion className="size-4" />}>
                <AlertTitle>No Assessment Configured</AlertTitle>
                <AlertDescription>
                  This course does not yet have an assessment configured.
                </AlertDescription>
              </Alert>
            ) : (
              <div className="space-y-4 py-2 text-xs">
                {examMatchingEnrollments.length === 0 ? (
                  <Alert variant="ghost-warning" icon={<Users className="size-4" />}>
                    <AlertTitle>Enrollment Required</AlertTitle>
                    <AlertDescription className="flex items-center justify-between gap-2">
                      <span>Enroll an employee in this course before submitting an exam attempt.</span>
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => {
                          const cid = examCourse.id;
                          setExamCourse(null);
                          setEnrollForm({ courseId: cid, departmentId: "all", employeeIds: [] });
                          setIsEnrollOpen(true);
                        }}
                      >
                        Enroll Staff
                      </Button>
                    </AlertDescription>
                  </Alert>
                ) : (
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Learner Enrollment *</Label>
                    <Select value={examEnrollmentId} onValueChange={setExamEnrollmentId}>
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Select Enrolled Learner" />
                      </SelectTrigger>
                      <SelectContent>
                        {examMatchingEnrollments.map((enr: any) => (
                          <SelectItem key={enr.id} value={enr.id}>
                            {enr.employee
                              ? `${enr.employee.firstName} ${enr.employee.lastName}`
                              : enr.id}{" "}
                            ({enr.status})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {examError && (
                  <Alert variant="ghost-danger" icon={<ShieldAlert className="size-4 text-rose-600" />}>
                    <AlertTitle>Submission Rejected</AlertTitle>
                    <AlertDescription>{examError}</AlertDescription>
                  </Alert>
                )}

                {examResult && (
                  examResult.passed ? (
                    <Alert
                      variant="ghost-success"
                      icon={<CheckCircle2 className="size-5 text-emerald-600" />}
                    >
                      <AlertTitle>
                        Assessment Passed — {examResult.scorePercent}% ({examResult.earnedPoints}/{examResult.totalPoints} pts)
                      </AlertTitle>
                      <AlertDescription className="space-y-2 pt-1">
                        <p>
                          Enrollment marked completed (100%) and HMAC-signed certificate issued:
                        </p>
                        {examResult.certificateCode && (
                          <div className="flex items-center justify-between gap-2 bg-background/80 p-2 rounded border border-emerald-500/30">
                            <code className="font-mono font-bold text-foreground">
                              {examResult.certificateCode}
                            </code>
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => {
                                const code = examResult.certificateCode;
                                setExamCourse(null);
                                openCertVerifierWithCode(code);
                              }}
                              className="gap-1"
                            >
                              <ShieldCheck className="size-3.5 text-emerald-600" />
                              <span>Verify Now</span>
                            </Button>
                          </div>
                        )}
                      </AlertDescription>
                    </Alert>
                  ) : (
                    <Alert variant="ghost-warning" icon={<ShieldAlert className="size-5 text-amber-600" />}>
                      <AlertTitle>
                        Not Passed — {examResult.scorePercent}% (Required: {examResult.passingScore}%)
                      </AlertTitle>
                      <AlertDescription>
                        Attempt {examResult.attemptNumber} of {examResult.maxAttempts} recorded ({examResult.correctCount}/{examResult.totalQuestions} correct). {examResult.attemptsRemaining} attempt(s) remaining.
                      </AlertDescription>
                    </Alert>
                  )
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!examEnrollmentId) return;
                    submitExamMut.mutate({
                      enrollmentId: examEnrollmentId,
                      answers: examAnswers,
                    });
                  }}
                  className="space-y-3"
                >
                  {examData.questions.map((q: any, idx: number) => (
                    <Card key={q.id} className="p-3.5 border border-border/80 rounded-xl space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold text-foreground">
                          {idx + 1}. {q.prompt}
                        </p>
                        <Badge variant="outline" className="text-[10px] font-mono shrink-0">
                          {q.points} pt{q.points > 1 ? "s" : ""}
                        </Badge>
                      </div>
                      <div className="space-y-1.5">
                        {(q.options || []).map((opt: string, optIdx: number) => (
                          <label
                            key={`${q.id}-${optIdx}`}
                            className={`flex items-center gap-2.5 p-2 rounded-lg border cursor-pointer transition-colors ${examAnswers[q.id] === optIdx
                              ? "border-primary bg-primary/5"
                              : "border-border/70 hover:bg-muted/40"
                              }`}
                          >
                            <input
                              type="radio"
                              name={`exam-q-${q.id}`}
                              checked={examAnswers[q.id] === optIdx}
                              onChange={() =>
                                setExamAnswers((prev) => ({
                                  ...prev,
                                  [q.id]: optIdx,
                                }))
                              }
                              className="accent-primary"
                            />
                            <span className="text-xs text-foreground">{opt}</span>
                          </label>
                        ))}
                      </div>
                    </Card>
                  ))}

                  <DialogFooter className="pt-2 border-t">
                    <Button type="button" size="sm" variant="outline" onClick={() => setExamCourse(null)}>
                      Close
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      variant="primary"
                      disabled={submitExamMut.isPending || !examEnrollmentId}
                      className="font-bold gap-1.5"
                    >
                      <ClipboardCheck className="size-3.5" />
                      <span>{submitExamMut.isPending ? "Grading..." : "Submit Exam for Grading"}</span>
                    </Button>
                  </DialogFooter>
                </form>
              </div>
            )}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

export default TrainingPage;
