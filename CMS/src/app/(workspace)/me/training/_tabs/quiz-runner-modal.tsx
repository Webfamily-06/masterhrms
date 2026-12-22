"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Award, CheckCircle2, HelpCircle, RotateCcw, ShieldCheck, XCircle } from "lucide-react";

export interface QuizRunnerModalProps {
  courseId: string;
  courseTitle: string;
  lesson: any;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function QuizRunnerModal({
  courseId,
  courseTitle,
  lesson,
  open,
  onOpenChange,
}: QuizRunnerModalProps) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<any | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<any | null>(null);

  const startMutation = useMutation({
    mutationFn: async () => {
      const res: any = await api.get(`/me/training/lms/quizzes/${courseId}/${lesson.id}/start`);
      return res?.data ?? res;
    },
    onSuccess: (data) => {
      setSession(data);
      setAnswers({});
      setResult(null);
      setStartError(null);
    },
    onError: (err: any) => {
      setSession(null);
      setStartError(err?.message || "Unable to start quiz.");
    },
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      const res: any = await api.post(`/me/training/lms/quizzes/${courseId}/${lesson.id}/submit`, {
        sessionId: session?.sessionId,
        answers,
      });
      return res?.data ?? res;
    },
    onSuccess: (data) => {
      setResult(data);
      queryClient.invalidateQueries({ queryKey: ["me-lms-courses"] });
      queryClient.invalidateQueries({ queryKey: ["me-lms-learning-plans"] });
      queryClient.invalidateQueries({ queryKey: ["me-lms-certificates"] });
      if (data?.passed) {
        toast.success(
          data.certificate
            ? `Passed (${data.scorePercent}%)! Certificate ${data.certificate.certificateCode} issued.`
            : `Quiz passed with ${data.scorePercent}%!`
        );
      } else {
        toast.error(`Score ${data.scorePercent}% (requires ${data.passingScore}%).`);
      }
    },
    onError: (err: any) => toast.error(err?.message || "Failed to grade quiz."),
  });

  useEffect(() => {
    if (open && courseId && lesson?.id) {
      setResult(null);
      setStartError(null);
      startMutation.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, courseId, lesson?.id]);

  const questions: any[] = session?.questions || [];
  const answeredCount = Object.keys(answers).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle className="flex items-center gap-2">
              <HelpCircle className="size-4 text-primary" />
              {lesson?.title}
            </DialogTitle>
            {session && (
              <Badge variant="outline" className="text-[10px]">
                Attempt #{session.attemptNumber}
                {session.maxAttempts > 0 ? ` of ${session.maxAttempts}` : ""} · Pass {session.passingScore}%
              </Badge>
            )}
          </div>
          <DialogDescription className="text-xs">
            {courseTitle} · Randomized question order &amp; options · Graded server-side
          </DialogDescription>
        </DialogHeader>

        {startMutation.isPending ? (
          <div className="py-10 text-center text-xs text-muted-foreground">
            Preparing randomized assessment session...
          </div>
        ) : startError ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 text-center space-y-2">
            <XCircle className="size-7 mx-auto text-rose-600" />
            <p className="text-sm font-semibold text-rose-700 dark:text-rose-400">{startError}</p>
          </div>
        ) : result ? (
          <div className="space-y-4">
            <div
              className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                result.passed
                  ? "border-emerald-500/30 bg-emerald-500/10"
                  : "border-amber-500/30 bg-amber-500/10"
              }`}
            >
              <div className="flex items-center gap-3">
                {result.passed ? (
                  <CheckCircle2 className="size-8 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="size-8 text-amber-600 shrink-0" />
                )}
                <div>
                  <div className="text-base font-bold">
                    {result.passed ? "Assessment Passed!" : "Passing Threshold Not Met"}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Score: <span className="font-semibold text-foreground">{result.scorePercent}%</span>{" "}
                    ({result.correctCount}/{result.totalQuestions} correct · Required {result.passingScore}%)
                  </div>
                </div>
              </div>
              {!result.passed && (result.remainingAttempts === null || result.remainingAttempts > 0) && (
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => startMutation.mutate()}
                >
                  <RotateCcw className="size-3.5" /> Retry Quiz
                </Button>
              )}
            </div>

            {result.certificate && (
              <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Award className="size-6 text-primary" />
                  <div>
                    <div className="text-xs font-bold text-primary">
                      Verifiable Certificate Issued: {result.certificate.certificateCode}
                    </div>
                    <div className="text-[11px] text-muted-foreground font-mono">
                      SHA-256 Hash: {result.certificate.verificationHash}
                    </div>
                  </div>
                </div>
                <Badge variant="default" className="gap-1 text-[10px]">
                  <ShieldCheck className="size-3" /> Verified
                </Badge>
              </div>
            )}

            <div className="space-y-2.5">
              {(result.breakdown || []).map((item: any, idx: number) => (
                <div
                  key={item.questionId || idx}
                  className="rounded-lg border p-3 text-xs space-y-1 bg-muted/15"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold">
                      Q{idx + 1}. {item.prompt}
                    </span>
                    <Badge
                      variant={item.isCorrect ? "default" : "destructive"}
                      className="text-[10px] shrink-0"
                    >
                      {item.isCorrect ? "Correct" : "Incorrect"}
                    </Badge>
                  </div>
                  {item.explanation && (
                    <p className="text-muted-foreground text-[11px]">{item.explanation}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground bg-muted/30 rounded-lg px-3 py-2">
              <span>
                Answered <strong className="text-foreground">{answeredCount}</strong> of{" "}
                <strong className="text-foreground">{questions.length}</strong> questions
              </span>
              <span className="text-[11px]">Anti-cheat server-graded mode</span>
            </div>

            <div className="space-y-3">
              {questions.map((q: any, qIdx: number) => (
                <div key={q.id} className="rounded-xl border p-4 space-y-2.5 bg-card">
                  <div className="font-semibold text-sm">
                    {qIdx + 1}. {q.prompt}
                  </div>
                  <div className="space-y-1.5">
                    {(q.options || []).map((opt: string, optIdx: number) => {
                      const selected = answers[q.id] === optIdx;
                      return (
                        <label
                          key={optIdx}
                          className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs cursor-pointer transition-colors ${
                            selected
                              ? "border-primary bg-primary/10 font-medium text-foreground"
                              : "border-border/70 hover:bg-muted/40"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`quiz-q-${q.id}`}
                            checked={selected}
                            onChange={() =>
                              setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                            }
                          />
                          <span>{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {!result && session && (
            <Button
              size="sm"
              variant="primary"
              disabled={submitMutation.isPending || answeredCount === 0}
              onClick={() => submitMutation.mutate()}
            >
              {submitMutation.isPending ? "Grading..." : "Submit Answers"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
