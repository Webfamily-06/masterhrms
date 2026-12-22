"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  FileText,
  HelpCircle,
  Package,
  PlayCircle,
  ShieldCheck,
  Video,
} from "lucide-react";

const ScormPlayerModal = dynamic(() => import("./scorm-player-modal"), { ssr: false });
const QuizRunnerModal = dynamic(() => import("./quiz-runner-modal"), { ssr: false });

function formatDate(val?: string | null) {
  if (!val) return "No due date";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

export default function MeLearningPlansTab() {
  const queryClient = useQueryClient();
  const [scormTarget, setScormTarget] = useState<{
    courseId: string;
    courseTitle: string;
    lesson: any;
  } | null>(null);
  const [quizTarget, setQuizTarget] = useState<{
    courseId: string;
    courseTitle: string;
    lesson: any;
  } | null>(null);
  const [contentTarget, setContentTarget] = useState<{
    courseId: string;
    courseTitle: string;
    lesson: any;
  } | null>(null);

  const { data: plans = [], isLoading: loadingPlans } = useQuery<any[]>({
    queryKey: ["me-lms-learning-plans"],
    queryFn: async () => unwrapArray(await api.get("/me/training/lms/learning-plans")),
  });

  const { data: courses = [], isLoading: loadingCourses } = useQuery<any[]>({
    queryKey: ["me-lms-courses"],
    queryFn: async () => unwrapArray(await api.get("/me/training/lms/courses")),
  });

  const { data: certificates = [] } = useQuery<any[]>({
    queryKey: ["me-lms-certificates"],
    queryFn: async () => unwrapArray(await api.get("/me/training/lms/certificates")),
  });

  const completeLessonMutation = useMutation({
    mutationFn: async ({ courseId, lessonId }: { courseId: string; lessonId: string }) =>
      api.post(`/me/training/lms/lessons/${courseId}/${lessonId}/complete`, {}),
    onSuccess: (res: any) => {
      const data = res?.data ?? res;
      toast.success(
        data?.certificate
          ? `Course completed! Certificate ${data.certificate.certificateCode} issued.`
          : "Lesson marked completed."
      );
      setContentTarget(null);
      queryClient.invalidateQueries({ queryKey: ["me-lms-courses"] });
      queryClient.invalidateQueries({ queryKey: ["me-lms-learning-plans"] });
      queryClient.invalidateQueries({ queryKey: ["me-lms-certificates"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to complete lesson."),
  });

  return (
    <div className="space-y-6">
      {/* Assigned Learning Plans */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <CalendarClock className="size-4 text-primary" />
            My Assigned Learning Plans ({plans.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Onboarding, role-based, and skill-gap tracks with mandatory completion deadlines.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {loadingPlans ? (
            <p className="py-6 text-center text-xs text-muted-foreground">Loading learning plans...</p>
          ) : plans.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No learning plans assigned yet. Explore interactive LMS courses below.
            </p>
          ) : (
            plans.map((plan: any) => (
              <div
                key={plan.assignmentId || plan.planId}
                className="rounded-xl border border-border/80 p-4 space-y-3 bg-muted/10"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm flex items-center gap-2">
                      {plan.title}
                      <Badge variant="secondary" className="text-[10px] capitalize">
                        {String(plan.triggerType || "").replace(/_/g, " ")}
                      </Badge>
                    </div>
                    {plan.description && (
                      <p className="text-xs text-muted-foreground mt-0.5">{plan.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <div className="w-24 bg-muted rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-primary h-full rounded-full"
                        style={{ width: `${plan.overallProgressPercent || 0}%` }}
                      />
                    </div>
                    <span className="font-semibold tabular-nums">
                      {plan.completedCoursesCount}/{plan.totalCoursesCount} ({plan.overallProgressPercent}%)
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {(plan.courses || []).map((c: any) => (
                    <div
                      key={c.courseId}
                      className="rounded-lg border bg-background p-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate">{c.title}</div>
                        <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5">
                          <span>Day +{c.dueDayOffset}</span>
                          <span>·</span>
                          <span className={c.isOverdue ? "text-rose-600 font-semibold" : ""}>
                            Due {formatDate(c.dueDate)}
                          </span>
                        </div>
                      </div>
                      <Badge
                        variant={c.courseCompleted ? "default" : c.isOverdue ? "destructive" : "outline"}
                        className="text-[10px] shrink-0"
                      >
                        {c.courseCompleted ? "Completed" : `${c.progressPercent}%`}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Interactive LMS Courses with SCORM Player & Quiz Runner */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <BookOpen className="size-4 text-primary" />
            Interactive LMS Courses ({courses.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Launch SCORM 1.2/2004 e-learning modules with resume bookmarks, complete lessons, and pass randomized quizzes to earn verifiable certificates.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loadingCourses ? (
            <p className="py-6 text-center text-xs text-muted-foreground">Loading LMS courses...</p>
          ) : courses.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No published LMS courses available yet.
            </p>
          ) : (
            courses.map((course: any) => (
              <div
                key={course.id}
                className="rounded-xl border border-border/80 p-4 space-y-3 bg-card"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] text-primary font-semibold">
                        {course.code}
                      </span>
                      <span className="font-semibold text-sm">{course.title}</span>
                      {course.isMandatory && (
                        <Badge variant="outline" className="text-[10px] text-amber-700 border-amber-500/30">
                          Mandatory
                        </Badge>
                      )}
                      {course.courseCompleted && (
                        <Badge variant="default" className="text-[10px] gap-1">
                          <CheckCircle2 className="size-3" /> Completed
                        </Badge>
                      )}
                    </div>
                    {course.description && (
                      <p className="text-xs text-muted-foreground mt-0.5">{course.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs shrink-0">
                    <div className="w-24 bg-muted rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-primary h-full rounded-full"
                        style={{ width: `${course.progressPercent || 0}%` }}
                      />
                    </div>
                    <span className="font-semibold tabular-nums">{course.progressPercent || 0}%</span>
                  </div>
                </div>

                {/* Lessons List */}
                <div className="space-y-2">
                  {(course.lessons || []).map((lesson: any, idx: number) => (
                    <div
                      key={lesson.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {lesson.type === "scorm_package" && (
                          <Package className="size-4 text-indigo-600 shrink-0" />
                        )}
                        {lesson.type === "quiz" && (
                          <HelpCircle className="size-4 text-amber-600 shrink-0" />
                        )}
                        {lesson.type === "video" && (
                          <Video className="size-4 text-sky-600 shrink-0" />
                        )}
                        {lesson.type === "article" && (
                          <FileText className="size-4 text-emerald-600 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">
                            {idx + 1}. {lesson.title}
                          </div>
                          <div className="text-[11px] text-muted-foreground flex flex-wrap items-center gap-2">
                            <span>{lesson.durationMinutes} min</span>
                            {lesson.type === "scorm_package" && (
                              <span>
                                · SCORM {lesson.scorm?.version || "1.2"} · Status:{" "}
                                <span className="capitalize font-medium">{lesson.scormStatus || "not attempted"}</span>
                              </span>
                            )}
                            {lesson.type === "quiz" && (
                              <span>
                                · Pass {lesson.quiz?.passingScore ?? 80}% · Attempts: {lesson.attemptsUsed || 0}
                                {lesson.bestScore !== null && lesson.bestScore !== undefined
                                  ? ` · Best: ${lesson.bestScore}%`
                                  : ""}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {lesson.completed && (
                          <Badge
                            variant="outline"
                            className="text-[10px] bg-emerald-500/10 text-emerald-700 border-emerald-500/30"
                          >
                            Done
                          </Badge>
                        )}
                        {lesson.type === "scorm_package" ? (
                          <Button
                            size="xs"
                            variant="primary"
                            className="gap-1"
                            onClick={() =>
                              setScormTarget({
                                courseId: course.id,
                                courseTitle: course.title,
                                lesson,
                              })
                            }
                          >
                            <PlayCircle className="size-3.5" /> Launch SCORM
                          </Button>
                        ) : lesson.type === "quiz" ? (
                          <Button
                            size="xs"
                            variant="primary"
                            className="gap-1"
                            onClick={() =>
                              setQuizTarget({
                                courseId: course.id,
                                courseTitle: course.title,
                                lesson,
                              })
                            }
                          >
                            <HelpCircle className="size-3.5" />{" "}
                            {lesson.passed ? "Retake / Review" : "Start Quiz"}
                          </Button>
                        ) : (
                          <Button
                            size="xs"
                            variant="outline"
                            className="gap-1"
                            onClick={() =>
                              setContentTarget({
                                courseId: course.id,
                                courseTitle: course.title,
                                lesson,
                              })
                            }
                          >
                            <PlayCircle className="size-3.5" /> Open Lesson
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {course.certificate && (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <Award className="size-4" />
                      Certificate: {course.certificate.certificateCode}
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      Hash: {course.certificate.verificationHash}
                    </span>
                  </div>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Earned Verifiable Certificates */}
      {certificates.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" />
              My Verifiable LMS Certificates ({certificates.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {certificates.map((cert: any) => (
              <div
                key={cert.id}
                className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 space-y-1 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-primary">{cert.certificateCode}</span>
                  <Badge variant="default" className="text-[10px]">
                    {cert.scorePercent !== null ? `${cert.scorePercent}%` : "Passed"}
                  </Badge>
                </div>
                <div className="font-semibold text-sm">{cert.courseTitle}</div>
                <div className="text-[10px] font-mono text-muted-foreground">
                  SHA-256: {cert.verificationHash} · Issued {formatDate(cert.issuedAt)}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Video / Article Lesson Reader Dialog */}
      <Dialog open={Boolean(contentTarget)} onOpenChange={(o) => !o && setContentTarget(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{contentTarget?.lesson?.title}</DialogTitle>
            <DialogDescription className="text-xs">
              {contentTarget?.courseTitle} · {contentTarget?.lesson?.durationMinutes} min
            </DialogDescription>
          </DialogHeader>
          <div className="py-2 space-y-3">
            {contentTarget?.lesson?.type === "video" && contentTarget?.lesson?.videoUrl && (
              <div className="rounded-lg border p-3 bg-muted/20 text-xs">
                Video URL:{" "}
                <a
                  href={contentTarget.lesson.videoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary underline break-all"
                >
                  {contentTarget.lesson.videoUrl}
                </a>
              </div>
            )}
            {contentTarget?.lesson?.articleContent && (
              <div className="rounded-lg border p-4 bg-background text-sm whitespace-pre-wrap max-h-[50vh] overflow-y-auto">
                {contentTarget.lesson.articleContent}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setContentTarget(null)}>
              Close
            </Button>
            {contentTarget && !contentTarget.lesson?.completed && (
              <Button
                size="sm"
                variant="primary"
                disabled={completeLessonMutation.isPending}
                onClick={() =>
                  completeLessonMutation.mutate({
                    courseId: contentTarget.courseId,
                    lessonId: contentTarget.lesson.id,
                  })
                }
              >
                <CheckCircle2 className="size-3.5 mr-1.5" />
                {completeLessonMutation.isPending ? "Saving..." : "Mark Lesson Complete"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* SCORM 1.2 / 2004 Runtime Player Modal */}
      {scormTarget && (
        <ScormPlayerModal
          courseId={scormTarget.courseId}
          courseTitle={scormTarget.courseTitle}
          lesson={scormTarget.lesson}
          open={Boolean(scormTarget)}
          onOpenChange={(open) => !open && setScormTarget(null)}
        />
      )}

      {/* Randomized Quiz Runner Modal */}
      {quizTarget && (
        <QuizRunnerModal
          courseId={quizTarget.courseId}
          courseTitle={quizTarget.courseTitle}
          lesson={quizTarget.lesson}
          open={Boolean(quizTarget)}
          onOpenChange={(open) => !open && setQuizTarget(null)}
        />
      )}
    </div>
  );
}
