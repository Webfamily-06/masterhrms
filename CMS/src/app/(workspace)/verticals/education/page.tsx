'use client';
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard, StatsOverviewGrid } from "@/components/ui/stat-card";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { TimeSelect12h } from "@/components/ui/time-select-12h";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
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
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  GraduationCap,
  Users,
  UserPlus,
  CalendarDays,
  Award,
  BookOpen,
  Calculator,
  Clock,
  ShieldAlert,
  ShieldCheck,
  Lock,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  FileSpreadsheet,
  Loader2,
  School,
  BookMarked,
  RotateCcw,
  Percent,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/system-states/empty-state";

// ─── Domain Types Matching server/src/services/verticals/education-vertical.service.ts ──

interface ClassRoomRecord {
  id: string;
  tenantId: string;
  name: string;
  gradeLevel: string;
  section: string;
  roomNumber: string;
  capacity: number;
  enrolledCount: number;
  availableSeats: number;
  homeroomEmployeeId: string | null;
  branchName: string | null;
  academicYear: string;
  createdAt: string;
}

interface FacultyRecord {
  id: string;
  employeeId: string;
  name: string;
  department: string;
  subjects: string[];
  designation: string | null;
  branchName: string | null;
}

interface SafeAdmissionRecord {
  id: string;
  admissionNumber: string;
  studentName: string;
  guardianName: string;
  guardianEmail: string;
  targetClassId: string;
  targetClassName: string;
  branchName: string | null;
  dateOfBirth: string | null;
  hasHealthNotes: boolean;
  healthNotesMasked: string | null;
  status: "pending" | "approved" | "rejected";
  enrolledStudentId: string | null;
  studentNumber: string | null;
  submittedAt: string;
  approvedAt: string | null;
}

interface SafeStudentRecord {
  id: string;
  studentNumber: string;
  admissionId: string;
  admissionNumber: string;
  studentName: string;
  guardianName: string;
  guardianEmail: string;
  classId: string;
  className: string;
  gradeLevel: string;
  section: string;
  branchName: string | null;
  dateOfBirth: string | null;
  hasHealthNotes: boolean;
  healthNotesMasked: string | null;
  status: "active" | "inactive" | "graduate" | "transferred";
  enrolledAt: string;
  graduatedAt: string | null;
}

interface DecryptedStudentHealthNotes {
  studentId: string;
  studentNumber: string;
  admissionNumber: string;
  healthNotes: string | Record<string, unknown> | null;
  bloodGroup: string | null;
  decryptedAt: string;
}

interface AlumniRecord {
  id: string;
  studentId: string;
  studentNumber: string;
  studentName: string;
  guardianEmail: string;
  graduatedFromClassId: string;
  graduatedFromClassName: string;
  gradeLevel: string;
  graduationYear: number;
  graduatedAt: string;
}

interface TimetablePeriodRecord {
  id: string;
  classId: string;
  className: string;
  roomNumber: string;
  teacherEmployeeId: string;
  teacherName: string | null;
  subjectName: string;
  dayOfWeek: number;
  dayName: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
}

interface TeacherDailyWorkload {
  dayOfWeek: number;
  dayName: string;
  periodCount: number;
  minutes: number;
  hours: number;
}

interface TeacherWorkloadReport {
  teacherEmployeeId: string;
  teacherName: string | null;
  department: string | null;
  periodCount: number;
  totalMinutes: number;
  totalHours: number;
  totalHoursStr: string;
  uniqueClassIds: string[];
  uniqueSubjects: string[];
  dailyBreakdown: TeacherDailyWorkload[];
  periods: TimetablePeriodRecord[];
}

interface ExamScoreRecord {
  id: string;
  studentId: string;
  studentNumber: string;
  termName: string;
  subjectName: string;
  score: number;
  maxScore: number;
  creditHours: number;
  percentage: number;
  percentageStr: string;
  letterGrade: string;
  gradePoints: number;
  recordedAt: string;
}

interface ReportCardSubjectSummary {
  subjectName: string;
  score: number;
  maxScore: number;
  creditHours: number;
  percentage: number;
  percentageStr: string;
  letterGrade: string;
  gradePoints: number;
}

interface ReportCardResult {
  studentId: string;
  studentNumber: string;
  studentName: string;
  classId: string;
  className: string;
  termName: string;
  subjectCount: number;
  totalCredits: number;
  weightedPercentage: number;
  weightedPercentageStr: string;
  gpa: number;
  gpaStr: string;
  gpaScale: 4.0;
  letterGrade: string;
  standing: "Honors" | "Pass" | "Probation";
  subjects: ReportCardSubjectSummary[];
  generatedAt: string;
}

interface ScholarshipRecord {
  id: string;
  studentId: string;
  studentNumber: string;
  studentName: string;
  name: string;
  waiverType: "percentage" | "fixed";
  waiverValue: number;
  waiverValueStr: string;
  academicYear: string;
  status: "active" | "revoked";
  grantedAt: string;
}

interface AppliedScholarshipBreakdown {
  scholarshipId: string;
  name: string;
  waiverType: "percentage" | "fixed";
  waiverValue: number;
  waiverAmount: number;
  waiverAmountStr: string;
}

interface NetTuitionCalculationResult {
  studentId: string;
  studentNumber: string;
  studentName: string;
  academicYear: string | null;
  grossFee: number;
  grossFeeStr: string;
  scholarshipWaiver: number;
  scholarshipWaiverStr: string;
  siblingDiscountPercent: number;
  siblingDiscount: number;
  siblingDiscountStr: string;
  totalDeductions: number;
  totalDeductionsStr: string;
  netTuition: number;
  netTuitionStr: string;
  clampedToZero: boolean;
  appliedScholarships: AppliedScholarshipBreakdown[];
}

interface LibraryBookRecord {
  id: string;
  isbn: string;
  title: string;
  author: string;
  category: string | null;
  totalCopies: number;
  availableCopies: number;
  dailyFineRate: number;
  dailyFineRateStr: string;
}

interface LibraryLoanRecord {
  id: string;
  bookId: string;
  isbn: string;
  bookTitle: string;
  borrowerId: string;
  borrowerName: string;
  checkedOutAt: string;
  dueDate: string;
  returnedAt: string | null;
  status: "checked_out" | "returned";
  overdueDays: number;
  dailyFineRate: number;
  dailyFineRateStr: string;
  fineAmount: number;
  fineAmountStr: string;
}

interface EducationOverviewResult {
  counts: {
    classes: number;
    totalClassCapacity: number;
    faculty: number;
    pendingAdmissions: number;
    approvedAdmissions: number;
    totalAdmissions: number;
    activeStudents: number;
    alumni: number;
    timetablePeriods: number;
    examScoresRecorded: number;
    activeScholarships: number;
    libraryTitles: number;
    libraryTotalCopies: number;
    libraryAvailableCopies: number;
    activeLoans: number;
  };
  utilizationPercent: number;
  totalFinesCollected: number;
  totalFinesCollectedStr: string;
}

const WEEKDAYS = [
  { value: 1, label: "Monday", short: "Mon" },
  { value: 2, label: "Tuesday", short: "Tue" },
  { value: 3, label: "Wednesday", short: "Wed" },
  { value: 4, label: "Thursday", short: "Thu" },
  { value: 5, label: "Friday", short: "Fri" },
  { value: 6, label: "Saturday", short: "Sat" },
] as const;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function extractErrorInfo(err: unknown, fallback: string): {
  message: string;
  status?: number;
  code?: string;
  details?: Record<string, any>;
} {
  if (err instanceof ApiError) {
    return {
      message: err.message || fallback,
      status: err.status,
      code: err.code,
      details: err.details,
    };
  }
  if (err && typeof err === "object") {
    const anyErr = err as any;
    return {
      message: anyErr.message || anyErr.error || fallback,
      status: anyErr.status,
      code: anyErr.code,
      details: anyErr.details,
    };
  }
  return { message: fallback };
}

function formatDate(iso?: string | null): string {
  if (!iso) return "--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });
}

function formatMoney(amount: number | string | null | undefined): string {
  const num = typeof amount === "string" ? Number(amount) : typeof amount === "number" ? amount : 0;
  const safe = Number.isFinite(num) ? num : 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

function getDefaultFutureDateInput(daysAhead: number): string {
  const d = new Date(Date.now() + daysAhead * 86_400_000);
  return d.toISOString().slice(0, 10);
}

// ─── Main Page Component ─────────────────────────────────────────────────────

export default function EducationVerticalPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState("admissions");

  // ── Queries ────────────────────────────────────────────────────────────────

  const {
    data: overviewData,
    isLoading: overviewLoading,
    refetch: refetchOverview,
  } = useQuery({
    queryKey: ["verticals-education-overview"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/education/overview");
      return (res?.data || res || {}) as Partial<EducationOverviewResult>;
    },
  });

  const {
    data: classes = [],
    isLoading: classesLoading,
    refetch: refetchClasses,
  } = useQuery({
    queryKey: ["verticals-education-classes"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/education/classes");
      const raw = res?.data || res || {};
      return (Array.isArray(raw) ? raw : Array.isArray(raw.classes) ? raw.classes : []) as ClassRoomRecord[];
    },
  });

  const {
    data: faculty = [],
    isLoading: facultyLoading,
    refetch: refetchFaculty,
  } = useQuery({
    queryKey: ["verticals-education-faculty"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/education/faculty");
      const raw = res?.data || res || {};
      return (Array.isArray(raw) ? raw : Array.isArray(raw.faculty) ? raw.faculty : []) as FacultyRecord[];
    },
  });

  const {
    data: admissions = [],
    isLoading: admissionsLoading,
    refetch: refetchAdmissions,
  } = useQuery({
    queryKey: ["verticals-education-admissions"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/education/admissions");
      const raw = res?.data || res || {};
      return (Array.isArray(raw) ? raw : Array.isArray(raw.admissions) ? raw.admissions : []) as SafeAdmissionRecord[];
    },
  });

  const {
    data: students = [],
    isLoading: studentsLoading,
    refetch: refetchStudents,
  } = useQuery({
    queryKey: ["verticals-education-students"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/education/students");
      const raw = res?.data || res || {};
      return (Array.isArray(raw) ? raw : Array.isArray(raw.students) ? raw.students : []) as SafeStudentRecord[];
    },
  });

  const {
    data: alumni = [],
    isLoading: alumniLoading,
    refetch: refetchAlumni,
  } = useQuery({
    queryKey: ["verticals-education-alumni"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/education/alumni");
      const raw = res?.data || res || {};
      return (Array.isArray(raw) ? raw : Array.isArray(raw.alumni) ? raw.alumni : []) as AlumniRecord[];
    },
  });

  const {
    data: timetable = [],
    isLoading: timetableLoading,
    refetch: refetchTimetable,
  } = useQuery({
    queryKey: ["verticals-education-timetable"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/education/timetable");
      const raw = res?.data || res || {};
      return (Array.isArray(raw) ? raw : Array.isArray(raw.periods) ? raw.periods : []) as TimetablePeriodRecord[];
    },
  });

  const {
    data: examScores = [],
    isLoading: scoresLoading,
    refetch: refetchScores,
  } = useQuery({
    queryKey: ["verticals-education-scores"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/education/exams/scores");
      const raw = res?.data || res || {};
      return (Array.isArray(raw) ? raw : Array.isArray(raw.scores) ? raw.scores : []) as ExamScoreRecord[];
    },
  });

  const {
    data: scholarships = [],
    isLoading: scholarshipsLoading,
    refetch: refetchScholarships,
  } = useQuery({
    queryKey: ["verticals-education-scholarships"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/education/scholarships");
      const raw = res?.data || res || {};
      return (Array.isArray(raw) ? raw : Array.isArray(raw.scholarships) ? raw.scholarships : []) as ScholarshipRecord[];
    },
  });

  const {
    data: libraryBooks = [],
    isLoading: booksLoading,
    refetch: refetchBooks,
  } = useQuery({
    queryKey: ["verticals-education-library-books"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/education/library/books");
      const raw = res?.data || res || {};
      return (Array.isArray(raw) ? raw : Array.isArray(raw.books) ? raw.books : []) as LibraryBookRecord[];
    },
  });

  const {
    data: libraryLoans = [],
    isLoading: loansLoading,
    refetch: refetchLoans,
  } = useQuery({
    queryKey: ["verticals-education-library-loans"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/education/library/loans");
      const raw = res?.data || res || {};
      return (Array.isArray(raw) ? raw : Array.isArray(raw.loans) ? raw.loans : []) as LibraryLoanRecord[];
    },
  });

  const counts = {
    classes: overviewData?.counts?.classes ?? classes.length,
    totalClassCapacity:
      overviewData?.counts?.totalClassCapacity ??
      classes.reduce((acc, c) => acc + c.capacity, 0),
    faculty: overviewData?.counts?.faculty ?? faculty.length,
    pendingAdmissions:
      overviewData?.counts?.pendingAdmissions ??
      admissions.filter((a) => a.status === "pending").length,
    approvedAdmissions:
      overviewData?.counts?.approvedAdmissions ??
      admissions.filter((a) => a.status === "approved").length,
    activeStudents:
      overviewData?.counts?.activeStudents ??
      students.filter((s) => s.status === "active").length,
    alumni: overviewData?.counts?.alumni ?? alumni.length,
    timetablePeriods: overviewData?.counts?.timetablePeriods ?? timetable.length,
    examScoresRecorded: overviewData?.counts?.examScoresRecorded ?? examScores.length,
    activeScholarships:
      overviewData?.counts?.activeScholarships ??
      scholarships.filter((s) => s.status === "active").length,
    libraryTitles: overviewData?.counts?.libraryTitles ?? libraryBooks.length,
    libraryTotalCopies:
      overviewData?.counts?.libraryTotalCopies ??
      libraryBooks.reduce((acc, b) => acc + b.totalCopies, 0),
    libraryAvailableCopies:
      overviewData?.counts?.libraryAvailableCopies ??
      libraryBooks.reduce((acc, b) => acc + b.availableCopies, 0),
    activeLoans:
      overviewData?.counts?.activeLoans ??
      libraryLoans.filter((l) => l.status === "checked_out").length,
  };

  const utilizationPercent = overviewData?.utilizationPercent ?? 0;
  const totalFinesCollectedStr = overviewData?.totalFinesCollectedStr ?? "0.00";

  const invalidateEducation = () => {
    qc.invalidateQueries({ queryKey: ["verticals-education-overview"] });
    qc.invalidateQueries({ queryKey: ["verticals-education-classes"] });
    qc.invalidateQueries({ queryKey: ["verticals-education-faculty"] });
    qc.invalidateQueries({ queryKey: ["verticals-education-admissions"] });
    qc.invalidateQueries({ queryKey: ["verticals-education-students"] });
    qc.invalidateQueries({ queryKey: ["verticals-education-alumni"] });
    qc.invalidateQueries({ queryKey: ["verticals-education-timetable"] });
    qc.invalidateQueries({ queryKey: ["verticals-education-scores"] });
    qc.invalidateQueries({ queryKey: ["verticals-education-scholarships"] });
    qc.invalidateQueries({ queryKey: ["verticals-education-library-books"] });
    qc.invalidateQueries({ queryKey: ["verticals-education-library-loans"] });
  };

  const handleRefreshAll = () => {
    refetchOverview();
    refetchClasses();
    refetchFaculty();
    refetchAdmissions();
    refetchStudents();
    refetchAlumni();
    refetchTimetable();
    refetchScores();
    refetchScholarships();
    refetchBooks();
    refetchLoans();
    toast.info("Refreshing campus ERP data...");
  };

  // ── Tab 1 State: Classes, Faculty, Admissions, Cohort Promotion & Health Vault ─

  const [classDialogOpen, setClassDialogOpen] = useState(false);
  const [clsName, setClsName] = useState("");
  const [clsGrade, setClsGrade] = useState("Grade 10");
  const [clsSection, setClsSection] = useState("A");
  const [clsRoom, setClsRoom] = useState("RM-201");
  const [clsCapacity, setClsCapacity] = useState("30");
  const [clsAcademicYear, setClsAcademicYear] = useState("2026-2027");
  const [clsBranch, setClsBranch] = useState("Main Campus");
  const [clsHomeroomEmp, setClsHomeroomEmp] = useState("");
  const [classFormError, setClassFormError] = useState<string | null>(null);

  const [facultyDialogOpen, setFacultyDialogOpen] = useState(false);
  const [facEmpId, setFacEmpId] = useState("");
  const [facName, setFacName] = useState("");
  const [facDept, setFacDept] = useState("Mathematics");
  const [facSubjects, setFacSubjects] = useState("Algebra, Calculus");
  const [facDesignation, setFacDesignation] = useState("Senior Lecturer");
  const [facBranch, setFacBranch] = useState("Main Campus");
  const [facultyFormError, setFacultyFormError] = useState<string | null>(null);

  const [admissionDialogOpen, setAdmissionDialogOpen] = useState(false);
  const [admStudentName, setAdmStudentName] = useState("");
  const [admGuardianName, setAdmGuardianName] = useState("");
  const [admGuardianEmail, setAdmGuardianEmail] = useState("");
  const [admTargetClassId, setAdmTargetClassId] = useState("");
  const [admBranch, setAdmBranch] = useState("Main Campus");
  const [admDob, setAdmDob] = useState("");
  const [admBloodGroup, setAdmBloodGroup] = useState("");
  const [admHealthNotes, setAdmHealthNotes] = useState("");
  const [admissionFormError, setAdmissionFormError] = useState<string | null>(null);

  const [enrollGuardError, setEnrollGuardError] = useState<string | null>(null);

  const [promoteDialogOpen, setPromoteDialogOpen] = useState(false);
  const [promoteFromClassId, setPromoteFromClassId] = useState("");
  const [promoteToClassId, setPromoteToClassId] = useState("");
  const [promoteGraduate, setPromoteGraduate] = useState(false);
  const [promoteGradYear, setPromoteGradYear] = useState(String(new Date().getFullYear()));
  const [promoteError, setPromoteError] = useState<string | null>(null);

  const [healthStudentTarget, setHealthStudentTarget] = useState<SafeStudentRecord | null>(null);
  const [decryptedHealth, setDecryptedHealth] = useState<DecryptedStudentHealthNotes | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  const createClassMutation = useMutation({
    mutationFn: async () => {
      setClassFormError(null);
      const res = await api.post<any>("/verticals/education/classes", {
        name: clsName.trim(),
        gradeLevel: clsGrade.trim(),
        section: clsSection.trim(),
        roomNumber: clsRoom.trim(),
        capacity: Number(clsCapacity),
        academicYear: clsAcademicYear.trim(),
        ...(clsBranch.trim() ? { branchName: clsBranch.trim() } : {}),
        ...(clsHomeroomEmp.trim() ? { homeroomEmployeeId: clsHomeroomEmp.trim() } : {}),
      });
      return (res?.data || res || {}) as ClassRoomRecord;
    },
    onSuccess: (created) => {
      toast.success(`Created class ${created.name} (Capacity: ${created.capacity}).`);
      setClassDialogOpen(false);
      setClsName("");
      invalidateEducation();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to create class.");
      setClassFormError(info.message);
      toast.error(info.message);
    },
  });

  const registerFacultyMutation = useMutation({
    mutationFn: async () => {
      setFacultyFormError(null);
      const subjects = facSubjects
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.post<any>("/verticals/education/faculty", {
        employeeId: facEmpId.trim(),
        name: facName.trim(),
        department: facDept.trim(),
        subjects,
        ...(facDesignation.trim() ? { designation: facDesignation.trim() } : {}),
        ...(facBranch.trim() ? { branchName: facBranch.trim() } : {}),
      });
      return (res?.data || res || {}) as FacultyRecord;
    },
    onSuccess: (created) => {
      toast.success(`Registered faculty ${created.name} (HRMS ID ${created.employeeId}).`);
      setFacultyDialogOpen(false);
      setFacEmpId("");
      setFacName("");
      invalidateEducation();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to register faculty.");
      setFacultyFormError(info.message);
      toast.error(info.message);
    },
  });

  const submitAdmissionMutation = useMutation({
    mutationFn: async () => {
      setAdmissionFormError(null);
      const res = await api.post<any>("/verticals/education/admissions", {
        studentName: admStudentName.trim(),
        guardianName: admGuardianName.trim(),
        guardianEmail: admGuardianEmail.trim(),
        targetClassId: admTargetClassId,
        ...(admBranch.trim() ? { branchName: admBranch.trim() } : {}),
        ...(admDob ? { dateOfBirth: admDob } : {}),
        ...(admBloodGroup.trim() ? { bloodGroup: admBloodGroup.trim() } : {}),
        ...(admHealthNotes.trim() ? { healthNotes: admHealthNotes.trim() } : {}),
      });
      return (res?.data || res || {}) as SafeAdmissionRecord;
    },
    onSuccess: (created) => {
      toast.success(`Submitted admission ${created.admissionNumber} for ${created.studentName}.`);
      setAdmissionDialogOpen(false);
      setAdmStudentName("");
      setAdmGuardianName("");
      setAdmGuardianEmail("");
      setAdmBloodGroup("");
      setAdmHealthNotes("");
      invalidateEducation();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to submit admission.");
      setAdmissionFormError(info.message);
      toast.error(info.message);
    },
  });

  const enrollAdmissionMutation = useMutation({
    mutationFn: async (admissionId: string) => {
      setEnrollGuardError(null);
      const res = await api.post<any>(`/verticals/education/admissions/${admissionId}/enroll`, {});
      return res?.data || res || {};
    },
    onSuccess: (result: any) => {
      const stu = result?.student;
      toast.success(
        stu
          ? `Approved & enrolled ${stu.studentName} (${stu.studentNumber}) into ${stu.className}.`
          : "Admission approved and student enrolled."
      );
      invalidateEducation();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to enroll admission.");
      setEnrollGuardError(
        info.code === "CLASS_CAPACITY_FULL"
          ? `HTTP 409 Class Capacity Full: ${info.message}`
          : info.message
      );
      toast.error(info.message);
    },
  });

  const promoteCohortMutation = useMutation({
    mutationFn: async () => {
      setPromoteError(null);
      const res = await api.post<any>("/verticals/education/classes/promote", {
        fromClassId: promoteFromClassId,
        graduateToAlumni: promoteGraduate,
        ...(!promoteGraduate && promoteToClassId ? { toClassId: promoteToClassId } : {}),
        ...(promoteGraduate ? { graduationYear: Number(promoteGradYear) } : {}),
      });
      return res?.data || res || {};
    },
    onSuccess: (result: any) => {
      if (result.mode === "graduate") {
        toast.success(`Graduated ${result.graduatedCount} student(s) to the Alumni Registry.`);
      } else {
        toast.success(`Promoted ${result.promotedCount} student(s) to target cohort.`);
      }
      setPromoteDialogOpen(false);
      setPromoteError(null);
      invalidateEducation();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to promote cohort.");
      setPromoteError(info.message);
      toast.error(info.message);
    },
  });

  const viewHealthNotesMutation = useMutation({
    mutationFn: async (studentId: string) => {
      setHealthError(null);
      const res = await api.get<any>(`/verticals/education/students/${studentId}/health-notes`);
      return (res?.data || res || {}) as DecryptedStudentHealthNotes;
    },
    onSuccess: (data) => {
      setDecryptedHealth(data);
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Unable to decrypt student health notes.");
      setHealthError(info.message);
    },
  });

  // ── Tab 2 State: Clash-Free Timetable & Teacher Workload ───────────────────

  const [ttDayFilter, setTtDayFilter] = useState<string>("all");
  const [ttClassFilter, setTtClassFilter] = useState<string>("all");
  const [periodDialogOpen, setPeriodDialogOpen] = useState(false);
  const [perClassId, setPerClassId] = useState("");
  const [perRoom, setPerRoom] = useState("RM-201");
  const [perTeacherEmpId, setPerTeacherEmpId] = useState("");
  const [perSubject, setPerSubject] = useState("");
  const [perDay, setPerDay] = useState("1");
  const [perStart, setPerStart] = useState("09:00");
  const [perEnd, setPerEnd] = useState("10:00");
  const [periodClashError, setPeriodClashError] = useState<{
    message: string;
    code?: string;
    details?: Record<string, any>;
  } | null>(null);

  const [workloadEmpId, setWorkloadEmpId] = useState("");
  const [workloadReport, setWorkloadReport] = useState<TeacherWorkloadReport | null>(null);
  const [workloadError, setWorkloadError] = useState<string | null>(null);

  const schedulePeriodMutation = useMutation({
    mutationFn: async () => {
      setPeriodClashError(null);
      const res = await api.post<any>("/verticals/education/timetable/periods", {
        classId: perClassId,
        roomNumber: perRoom.trim(),
        teacherEmployeeId: perTeacherEmpId.trim(),
        subjectName: perSubject.trim(),
        dayOfWeek: Number(perDay),
        startTime: perStart,
        endTime: perEnd,
      });
      return (res?.data || res || {}) as TimetablePeriodRecord;
    },
    onSuccess: (period) => {
      toast.success(
        `Scheduled ${period.subjectName} (${period.dayName} ${period.startTime}-${period.endTime}) in Room ${period.roomNumber}.`
      );
      setPeriodDialogOpen(false);
      setPerSubject("");
      setPeriodClashError(null);
      invalidateEducation();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to schedule period.");
      setPeriodClashError({
        message: info.message,
        code: info.code,
        details: info.details,
      });
      toast.error(info.message);
    },
  });

  const teacherWorkloadMutation = useMutation({
    mutationFn: async (employeeId: string) => {
      setWorkloadError(null);
      const res = await api.get<any>(
        `/verticals/education/timetable/teacher/${encodeURIComponent(employeeId.trim())}`
      );
      return (res?.data || res || {}) as TeacherWorkloadReport;
    },
    onSuccess: (report) => {
      setWorkloadReport(report);
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to compute teacher weekly workload.");
      setWorkloadError(info.message);
      setWorkloadReport(null);
      toast.error(info.message);
    },
  });

  const filteredTimetable = useMemo(() => {
    return timetable.filter((p) => {
      if (ttDayFilter !== "all" && String(p.dayOfWeek) !== ttDayFilter) return false;
      if (ttClassFilter !== "all" && p.classId !== ttClassFilter) return false;
      return true;
    });
  }, [timetable, ttDayFilter, ttClassFilter]);

  // ── Tab 3 State: Exams & Credit-Weighted GPA Report Cards ──────────────────

  const [scoreDialogOpen, setScoreDialogOpen] = useState(false);
  const [scStudentId, setScStudentId] = useState("");
  const [scTermName, setScTermName] = useState("Fall 2026");
  const [scSubjectName, setScSubjectName] = useState("");
  const [scScore, setScScore] = useState("92");
  const [scMaxScore, setScMaxScore] = useState("100");
  const [scCredits, setScCredits] = useState("3");
  const [scoreFormError, setScoreFormError] = useState<string | null>(null);

  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [rcStudentId, setRcStudentId] = useState("");
  const [rcTermName, setRcTermName] = useState("Fall 2026");
  const [reportCard, setReportCard] = useState<ReportCardResult | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);

  const recordScoreMutation = useMutation({
    mutationFn: async () => {
      setScoreFormError(null);
      const res = await api.post<any>("/verticals/education/exams/scores", {
        studentId: scStudentId,
        termName: scTermName.trim(),
        subjectName: scSubjectName.trim(),
        score: scScore.trim(),
        maxScore: scMaxScore.trim(),
        creditHours: scCredits.trim(),
      });
      return (res?.data || res || {}) as ExamScoreRecord;
    },
    onSuccess: (rec) => {
      toast.success(
        `Recorded ${rec.subjectName}: ${rec.score}/${rec.maxScore} (${rec.percentageStr}%, Grade ${rec.letterGrade}).`
      );
      setScoreDialogOpen(false);
      setScSubjectName("");
      invalidateEducation();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to record exam score.");
      setScoreFormError(info.message);
      toast.error(info.message);
    },
  });

  const generateReportCardMutation = useMutation({
    mutationFn: async ({ studentId, termName }: { studentId: string; termName: string }) => {
      setReportError(null);
      const res = await api.get<any>(`/verticals/education/students/${studentId}/report-card`, {
        params: { termName: termName.trim() },
      });
      return (res?.data || res || {}) as ReportCardResult;
    },
    onSuccess: (card) => {
      setReportCard(card);
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to generate report card.");
      setReportError(info.message);
      setReportCard(null);
      toast.error(info.message);
    },
  });

  const studentNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of students) map.set(s.id, s.studentName);
    return map;
  }, [students]);

  // ── Tab 4 State: Scholarships & Net Tuition Calculator ─────────────────────

  const [scholarshipDialogOpen, setScholarshipDialogOpen] = useState(false);
  const [schStudentId, setSchStudentId] = useState("");
  const [schName, setSchName] = useState("");
  const [schType, setSchType] = useState<"percentage" | "fixed">("percentage");
  const [schValue, setSchValue] = useState("25");
  const [schYear, setSchYear] = useState("2026-2027");
  const [scholarshipFormError, setScholarshipFormError] = useState<string | null>(null);

  const [calcStudentId, setCalcStudentId] = useState("");
  const [calcGrossFee, setCalcGrossFee] = useState("5000.00");
  const [calcSiblingPct, setCalcSiblingPct] = useState("10");
  const [calcYear, setCalcYear] = useState("2026-2027");
  const [tuitionResult, setTuitionResult] = useState<NetTuitionCalculationResult | null>(null);
  const [tuitionError, setTuitionError] = useState<string | null>(null);

  const grantScholarshipMutation = useMutation({
    mutationFn: async () => {
      setScholarshipFormError(null);
      const res = await api.post<any>("/verticals/education/scholarships", {
        studentId: schStudentId,
        name: schName.trim(),
        waiverType: schType,
        waiverValue: schValue.trim(),
        academicYear: schYear.trim(),
      });
      return (res?.data || res || {}) as ScholarshipRecord;
    },
    onSuccess: (created) => {
      toast.success(`Granted "${created.name}" to ${created.studentName}.`);
      setScholarshipDialogOpen(false);
      setSchName("");
      invalidateEducation();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to grant scholarship.");
      setScholarshipFormError(info.message);
      toast.error(info.message);
    },
  });

  const calculateTuitionMutation = useMutation({
    mutationFn: async () => {
      setTuitionError(null);
      const res = await api.post<any>("/verticals/education/fees/calculate", {
        studentId: calcStudentId,
        grossFee: calcGrossFee.trim(),
        ...(calcSiblingPct.trim() !== "" ? { siblingDiscountPercent: calcSiblingPct.trim() } : {}),
        ...(calcYear.trim() ? { academicYear: calcYear.trim() } : {}),
      });
      return (res?.data || res || {}) as NetTuitionCalculationResult;
    },
    onSuccess: (result) => {
      setTuitionResult(result);
      toast.success(`Calculated Net Tuition: ${formatMoney(result.netTuitionStr)}.`);
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to calculate net tuition.");
      setTuitionError(info.message);
      setTuitionResult(null);
      toast.error(info.message);
    },
  });

  // ── Tab 5 State: Campus Library Circulation ────────────────────────────────

  const [bookDialogOpen, setBookDialogOpen] = useState(false);
  const [bkIsbn, setBkIsbn] = useState("");
  const [bkTitle, setBkTitle] = useState("");
  const [bkAuthor, setBkAuthor] = useState("");
  const [bkCategory, setBkCategory] = useState("Computer Science");
  const [bkCopies, setBkCopies] = useState("3");
  const [bkFineRate, setBkFineRate] = useState("1.50");
  const [bookFormError, setBookFormError] = useState<string | null>(null);

  const [checkoutDialogOpen, setCheckoutDialogOpen] = useState(false);
  const [coBookId, setCoBookId] = useState("");
  const [coBorrowerId, setCoBorrowerId] = useState("");
  const [coBorrowerName, setCoBorrowerName] = useState("");
  const [coDueDate, setCoDueDate] = useState(getDefaultFutureDateInput(14));
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const [returnTargetLoan, setReturnTargetLoan] = useState<LibraryLoanRecord | null>(null);
  const [returnDateInput, setReturnDateInput] = useState(getDefaultFutureDateInput(0));
  const [lastReturnedLoan, setLastReturnedLoan] = useState<LibraryLoanRecord | null>(null);

  const addBookMutation = useMutation({
    mutationFn: async () => {
      setBookFormError(null);
      const res = await api.post<any>("/verticals/education/library/books", {
        isbn: bkIsbn.trim(),
        title: bkTitle.trim(),
        author: bkAuthor.trim(),
        totalCopies: Number(bkCopies),
        dailyFineRate: bkFineRate.trim(),
        ...(bkCategory.trim() ? { category: bkCategory.trim() } : {}),
      });
      return (res?.data || res || {}) as LibraryBookRecord;
    },
    onSuccess: (book) => {
      toast.success(`Added "${book.title}" (ISBN ${book.isbn}, ${book.totalCopies} copies).`);
      setBookDialogOpen(false);
      setBkIsbn("");
      setBkTitle("");
      setBkAuthor("");
      invalidateEducation();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to add library book.");
      setBookFormError(info.message);
      toast.error(info.message);
    },
  });

  const checkoutBookMutation = useMutation({
    mutationFn: async () => {
      setCheckoutError(null);
      const isoDue = coDueDate.includes("T") ? coDueDate : `${coDueDate}T23:59:59.000Z`;
      const res = await api.post<any>("/verticals/education/library/checkout", {
        bookId: coBookId,
        borrowerId: coBorrowerId.trim(),
        borrowerName: coBorrowerName.trim(),
        dueDate: isoDue,
      });
      return (res?.data || res || {}) as LibraryLoanRecord;
    },
    onSuccess: (loan) => {
      toast.success(`Checked out "${loan.bookTitle}" to ${loan.borrowerName} (Due ${formatDate(loan.dueDate)}).`);
      setCheckoutDialogOpen(false);
      setCoBorrowerId("");
      setCoBorrowerName("");
      setCheckoutError(null);
      invalidateEducation();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Book checkout failed.");
      setCheckoutError(info.message);
      toast.error(info.message);
    },
  });

  const returnBookMutation = useMutation({
    mutationFn: async ({ loanId, returnedAt }: { loanId: string; returnedAt?: string }) => {
      const isoReturn = returnedAt
        ? returnedAt.includes("T")
          ? returnedAt
          : `${returnedAt}T12:00:00.000Z`
        : undefined;
      const res = await api.post<any>(`/verticals/education/library/loans/${loanId}/return`, {
        ...(isoReturn ? { returnedAt: isoReturn } : {}),
      });
      return (res?.data || res || {}) as { loan: LibraryLoanRecord; book: LibraryBookRecord };
    },
    onSuccess: (result) => {
      const loan = result?.loan;
      if (loan) {
        setLastReturnedLoan(loan);
        if (loan.overdueDays > 0) {
          toast.warning(
            `Returned "${loan.bookTitle}" (${loan.overdueDays} day(s) overdue). Automatic fine: ${formatMoney(loan.fineAmountStr)}.`
          );
        } else {
          toast.success(`Returned "${loan.bookTitle}" on time (₹0.00 fine).`);
        }
      } else {
        toast.success("Book returned to campus library inventory.");
      }
      setReturnTargetLoan(null);
      invalidateEducation();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to process book return.");
      toast.error(info.message);
    },
  });

  const scrollTabIntoView = (el: HTMLElement | null) => {
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="School & Institute Suite"
        description="Unified campus ERP anchored to Master HRMS faculty: capacity-enforced admissions & cohort promotions, FERPA-encrypted student health vault, clash-free Mon-Sat timetables, credit-weighted 4.0 GPA report cards, scholarships & net tuition engine, and library circulation."
        icon={GraduationCap}
        badge={
          <Badge variant="soft" className="text-[11px] font-mono">
            7B Education ERP
          </Badge>
        }
        actions={
          <>
            <Button type="button" size="sm" variant="outline" onClick={handleRefreshAll}>
              <RefreshCw className="size-3.5" /> Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setClassFormError(null);
                setClassDialogOpen(true);
              }}
            >
              <School className="size-3.5 text-primary" /> Create Class
            </Button>
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={() => {
                setAdmissionFormError(null);
                setAdmissionDialogOpen(true);
              }}
            >
              <UserPlus className="size-3.5" /> New Admission
            </Button>
          </>
        }
      />

      {/* 4 Campus KPI StatCards */}
      <StatsOverviewGrid columns={4}>
        <StatCard
          title="Active Students"
          value={counts.activeStudents}
          icon={GraduationCap}
          variant="primary"
          isLoading={overviewLoading || studentsLoading}
          description={`${counts.classes} classes · ${utilizationPercent}% of ${counts.totalClassCapacity} seats`}
        />
        <StatCard
          title="Admissions & Alumni"
          value={`${counts.pendingAdmissions} Pending`}
          icon={UserPlus}
          variant="warning"
          isLoading={overviewLoading || admissionsLoading}
          description={`${counts.approvedAdmissions} enrolled · ${counts.alumni} alumni · ${counts.faculty} faculty`}
        />
        <StatCard
          title="Timetable & Exams"
          value={`${counts.timetablePeriods} Periods`}
          icon={CalendarDays}
          variant="info"
          isLoading={overviewLoading || timetableLoading}
          description={`${counts.examScoresRecorded} exam scores · ${counts.activeScholarships} scholarships`}
        />
        <StatCard
          title="Library Circulation"
          value={`${counts.libraryAvailableCopies} / ${counts.libraryTotalCopies}`}
          icon={BookOpen}
          variant="success"
          isLoading={overviewLoading || booksLoading}
          description={`${counts.activeLoans} active loans · ${formatMoney(totalFinesCollectedStr)} fines`}
        />
      </StatsOverviewGrid>

      {/* Main 5-Tab Workspace */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList
          aria-label="Education ERP campus sections"
          className="flex w-full justify-start flex-nowrap overflow-x-auto h-auto p-1 gap-1 [scroll-snap-type:inline_proximity]"
        >
          <TabsTrigger
            value="admissions"
            onClick={(e) => scrollTabIntoView(e.currentTarget)}
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent [scroll-snap-align:start] data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Users className="size-3.5" />
            <span>Admissions & Students</span>
            <Badge variant="soft" className="text-[10px] px-1.5 py-0">
              {students.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="timetable"
            onClick={(e) => scrollTabIntoView(e.currentTarget)}
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent [scroll-snap-align:start] data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <CalendarDays className="size-3.5" />
            <span>Clash-Free Timetable</span>
            <Badge variant="info" className="text-[10px] px-1.5 py-0">
              {timetable.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="exams"
            onClick={(e) => scrollTabIntoView(e.currentTarget)}
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent [scroll-snap-align:start] data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <FileSpreadsheet className="size-3.5" />
            <span>Exams & Report Cards</span>
            <Badge variant="purple" className="text-[10px] px-1.5 py-0">
              {examScores.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="scholarships"
            onClick={(e) => scrollTabIntoView(e.currentTarget)}
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent [scroll-snap-align:start] data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Award className="size-3.5" />
            <span>Scholarships & Tuition</span>
            <Badge variant="warning" className="text-[10px] px-1.5 py-0">
              {scholarships.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="library"
            onClick={(e) => scrollTabIntoView(e.currentTarget)}
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent [scroll-snap-align:start] data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <BookOpen className="size-3.5" />
            <span>Campus Library</span>
            <Badge variant="success" className="text-[10px] px-1.5 py-0">
              {libraryBooks.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        {/* ═══════════════════════════════════════════════════════════════════
            TAB 1: ADMISSIONS & STUDENTS + COHORT PROMOTION
           ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="admissions" className="space-y-6">
          {enrollGuardError && (
            <Alert
              variant="ghost-danger"
              icon={<ShieldAlert className="size-4" />}
              onDismiss={() => setEnrollGuardError(null)}
            >
              <AlertTitle>Enrollment Capacity Guard Triggered</AlertTitle>
              <AlertDescription>{enrollGuardError}</AlertDescription>
            </Alert>
          )}

          {/* Classroom Capacity Meters */}
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <School className="size-4 text-primary" />
                  Academic Classes & Live Seat Capacity
                </CardTitle>
                <CardDescription>
                  Enrollment and cohort promotion automatically enforce classroom capacity ceilings (HTTP 409 CLASS_CAPACITY_FULL).
                </CardDescription>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setFacultyFormError(null);
                    setFacultyDialogOpen(true);
                  }}
                >
                  <UserCheck className="size-3.5" /> Register HRMS Faculty
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setPromoteError(null);
                    setPromoteDialogOpen(true);
                  }}
                >
                  <ArrowUpRight className="size-3.5 text-primary" /> Promote Cohort
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setClassFormError(null);
                    setClassDialogOpen(true);
                  }}
                >
                  <Plus className="size-3.5" /> Create Class
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {classesLoading ? (
                <div className="py-8 text-center text-muted-foreground">
                  <Loader2 className="size-4 animate-spin inline mr-2" />
                  Loading classrooms...
                </div>
              ) : classes.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground border border-dashed border-border rounded-xl">
                  No classrooms configured yet. Create a class first to open student admissions.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {classes.map((cls) => {
                    const pct = cls.capacity > 0 ? Math.min(100, Math.round((cls.enrolledCount / cls.capacity) * 100)) : 0;
                    const isFull = cls.availableSeats <= 0;
                    return (
                      <div
                        key={cls.id}
                        className="rounded-xl border border-border/80 bg-card p-4 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold text-sm text-foreground">{cls.name}</div>
                            <div className="text-xs text-muted-foreground">
                              {cls.gradeLevel} · Section {cls.section} · Room {cls.roomNumber}
                            </div>
                          </div>
                          <Badge variant={isFull ? "destructive" : pct >= 80 ? "warning" : "success"}>
                            {isFull ? "Full" : `${cls.availableSeats} open`}
                          </Badge>
                        </div>
                        <Progress value={pct} aria-label={`${cls.name} capacity utilization`} />
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span className="tabular-nums">
                            {cls.enrolledCount} / {cls.capacity} seats ({pct}%)
                          </span>
                          <span className="font-mono">{cls.academicYear}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Admissions Queue */}
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <UserPlus className="size-4 text-primary" />
                  Admissions Pipeline (ADM Registry)
                </CardTitle>
                <CardDescription>
                  Submit applicant forms with optional FERPA Vault-encrypted health notes and approve/enroll directly into target classes.
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => {
                  setAdmissionFormError(null);
                  setAdmissionDialogOpen(true);
                }}
              >
                <Plus className="size-3.5" /> Submit Admission
              </Button>
            </CardHeader>
            <CardContent>
              <div
                tabIndex={0}
                role="region"
                aria-label="Student admissions table"
                className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-sm border-separate border-spacing-0">
                  <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Admission #
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Applicant & Guardian
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Target Class
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Status & Health Vault
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {admissionsLoading ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-muted-foreground">
                          <Loader2 className="size-4 animate-spin inline mr-2" />
                          Loading admissions...
                        </td>
                      </tr>
                    ) : admissions.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No admissions submitted yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      admissions.map((adm) => (
                        <tr key={adm.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 text-left font-mono text-xs font-semibold text-primary">
                            {adm.admissionNumber}
                          </th>
                          <td className="p-3">
                            <div className="font-medium text-foreground">{adm.studentName}</div>
                            <div className="text-xs text-muted-foreground">
                              {adm.guardianName} ({adm.guardianEmail})
                            </div>
                          </td>
                          <td className="p-3">
                            <div>{adm.targetClassName}</div>
                            {adm.branchName && (
                              <div className="text-xs text-muted-foreground">{adm.branchName}</div>
                            )}
                          </td>
                          <td className="p-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <Badge
                                variant={
                                  adm.status === "approved"
                                    ? "success"
                                    : adm.status === "rejected"
                                      ? "destructive"
                                      : "warning"
                                }
                              >
                                {adm.status}
                              </Badge>
                              {adm.hasHealthNotes && (
                                <Badge variant="soft" className="gap-1 text-[10px]">
                                  <Lock className="size-2.5" /> FERPA Encrypted
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="p-3 text-right">
                            {adm.status === "pending" ? (
                              <Button
                                type="button"
                                size="xs"
                                variant="success"
                                disabled={enrollAdmissionMutation.isPending}
                                onClick={() => enrollAdmissionMutation.mutate(adm.id)}
                              >
                                <CheckCircle2 className="size-3" /> Approve & Enroll
                              </Button>
                            ) : (
                              <span className="font-mono text-xs text-muted-foreground">
                                {adm.studentNumber || "--"}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Enrolled Students & Alumni Registry */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <GraduationCap className="size-4 text-primary" />
                  Enrolled Students Roster
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Enrolled students roster"
                  className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <table className="w-full text-sm border-separate border-spacing-0">
                    <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                      <tr>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                          Student #
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                          Student
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                          Class
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                          Status
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80">
                          FERPA Vault
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {studentsLoading ? (
                        <tr>
                          <td colSpan={5} className="p-6 text-center text-muted-foreground">
                            <Loader2 className="size-4 animate-spin inline mr-2" />
                            Loading students...
                          </td>
                        </tr>
                      ) : students.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No enrolled students yet" description="Approve a pending admission above to enroll students." className="my-0 border-0 rounded-none bg-transparent" /></td>
                        </tr>
                      ) : (
                        students.map((stu) => (
                          <tr key={stu.id} className="hover:bg-muted/40 transition-colors">
                            <th scope="row" className="p-3 text-left font-mono text-xs font-semibold text-primary">
                              {stu.studentNumber}
                            </th>
                            <td className="p-3">
                              <div className="font-medium">{stu.studentName}</div>
                              <div className="text-xs text-muted-foreground">{stu.guardianEmail}</div>
                            </td>
                            <td className="p-3 text-xs">
                              <div>{stu.className}</div>
                              <div className="text-muted-foreground">
                                {stu.gradeLevel} · Sec {stu.section}
                              </div>
                            </td>
                            <td className="p-3">
                              <Badge
                                variant={
                                  stu.status === "active"
                                    ? "success"
                                    : stu.status === "graduate"
                                      ? "purple"
                                      : "secondary"
                                }
                              >
                                {stu.status}
                              </Badge>
                            </td>
                            <td className="p-3 text-right">
                              {stu.hasHealthNotes ? (
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="soft"
                                  onClick={() => {
                                    setHealthStudentTarget(stu);
                                    setDecryptedHealth(null);
                                    setHealthError(null);
                                    viewHealthNotesMutation.mutate(stu.id);
                                  }}
                                >
                                  <Lock className="size-3" /> View Health
                                </Button>
                              ) : (
                                <span className="text-xs text-muted-foreground">None</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Award className="size-4 text-purple-600" />
                  Alumni Registry ({alumni.length})
                </CardTitle>
                <CardDescription>Graduated cohorts archived from academic promotions.</CardDescription>
              </CardHeader>
              <CardContent>
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Alumni registry table"
                  className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <table className="w-full text-xs border-separate border-spacing-0">
                    <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                      <tr>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left font-semibold border-b border-border/80">
                          Graduate
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right font-semibold border-b border-border/80">
                          Class / Year
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {alumniLoading ? (
                        <tr>
                          <td colSpan={2} className="p-4 text-center text-muted-foreground">
                            Loading alumni...
                          </td>
                        </tr>
                      ) : alumni.length === 0 ? (
                        <tr>
                          <td colSpan={2} className="p-6 text-center text-muted-foreground"><EmptyState compact title="No graduated alumni yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                        </tr>
                      ) : (
                        alumni.map((alu) => (
                          <tr key={alu.id} className="hover:bg-muted/40 transition-colors">
                            <th scope="row" className="p-2.5 text-left font-medium">
                              <div>{alu.studentName}</div>
                              <div className="font-mono text-[11px] text-muted-foreground font-normal">
                                {alu.studentNumber}
                              </div>
                            </th>
                            <td className="p-2.5 text-right">
                              <div>{alu.graduatedFromClassName}</div>
                              <Badge variant="purple" className="mt-0.5 text-[10px]">
                                Class of {alu.graduationYear}
                              </Badge>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════
            TAB 2: CLASH-FREE TIMETABLE & TEACHER WORKLOAD
           ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="timetable" className="space-y-6">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CalendarDays className="size-4 text-primary" />
                  Mon-Sat Clash-Free Schedule Matrix
                </CardTitle>
                <CardDescription>
                  Every period validates teacher, room, and class interval overlap in real time (HTTP 409 TIMETABLE_CLASH).
                </CardDescription>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Select value={ttDayFilter} onValueChange={setTtDayFilter}>
                  <SelectTrigger className="w-36 h-8 text-xs">
                    <SelectValue placeholder="All Days" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Days (Mon-Sat)</SelectItem>
                    {WEEKDAYS.map((d) => (
                      <SelectItem key={d.value} value={String(d.value)}>
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={ttClassFilter} onValueChange={setTtClassFilter}>
                  <SelectTrigger className="w-40 h-8 text-xs">
                    <SelectValue placeholder="All Classes" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Classes</SelectItem>
                    {classes.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setPeriodClashError(null);
                    setPeriodDialogOpen(true);
                  }}
                >
                  <Plus className="size-3.5" /> Schedule Period
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div
                tabIndex={0}
                role="region"
                aria-label="Monday through Saturday class timetable"
                className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-sm border-separate border-spacing-0">
                  <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Day
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Time Slot
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Subject & Class
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Room
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Teacher (HRMS ID)
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80">
                        Duration
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {timetableLoading ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-muted-foreground">
                          <Loader2 className="size-4 animate-spin inline mr-2" />
                          Loading timetable...
                        </td>
                      </tr>
                    ) : filteredTimetable.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No periods scheduled for the selected filters" description="Click Schedule Period to assign slots." className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      filteredTimetable.map((p) => (
                        <tr key={p.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 text-left font-semibold">
                            <Badge variant="soft">{p.dayName}</Badge>
                          </th>
                          <td className="p-3 font-mono text-xs whitespace-nowrap">
                            {p.startTime} - {p.endTime}
                          </td>
                          <td className="p-3">
                            <div className="font-medium">{p.subjectName}</div>
                            <div className="text-xs text-muted-foreground">{p.className}</div>
                          </td>
                          <td className="p-3 font-mono text-xs">{p.roomNumber}</td>
                          <td className="p-3">
                            <div>{p.teacherName || "HRMS Instructor"}</div>
                            <div className="text-xs font-mono text-muted-foreground">
                              {p.teacherEmployeeId}
                            </div>
                          </td>
                          <td className="p-3 text-right tabular-nums text-xs text-muted-foreground">
                            {p.durationMinutes} min
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Teacher Weekly Workload Lookup */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="size-4 text-primary" />
                Teacher Weekly Instructional Workload Lookup
              </CardTitle>
              <CardDescription>
                Compute Decimal.js weekly teaching hours and Mon-Sat distribution for any HRMS faculty employee ID.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-end gap-3 flex-wrap">
                <div className="space-y-1.5 min-w-[220px] flex-1 max-w-sm">
                  <Label htmlFor="wl-emp">Faculty HRMS Employee ID</Label>
                  {faculty.length > 0 ? (
                    <Select
                      value={workloadEmpId}
                      onValueChange={(val) => {
                        setWorkloadEmpId(val);
                        teacherWorkloadMutation.mutate(val);
                      }}
                    >
                      <SelectTrigger id="wl-emp">
                        <SelectValue placeholder="Choose registered faculty..." />
                      </SelectTrigger>
                      <SelectContent>
                        {faculty.map((f) => (
                          <SelectItem key={f.id} value={f.employeeId}>
                            {f.name} ({f.employeeId} · {f.department})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      id="wl-emp"
                      placeholder="EMP-TCH-101"
                      value={workloadEmpId}
                      onChange={(e) => setWorkloadEmpId(e.target.value)}
                    />
                  )}
                </div>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={teacherWorkloadMutation.isPending || !workloadEmpId.trim()}
                  onClick={() => teacherWorkloadMutation.mutate(workloadEmpId)}
                >
                  {teacherWorkloadMutation.isPending ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Clock className="size-3.5" />
                  )}
                  Analyze Workload
                </Button>
              </div>

              {workloadError && (
                <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                  <AlertTitle>Lookup Failed</AlertTitle>
                  <AlertDescription>{workloadError}</AlertDescription>
                </Alert>
              )}

              {workloadReport && (
                <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <div className="font-semibold text-sm">
                        {workloadReport.teacherName || workloadReport.teacherEmployeeId}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        HRMS ID: <span className="font-mono">{workloadReport.teacherEmployeeId}</span>
                        {workloadReport.department ? ` · ${workloadReport.department}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="info">{workloadReport.periodCount} periods/wk</Badge>
                      <Badge variant="success" className="font-mono">
                        {workloadReport.totalHoursStr} hrs/wk
                      </Badge>
                    </div>
                  </div>

                  {workloadReport.dailyBreakdown.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                      {workloadReport.dailyBreakdown.map((day) => (
                        <div
                          key={day.dayOfWeek}
                          className="rounded-lg border border-border/70 bg-background p-2.5 text-xs"
                        >
                          <div className="font-semibold text-foreground">{day.dayName}</div>
                          <div className="text-muted-foreground mt-0.5">
                            {day.periodCount} period(s) · {day.hours}h
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      No timetable periods assigned to this faculty member yet.
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════
            TAB 3: EXAMS & REPORT CARDS
           ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="exams" className="space-y-6">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileSpreadsheet className="size-4 text-primary" />
                  Exam Scores & Credit-Weighted 4.0 GPA Engine
                </CardTitle>
                <CardDescription>
                  Record term subject grades with credit hours and generate exact Decimal.js 4.0-scale GPA report cards.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setReportError(null);
                    setReportCard(null);
                    setReportDialogOpen(true);
                  }}
                >
                  <Award className="size-3.5 text-primary" /> Generate Report Card
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setScoreFormError(null);
                    setScoreDialogOpen(true);
                  }}
                >
                  <Plus className="size-3.5" /> Record Exam Score
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div
                tabIndex={0}
                role="region"
                aria-label="Recorded exam scores table"
                className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-sm border-separate border-spacing-0">
                  <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Student
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Term & Subject
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80">
                        Score
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80">
                        Credits
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Grade & Points
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80">
                        Report Card
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {scoresLoading ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-muted-foreground">
                          <Loader2 className="size-4 animate-spin inline mr-2" />
                          Loading exam scores...
                        </td>
                      </tr>
                    ) : examScores.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No exam scores recorded yet" description="Click Record Exam Score to log student grades." className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      examScores.map((sc) => (
                        <tr key={sc.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 text-left font-medium">
                            <div>{studentNameMap.get(sc.studentId) || sc.studentNumber}</div>
                            <div className="text-xs font-mono text-muted-foreground font-normal">
                              {sc.studentNumber}
                            </div>
                          </th>
                          <td className="p-3">
                            <div className="font-medium">{sc.subjectName}</div>
                            <div className="text-xs text-muted-foreground">{sc.termName}</div>
                          </td>
                          <td className="p-3 text-right tabular-nums">
                            {sc.score} / {sc.maxScore}
                            <div className="text-xs text-muted-foreground">{sc.percentageStr}%</div>
                          </td>
                          <td className="p-3 text-right tabular-nums">{sc.creditHours}</td>
                          <td className="p-3">
                            <Badge
                              variant={
                                sc.gradePoints >= 3.5
                                  ? "success"
                                  : sc.gradePoints >= 2.0
                                    ? "info"
                                    : "destructive"
                              }
                            >
                              {sc.letterGrade} ({sc.gradePoints.toFixed(1)})
                            </Badge>
                          </td>
                          <td className="p-3 text-right">
                            <Button
                              type="button"
                              size="xs"
                              variant="soft"
                              onClick={() => {
                                setRcStudentId(sc.studentId);
                                setRcTermName(sc.termName);
                                setReportCard(null);
                                setReportError(null);
                                setReportDialogOpen(true);
                                generateReportCardMutation.mutate({
                                  studentId: sc.studentId,
                                  termName: sc.termName,
                                });
                              }}
                            >
                              <Award className="size-3" /> GPA Card
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════
            TAB 4: SCHOLARSHIPS & TUITION
           ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="scholarships" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* Granted Scholarships Table */}
            <Card className="lg:col-span-3">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Award className="size-4 text-primary" />
                    Granted Scholarships & Fee Waivers
                  </CardTitle>
                  <CardDescription>
                    Percentage or fixed tuition waivers applied automatically during fee calculation.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setScholarshipFormError(null);
                    setScholarshipDialogOpen(true);
                  }}
                >
                  <Plus className="size-3.5" /> Grant Scholarship
                </Button>
              </CardHeader>
              <CardContent>
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Granted scholarships table"
                  className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <table className="w-full text-sm border-separate border-spacing-0">
                    <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                      <tr>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                          Student
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                          Award Name
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                          Waiver
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                          Year
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {scholarshipsLoading ? (
                        <tr>
                          <td colSpan={4} className="p-6 text-center text-muted-foreground">
                            <Loader2 className="size-4 animate-spin inline mr-2" />
                            Loading scholarships...
                          </td>
                        </tr>
                      ) : scholarships.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No scholarships granted yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                        </tr>
                      ) : (
                        scholarships.map((sch) => (
                          <tr key={sch.id} className="hover:bg-muted/40 transition-colors">
                            <th scope="row" className="p-3 text-left font-medium">
                              <div>{sch.studentName}</div>
                              <div className="text-xs font-mono text-muted-foreground font-normal">
                                {sch.studentNumber}
                              </div>
                            </th>
                            <td className="p-3 font-medium">{sch.name}</td>
                            <td className="p-3">
                              <Badge variant="success" className="font-mono">
                                {sch.waiverType === "percentage"
                                  ? `${sch.waiverValueStr}%`
                                  : formatMoney(sch.waiverValueStr)}
                              </Badge>
                            </td>
                            <td className="p-3 font-mono text-xs text-muted-foreground">
                              {sch.academicYear}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            {/* Interactive Net Tuition Calculator */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Calculator className="size-4 text-primary" />
                  Net Tuition Calculator
                </CardTitle>
                <CardDescription>
                  Decimal.js fee computation combining student scholarships and sibling discounts (clamped &gt;= ₹0.00).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form
                  className="space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    calculateTuitionMutation.mutate();
                  }}
                >
                  <div className="space-y-1.5">
                    <Label>Student *</Label>
                    <Select value={calcStudentId} onValueChange={setCalcStudentId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select student" />
                      </SelectTrigger>
                      <SelectContent>
                        {students.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.studentNumber} — {s.studentName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="calc-gross">Gross Tuition *</Label>
                      <Input
                        id="calc-gross"
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={calcGrossFee}
                        onChange={(e) => setCalcGrossFee(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="calc-sib">Sibling Discount (%)</Label>
                      <Input
                        id="calc-sib"
                        type="number"
                        step="0.5"
                        min="0"
                        max="100"
                        value={calcSiblingPct}
                        onChange={(e) => setCalcSiblingPct(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="calc-year">Academic Year Filter (Optional)</Label>
                    <Input
                      id="calc-year"
                      placeholder="2026-2027"
                      value={calcYear}
                      onChange={(e) => setCalcYear(e.target.value)}
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="primary"
                    className="w-full"
                    disabled={calculateTuitionMutation.isPending || !calcStudentId}
                  >
                    {calculateTuitionMutation.isPending ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Percent className="size-4" />
                    )}
                    Calculate Net Tuition
                  </Button>
                </form>

                {tuitionError && (
                  <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                    <AlertTitle>Calculation Failed</AlertTitle>
                    <AlertDescription>{tuitionError}</AlertDescription>
                  </Alert>
                )}

                {tuitionResult && (
                  <div className="rounded-xl border border-primary/25 bg-primary/5 p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-foreground">{tuitionResult.studentName}</span>
                      {tuitionResult.clampedToZero && (
                        <Badge variant="info">Clamped to ₹0.00</Badge>
                      )}
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Gross Tuition</span>
                      <span className="tabular-nums font-medium">{formatMoney(tuitionResult.grossFeeStr)}</span>
                    </div>
                    <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                      <span>Scholarships ({tuitionResult.appliedScholarships.length})</span>
                      <span className="tabular-nums">-{formatMoney(tuitionResult.scholarshipWaiverStr)}</span>
                    </div>
                    <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                      <span>Sibling Discount ({tuitionResult.siblingDiscountPercent}%)</span>
                      <span className="tabular-nums">-{formatMoney(tuitionResult.siblingDiscountStr)}</span>
                    </div>
                    {tuitionResult.appliedScholarships.length > 0 && (
                      <div className="pt-1 border-t border-border/60 space-y-1">
                        {tuitionResult.appliedScholarships.map((as) => (
                          <div key={as.scholarshipId} className="flex justify-between text-[11px] text-muted-foreground">
                            <span>{as.name}</span>
                            <span className="tabular-nums">-{formatMoney(as.waiverAmountStr)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex justify-between items-center border-t border-border/80 pt-2 text-sm font-bold text-foreground">
                      <span>Net Payable Tuition</span>
                      <span className="text-primary tabular-nums text-base">
                        {formatMoney(tuitionResult.netTuitionStr)}
                      </span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════
            TAB 5: CAMPUS LIBRARY CIRCULATION
           ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="library" className="space-y-6">
          {lastReturnedLoan && (
            <Alert
              variant={lastReturnedLoan.overdueDays > 0 ? "ghost-warning" : "ghost-success"}
              icon={<BookMarked className="size-4" />}
              onDismiss={() => setLastReturnedLoan(null)}
            >
              <AlertTitle>
                Book Returned — {lastReturnedLoan.bookTitle} ({lastReturnedLoan.borrowerName})
              </AlertTitle>
              <AlertDescription>
                {lastReturnedLoan.overdueDays > 0
                  ? `Returned ${lastReturnedLoan.overdueDays} day(s) past due date (${formatDate(lastReturnedLoan.dueDate)}). Automatic overdue fine calculated at ${formatMoney(lastReturnedLoan.dailyFineRateStr)}/day = ${formatMoney(lastReturnedLoan.fineAmountStr)}.`
                  : `Returned on time before due date (${formatDate(lastReturnedLoan.dueDate)}). Fine assessed: ₹0.00.`}
              </AlertDescription>
            </Alert>
          )}

          {/* Book Inventory */}
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BookOpen className="size-4 text-primary" />
                  Campus Library Catalog
                </CardTitle>
                <CardDescription>
                  Tracks copy availability (HTTP 409 NO_COPIES_AVAILABLE guard) and daily overdue fine rates per ISBN.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setBookFormError(null);
                    setBookDialogOpen(true);
                  }}
                >
                  <Plus className="size-3.5" /> Add Book
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setCheckoutError(null);
                    setCheckoutDialogOpen(true);
                  }}
                >
                  <BookMarked className="size-3.5" /> Checkout Book
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div
                tabIndex={0}
                role="region"
                aria-label="Campus library book inventory"
                className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-sm border-separate border-spacing-0">
                  <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Title & Author
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        ISBN & Category
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Availability
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80">
                        Daily Fine Rate
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80">
                        Circulation
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {booksLoading ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-muted-foreground">
                          <Loader2 className="size-4 animate-spin inline mr-2" />
                          Loading library catalog...
                        </td>
                      </tr>
                    ) : libraryBooks.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No books cataloged yet" description="Click Add Book to populate the campus library." className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      libraryBooks.map((book) => (
                        <tr key={book.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 text-left font-medium">
                            <div>{book.title}</div>
                            <div className="text-xs text-muted-foreground font-normal">{book.author}</div>
                          </th>
                          <td className="p-3">
                            <div className="font-mono text-xs">{book.isbn}</div>
                            {book.category && (
                              <div className="text-xs text-muted-foreground">{book.category}</div>
                            )}
                          </td>
                          <td className="p-3">
                            <Badge variant={book.availableCopies > 0 ? "success" : "destructive"}>
                              {book.availableCopies} / {book.totalCopies} available
                            </Badge>
                          </td>
                          <td className="p-3 text-right font-mono tabular-nums text-xs">
                            {formatMoney(book.dailyFineRateStr)}/day
                          </td>
                          <td className="p-3 text-right">
                            <Button
                              type="button"
                              size="xs"
                              variant="soft"
                              onClick={() => {
                                setCoBookId(book.id);
                                setCheckoutError(null);
                                setCheckoutDialogOpen(true);
                              }}
                            >
                              Checkout
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Circulation Loans */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <RotateCcw className="size-4 text-primary" />
                Library Loans & Overdue Fine Ledger
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div
                tabIndex={0}
                role="region"
                aria-label="Library circulation loans table"
                className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-sm border-separate border-spacing-0">
                  <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Book
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Borrower
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Due / Returned
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Status
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80">
                        Overdue Fine
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {loansLoading ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-muted-foreground">
                          <Loader2 className="size-4 animate-spin inline mr-2" />
                          Loading circulation loans...
                        </td>
                      </tr>
                    ) : libraryLoans.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No books checked out yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      [...libraryLoans].reverse().map((loan) => (
                        <tr key={loan.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 text-left font-medium">
                            <div>{loan.bookTitle}</div>
                            <div className="text-xs font-mono text-muted-foreground font-normal">
                              {loan.isbn}
                            </div>
                          </th>
                          <td className="p-3">
                            <div>{loan.borrowerName}</div>
                            <div className="text-xs font-mono text-muted-foreground">{loan.borrowerId}</div>
                          </td>
                          <td className="p-3 text-xs">
                            <div>Due: {formatDate(loan.dueDate)}</div>
                            {loan.returnedAt && (
                              <div className="text-muted-foreground">Returned: {formatDate(loan.returnedAt)}</div>
                            )}
                          </td>
                          <td className="p-3">
                            <Badge variant={loan.status === "returned" ? "success" : "warning"}>
                              {loan.status === "returned" ? "Returned" : "Checked Out"}
                            </Badge>
                          </td>
                          <td className="p-3 text-right tabular-nums">
                            <div className={loan.fineAmount > 0 ? "font-semibold text-rose-600" : "text-muted-foreground"}>
                              {formatMoney(loan.fineAmountStr)}
                            </div>
                            {loan.overdueDays > 0 && (
                              <div className="text-[11px] text-rose-600">{loan.overdueDays} day(s) late</div>
                            )}
                          </td>
                          <td className="p-3 text-right">
                            {loan.status === "checked_out" ? (
                              <Button
                                type="button"
                                size="xs"
                                variant="primary"
                                onClick={() => {
                                  setReturnTargetLoan(loan);
                                  setReturnDateInput(getDefaultFutureDateInput(0));
                                }}
                              >
                                <RotateCcw className="size-3" /> Return Book
                              </Button>
                            ) : (
                              <span className="text-xs text-muted-foreground">Closed</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ═══════════════════════════════════════════════════════════════════════
          DIALOGS (Every DialogContent enforces overscroll-contain)
         ═══════════════════════════════════════════════════════════════════════ */}

      {/* 1. Create Classroom Dialog */}
      <Dialog open={classDialogOpen} onOpenChange={setClassDialogOpen}>
        <DialogContent className="max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle>Create Academic Classroom</DialogTitle>
            <DialogDescription>
              Define grade level, section, room number, and strict student capacity cap.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              createClassMutation.mutate();
            }}
          >
            {classFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>Failed to Create Class</AlertTitle>
                <AlertDescription>{classFormError}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="cls-name">Class Name *</Label>
                <Input
                  id="cls-name"
                  required
                  placeholder="Grade 10 - Science A"
                  value={clsName}
                  onChange={(e) => setClsName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cls-grade">Grade Level *</Label>
                <Input
                  id="cls-grade"
                  required
                  placeholder="Grade 10"
                  value={clsGrade}
                  onChange={(e) => setClsGrade(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cls-sec">Section *</Label>
                <Input
                  id="cls-sec"
                  required
                  placeholder="A"
                  value={clsSection}
                  onChange={(e) => setClsSection(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cls-room">Room Number *</Label>
                <Input
                  id="cls-room"
                  required
                  placeholder="RM-201"
                  value={clsRoom}
                  onChange={(e) => setClsRoom(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cls-cap">Seat Capacity *</Label>
                <Input
                  id="cls-cap"
                  type="number"
                  min="1"
                  required
                  value={clsCapacity}
                  onChange={(e) => setClsCapacity(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cls-year">Academic Year</Label>
                <Input
                  id="cls-year"
                  placeholder="2026-2027"
                  value={clsAcademicYear}
                  onChange={(e) => setClsAcademicYear(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cls-branch">Campus / Branch</Label>
                <Input
                  id="cls-branch"
                  placeholder="Main Campus"
                  value={clsBranch}
                  onChange={(e) => setClsBranch(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="cls-hr">Homeroom Teacher HRMS Employee ID (Optional)</Label>
                <Input
                  id="cls-hr"
                  placeholder="EMP-TCH-101"
                  value={clsHomeroomEmp}
                  onChange={(e) => setClsHomeroomEmp(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setClassDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={createClassMutation.isPending}>
                {createClassMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Create Classroom
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 2. Register HRMS Faculty Dialog */}
      <Dialog open={facultyDialogOpen} onOpenChange={setFacultyDialogOpen}>
        <DialogContent className="max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle>Register HRMS-Bound Faculty</DialogTitle>
            <DialogDescription>
              Anchor an existing Master HRMS employee ID as an instructor for timetables and workload analytics.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              registerFacultyMutation.mutate();
            }}
          >
            {facultyFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>Registration Failed</AlertTitle>
                <AlertDescription>{facultyFormError}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="fac-emp">HRMS Employee ID *</Label>
                <Input
                  id="fac-emp"
                  required
                  placeholder="EMP-TCH-101"
                  value={facEmpId}
                  onChange={(e) => setFacEmpId(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fac-name">Instructor Name *</Label>
                <Input
                  id="fac-name"
                  required
                  placeholder="Prof. Elena Cho"
                  value={facName}
                  onChange={(e) => setFacName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fac-dept">Department *</Label>
                <Input
                  id="fac-dept"
                  required
                  placeholder="Mathematics"
                  value={facDept}
                  onChange={(e) => setFacDept(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fac-desig">Designation</Label>
                <Input
                  id="fac-desig"
                  placeholder="Senior Lecturer"
                  value={facDesignation}
                  onChange={(e) => setFacDesignation(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="fac-subj">Subjects (comma-separated) *</Label>
                <Input
                  id="fac-subj"
                  required
                  placeholder="Algebra, Calculus, Statistics"
                  value={facSubjects}
                  onChange={(e) => setFacSubjects(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="fac-branch">Campus / Branch</Label>
                <Input
                  id="fac-branch"
                  placeholder="Main Campus"
                  value={facBranch}
                  onChange={(e) => setFacBranch(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFacultyDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={registerFacultyMutation.isPending}>
                {registerFacultyMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Save Faculty Member
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 3. Submit Admission Dialog */}
      <Dialog open={admissionDialogOpen} onOpenChange={setAdmissionDialogOpen}>
        <DialogContent className="max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle>Submit Student Admission</DialogTitle>
            <DialogDescription>
              Generates a sequential ADM number and encrypts optional health notes via FERPA Vault AES-256-GCM.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              submitAdmissionMutation.mutate();
            }}
          >
            {admissionFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>Submission Failed</AlertTitle>
                <AlertDescription>{admissionFormError}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="adm-stu">Student Full Name *</Label>
                <Input
                  id="adm-stu"
                  required
                  placeholder="Maya Lin"
                  value={admStudentName}
                  onChange={(e) => setAdmStudentName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="adm-guard">Guardian Name *</Label>
                <Input
                  id="adm-guard"
                  required
                  placeholder="David Lin"
                  value={admGuardianName}
                  onChange={(e) => setAdmGuardianName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="adm-email">Guardian Email *</Label>
                <Input
                  id="adm-email"
                  type="email"
                  required
                  placeholder="guardian@example.com"
                  value={admGuardianEmail}
                  onChange={(e) => setAdmGuardianEmail(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Target Class *</Label>
                <Select value={admTargetClassId} onValueChange={setAdmTargetClassId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select classroom" />
                  </SelectTrigger>
                  <SelectContent>
                    {classes.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name} ({c.enrolledCount}/{c.capacity} seats filled)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="adm-dob">Date of Birth</Label>
                <DatePickerInput id="adm-dob" value={admDob} onChange={(e) => setAdmDob(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="adm-bg">Blood Group</Label>
                <Input
                  id="adm-bg"
                  placeholder="A+"
                  value={admBloodGroup}
                  onChange={(e) => setAdmBloodGroup(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="adm-branch">Campus / Branch</Label>
                <Input
                  id="adm-branch"
                  placeholder="Main Campus"
                  value={admBranch}
                  onChange={(e) => setAdmBranch(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="adm-health">Health & Allergy Notes (Encrypted via FERPA Vault)</Label>
                <Textarea
                  id="adm-health"
                  rows={2}
                  placeholder="Optional medical or allergy accommodations..."
                  value={admHealthNotes}
                  onChange={(e) => setAdmHealthNotes(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAdmissionDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={submitAdmissionMutation.isPending || !admTargetClassId}
              >
                {submitAdmissionMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Submit Admission
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 4. Promote Academic Cohort Dialog */}
      <Dialog open={promoteDialogOpen} onOpenChange={setPromoteDialogOpen}>
        <DialogContent className="max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle>Promote Academic Cohort / Graduate to Alumni</DialogTitle>
            <DialogDescription>
              Bulk-promote active students to a destination classroom (capacity-checked) or archive graduating seniors to the Alumni Registry.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              promoteCohortMutation.mutate();
            }}
          >
            {promoteError && (
              <Alert variant="ghost-danger" icon={<ShieldAlert className="size-4" />}>
                <AlertTitle>Promotion Blocked</AlertTitle>
                <AlertDescription>{promoteError}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label>Source Class *</Label>
              <Select value={promoteFromClassId} onValueChange={setPromoteFromClassId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select source cohort class" />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} ({c.enrolledCount} active student(s))
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border/70 p-3">
              <div>
                <Label htmlFor="promo-grad">Graduate Cohort to Alumni Registry</Label>
                <p className="text-xs text-muted-foreground">
                  Archives active students as graduates and releases classroom capacity.
                </p>
              </div>
              <Switch
                id="promo-grad"
                checked={promoteGraduate}
                onCheckedChange={setPromoteGraduate}
              />
            </div>
            {promoteGraduate ? (
              <div className="space-y-1.5">
                <Label htmlFor="promo-year">Graduation Year *</Label>
                <Input
                  id="promo-year"
                  type="number"
                  min="1900"
                  max="2100"
                  required
                  value={promoteGradYear}
                  onChange={(e) => setPromoteGradYear(e.target.value)}
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label>Destination Class *</Label>
                <Select value={promoteToClassId} onValueChange={setPromoteToClassId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select destination class" />
                  </SelectTrigger>
                  <SelectContent>
                    {classes
                      .filter((c) => c.id !== promoteFromClassId)
                      .map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name} ({c.availableSeats} seat(s) available)
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPromoteDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={
                  promoteCohortMutation.isPending ||
                  !promoteFromClassId ||
                  (!promoteGraduate && !promoteToClassId)
                }
              >
                {promoteCohortMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                {promoteGraduate ? "Graduate Cohort" : "Promote Cohort"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 5. Student Health Vault Dialog */}
      <Dialog
        open={Boolean(healthStudentTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setHealthStudentTarget(null);
            setDecryptedHealth(null);
            setHealthError(null);
          }
        }}
      >
        <DialogContent className="max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Lock className="size-4 text-primary" />
              FERPA Health Notes — {healthStudentTarget?.studentName}
            </DialogTitle>
            <DialogDescription>
              Decrypted directly from AES-256-GCM tenant-scoped Vault envelope ({healthStudentTarget?.studentNumber}).
            </DialogDescription>
          </DialogHeader>
          {healthError ? (
            <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
              <AlertTitle>Decryption Error</AlertTitle>
              <AlertDescription>{healthError}</AlertDescription>
            </Alert>
          ) : viewHealthNotesMutation.isPending ? (
            <div className="py-6 text-center text-muted-foreground">
              <Loader2 className="size-4 animate-spin inline mr-2" />
              Decrypting student health vault...
            </div>
          ) : decryptedHealth ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2 text-sm">
              <Badge variant="success" className="gap-1">
                <ShieldCheck className="size-3" /> Verified Vault Envelope
              </Badge>
              <div>
                <span className="text-xs text-muted-foreground">Blood Group: </span>
                <strong className="font-mono">{decryptedHealth.bloodGroup || "Not recorded"}</strong>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Health Notes</div>
                <p className="mt-1 whitespace-pre-wrap text-foreground">
                  {typeof decryptedHealth.healthNotes === "string"
                    ? decryptedHealth.healthNotes
                    : decryptedHealth.healthNotes
                      ? JSON.stringify(decryptedHealth.healthNotes, null, 2)
                      : "None"}
                </p>
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setHealthStudentTarget(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 6. Schedule Timetable Period Dialog */}
      <Dialog open={periodDialogOpen} onOpenChange={setPeriodDialogOpen}>
        <DialogContent className="max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle>Schedule Clash-Free Timetable Period</DialogTitle>
            <DialogDescription>
              Detects overlapping intervals across teacher, room, and class simultaneously (HTTP 409 TIMETABLE_CLASH).
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              schedulePeriodMutation.mutate();
            }}
          >
            {periodClashError && (
              <Alert variant="ghost-danger" icon={<ShieldAlert className="size-4" />}>
                <AlertTitle>
                  {periodClashError.code === "TIMETABLE_CLASH"
                    ? `Timetable Conflict Detected (HTTP 409 — ${periodClashError.details?.conflictReason || "clash"})`
                    : "Unable to Schedule Period"}
                </AlertTitle>
                <AlertDescription>{periodClashError.message}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Class *</Label>
                <Select value={perClassId} onValueChange={setPerClassId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select classroom" />
                  </SelectTrigger>
                  <SelectContent>
                    {classes.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name} (Room {c.roomNumber})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="per-subj">Subject Name *</Label>
                <Input
                  id="per-subj"
                  required
                  placeholder="Physics"
                  value={perSubject}
                  onChange={(e) => setPerSubject(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="per-room">Room Number *</Label>
                <Input
                  id="per-room"
                  required
                  placeholder="RM-201"
                  value={perRoom}
                  onChange={(e) => setPerRoom(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="per-teacher">Teacher HRMS Employee ID *</Label>
                {faculty.length > 0 ? (
                  <Select value={perTeacherEmpId} onValueChange={setPerTeacherEmpId}>
                    <SelectTrigger id="per-teacher">
                      <SelectValue placeholder="Select registered faculty" />
                    </SelectTrigger>
                    <SelectContent>
                      {faculty.map((f) => (
                        <SelectItem key={f.id} value={f.employeeId}>
                          {f.name} ({f.employeeId} · {f.department})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id="per-teacher"
                    required
                    placeholder="EMP-TCH-101"
                    value={perTeacherEmpId}
                    onChange={(e) => setPerTeacherEmpId(e.target.value)}
                  />
                )}
              </div>
              <div className="space-y-1.5">
                <Label>Day of Week (Mon-Sat) *</Label>
                <Select value={perDay} onValueChange={setPerDay}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WEEKDAYS.map((d) => (
                      <SelectItem key={d.value} value={String(d.value)}>
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="per-start">Start *</Label>
                  <TimeSelect12h
                    id="per-start"
                    value={perStart}
                    onChange={setPerStart}
                    aria-label="Period start time"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="per-end">End *</Label>
                  <TimeSelect12h
                    id="per-end"
                    value={perEnd}
                    onChange={setPerEnd}
                    aria-label="Period end time"
                  />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPeriodDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={schedulePeriodMutation.isPending || !perClassId || !perTeacherEmpId.trim()}
              >
                {schedulePeriodMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Schedule Period
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 7. Record Exam Score Dialog */}
      <Dialog open={scoreDialogOpen} onOpenChange={setScoreDialogOpen}>
        <DialogContent className="max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle>Record Student Exam Score</DialogTitle>
            <DialogDescription>
              Automatically computes letter grade and 4.0 grade points using Decimal.js precision.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              recordScoreMutation.mutate();
            }}
          >
            {scoreFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>Score Validation Error</AlertTitle>
                <AlertDescription>{scoreFormError}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label>Student *</Label>
              <Select value={scStudentId} onValueChange={setScStudentId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select enrolled student" />
                </SelectTrigger>
                <SelectContent>
                  {students.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.studentNumber} — {s.studentName} ({s.className})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sc-term">Academic Term *</Label>
                <Input
                  id="sc-term"
                  required
                  placeholder="Fall 2026"
                  value={scTermName}
                  onChange={(e) => setScTermName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sc-subj">Subject Name *</Label>
                <Input
                  id="sc-subj"
                  required
                  placeholder="Calculus I"
                  value={scSubjectName}
                  onChange={(e) => setScSubjectName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sc-val">Score Obtained *</Label>
                <Input
                  id="sc-val"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={scScore}
                  onChange={(e) => setScScore(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sc-max">Maximum Score *</Label>
                <Input
                  id="sc-max"
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={scMaxScore}
                  onChange={(e) => setScMaxScore(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="sc-cred">Credit Hours *</Label>
                <Input
                  id="sc-cred"
                  type="number"
                  step="0.5"
                  min="0.5"
                  required
                  value={scCredits}
                  onChange={(e) => setScCredits(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setScoreDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={recordScoreMutation.isPending || !scStudentId}
              >
                {recordScoreMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Save Exam Score
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 8. Credit-Weighted 4.0 GPA Report Card Dialog */}
      <Dialog open={reportDialogOpen} onOpenChange={setReportDialogOpen}>
        <DialogContent className="max-w-2xl overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Award className="size-4 text-primary" />
              Credit-Weighted 4.0 GPA Report Card
            </DialogTitle>
            <DialogDescription>
              Compute official term transcript, weighted percentage, 4.0-scale GPA, and academic standing.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div className="space-y-1.5">
                <Label>Student *</Label>
                <Select value={rcStudentId} onValueChange={setRcStudentId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select student" />
                  </SelectTrigger>
                  <SelectContent>
                    {students.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.studentNumber} — {s.studentName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rc-term">Term Name *</Label>
                <Input
                  id="rc-term"
                  placeholder="Fall 2026"
                  value={rcTermName}
                  onChange={(e) => setRcTermName(e.target.value)}
                />
              </div>
              <Button
                type="button"
                variant="primary"
                disabled={generateReportCardMutation.isPending || !rcStudentId || !rcTermName.trim()}
                onClick={() =>
                  generateReportCardMutation.mutate({
                    studentId: rcStudentId,
                    termName: rcTermName,
                  })
                }
              >
                {generateReportCardMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <FileSpreadsheet className="size-4" />
                )}
                Load Card
              </Button>
            </div>

            {reportError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>Report Card Unavailable</AlertTitle>
                <AlertDescription>{reportError}</AlertDescription>
              </Alert>
            )}

            {reportCard && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-lg border border-border/80 bg-muted/20 p-3">
                    <div className="text-[11px] uppercase tracking-wider text-muted-foreground">GPA (4.0)</div>
                    <div className="text-2xl font-black text-primary tabular-nums">{reportCard.gpaStr}</div>
                  </div>
                  <div className="rounded-lg border border-border/80 bg-muted/20 p-3">
                    <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Weighted %</div>
                    <div className="text-2xl font-black tabular-nums">{reportCard.weightedPercentageStr}%</div>
                  </div>
                  <div className="rounded-lg border border-border/80 bg-muted/20 p-3">
                    <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Total Credits</div>
                    <div className="text-2xl font-black tabular-nums">{reportCard.totalCredits}</div>
                  </div>
                  <div className="rounded-lg border border-border/80 bg-muted/20 p-3">
                    <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Standing</div>
                    <div className="mt-1">
                      <Badge
                        variant={
                          reportCard.standing === "Honors"
                            ? "success"
                            : reportCard.standing === "Pass"
                              ? "info"
                              : "destructive"
                        }
                      >
                        {reportCard.standing} ({reportCard.letterGrade})
                      </Badge>
                    </div>
                  </div>
                </div>

                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Report card subject breakdown"
                  className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <table className="w-full text-xs border-separate border-spacing-0">
                    <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                      <tr>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left font-semibold border-b border-border/80">
                          Subject
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right font-semibold border-b border-border/80">
                          Score
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right font-semibold border-b border-border/80">
                          Credits
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right font-semibold border-b border-border/80">
                          %
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right font-semibold border-b border-border/80">
                          Grade / Pts
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {reportCard.subjects.map((subj) => (
                        <tr key={subj.subjectName} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-2.5 text-left font-medium">
                            {subj.subjectName}
                          </th>
                          <td className="p-2.5 text-right tabular-nums">
                            {subj.score} / {subj.maxScore}
                          </td>
                          <td className="p-2.5 text-right tabular-nums">{subj.creditHours}</td>
                          <td className="p-2.5 text-right tabular-nums">{subj.percentageStr}%</td>
                          <td className="p-2.5 text-right font-semibold">
                            {subj.letterGrade} ({subj.gradePoints.toFixed(1)})
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReportDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 9. Grant Scholarship Dialog */}
      <Dialog open={scholarshipDialogOpen} onOpenChange={setScholarshipDialogOpen}>
        <DialogContent className="max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle>Grant Student Scholarship</DialogTitle>
            <DialogDescription>
              Award a percentage (1-100%) or fixed dollar tuition waiver for an academic year.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              grantScholarshipMutation.mutate();
            }}
          >
            {scholarshipFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>Grant Failed</AlertTitle>
                <AlertDescription>{scholarshipFormError}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label>Student *</Label>
              <Select value={schStudentId} onValueChange={setSchStudentId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select student" />
                </SelectTrigger>
                <SelectContent>
                  {students.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.studentNumber} — {s.studentName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sch-name">Scholarship Name *</Label>
              <Input
                id="sch-name"
                required
                placeholder="Dean's Merit Award"
                value={schName}
                onChange={(e) => setSchName(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Waiver Type *</Label>
                <Select value={schType} onValueChange={(v) => setSchType(v as "percentage" | "fixed")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percentage">Percentage (%)</SelectItem>
                    <SelectItem value="fixed">Fixed Amount ($)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sch-val">Waiver Value *</Label>
                <Input
                  id="sch-val"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={schType === "percentage" ? "100" : undefined}
                  required
                  value={schValue}
                  onChange={(e) => setSchValue(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sch-year">Academic Year *</Label>
                <Input
                  id="sch-year"
                  required
                  placeholder="2026-2027"
                  value={schYear}
                  onChange={(e) => setSchYear(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setScholarshipDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={grantScholarshipMutation.isPending || !schStudentId}
              >
                {grantScholarshipMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Grant Scholarship
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 10. Add Library Book Dialog */}
      <Dialog open={bookDialogOpen} onOpenChange={setBookDialogOpen}>
        <DialogContent className="max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle>Add Book to Campus Library</DialogTitle>
            <DialogDescription>
              Catalog a title with unique ISBN, total physical copies, and daily overdue fine rate.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              addBookMutation.mutate();
            }}
          >
            {bookFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>Catalog Error</AlertTitle>
                <AlertDescription>{bookFormError}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="bk-isbn">ISBN *</Label>
                <Input
                  id="bk-isbn"
                  required
                  placeholder="978-0-262-03384-8"
                  value={bkIsbn}
                  onChange={(e) => setBkIsbn(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bk-cat">Category</Label>
                <Input
                  id="bk-cat"
                  placeholder="Computer Science"
                  value={bkCategory}
                  onChange={(e) => setBkCategory(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="bk-title">Book Title *</Label>
                <Input
                  id="bk-title"
                  required
                  placeholder="Introduction to Algorithms"
                  value={bkTitle}
                  onChange={(e) => setBkTitle(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="bk-author">Author(s) *</Label>
                <Input
                  id="bk-author"
                  required
                  placeholder="Cormen, Leiserson, Rivest, Stein"
                  value={bkAuthor}
                  onChange={(e) => setBkAuthor(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bk-copies">Total Copies *</Label>
                <Input
                  id="bk-copies"
                  type="number"
                  min="1"
                  required
                  value={bkCopies}
                  onChange={(e) => setBkCopies(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bk-fine">Daily Overdue Fine ($) *</Label>
                <Input
                  id="bk-fine"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={bkFineRate}
                  onChange={(e) => setBkFineRate(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setBookDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={addBookMutation.isPending}>
                {addBookMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Add to Catalog
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 11. Checkout Library Book Dialog */}
      <Dialog open={checkoutDialogOpen} onOpenChange={setCheckoutDialogOpen}>
        <DialogContent className="max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle>Checkout Campus Library Book</DialogTitle>
            <DialogDescription>
              Decrements available inventory and rejects zero-copy requests with HTTP 409 NO_COPIES_AVAILABLE.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              checkoutBookMutation.mutate();
            }}
          >
            {checkoutError && (
              <Alert variant="ghost-danger" icon={<ShieldAlert className="size-4" />}>
                <AlertTitle>Checkout Blocked</AlertTitle>
                <AlertDescription>{checkoutError}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label>Library Book *</Label>
              <Select value={coBookId} onValueChange={setCoBookId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select book title" />
                </SelectTrigger>
                <SelectContent>
                  {libraryBooks.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.title} ({b.availableCopies}/{b.totalCopies} available)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="co-bid">Borrower ID (Student or Emp ID) *</Label>
                <Input
                  id="co-bid"
                  required
                  placeholder="STU-2026-0001"
                  value={coBorrowerId}
                  onChange={(e) => setCoBorrowerId(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="co-bname">Borrower Name *</Label>
                <Input
                  id="co-bname"
                  required
                  placeholder="Maya Lin"
                  value={coBorrowerName}
                  onChange={(e) => setCoBorrowerName(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="co-due">Due Date *</Label>
              <DatePickerInput
                id="co-due"
                required
                value={coDueDate}
                onChange={(e) => setCoDueDate(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCheckoutDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={checkoutBookMutation.isPending || !coBookId}
              >
                {checkoutBookMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Confirm Checkout
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 12. Return Book & Overdue Fine Dialog */}
      <Dialog
        open={Boolean(returnTargetLoan)}
        onOpenChange={(open) => !open && setReturnTargetLoan(null)}
      >
        <DialogContent className="max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle>Process Library Book Return</DialogTitle>
            <DialogDescription>
              Returning &ldquo;{returnTargetLoan?.bookTitle}&rdquo; borrowed by {returnTargetLoan?.borrowerName} (Due {formatDate(returnTargetLoan?.dueDate)}). Any days past due automatically calculate fines at {formatMoney(returnTargetLoan?.dailyFineRateStr)}/day.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="ret-date">Return Date</Label>
              <DatePickerInput
                id="ret-date"
                value={returnDateInput}
                onChange={(e) => setReturnDateInput(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReturnTargetLoan(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={returnBookMutation.isPending || !returnTargetLoan}
              onClick={() => {
                if (returnTargetLoan) {
                  returnBookMutation.mutate({
                    loanId: returnTargetLoan.id,
                    returnedAt: returnDateInput,
                  });
                }
              }}
            >
              {returnBookMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              Confirm Return & Calculate Fine
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
