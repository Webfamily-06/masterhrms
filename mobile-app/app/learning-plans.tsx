import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatShortDate } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { LiquidScrollView, SpringPressable } from '@/components/ui/motion-primitives';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  type LearnerLearningPlan,
  type LearnerLmsCourse,
  type LearnerLmsLesson,
  type LmsCertificate,
  type LmsQuizStartResponse,
  type LmsQuizSubmitResponse,
  phase3Service,
} from '@/services/phase3.service';
import { showFloatingNotice } from '@/store/floating-dock-store';
import { concentricRadius, PeekGlassTokens, Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

type LmsViewScope = 'plans' | 'courses' | 'certificates';

function lessonSymbol(type: LearnerLmsLesson['type']): AppSymbolName {
  if (type === 'quiz') return 'checklist';
  if (type === 'scorm_package') return 'shippingbox';
  if (type === 'video') return 'play.fill';
  return 'book';
}

export default function LearningPlansScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();

  const [scope, setScope] = useState<LmsViewScope>('plans');
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);

  // Interactive Quiz Runner State
  const [activeQuiz, setActiveQuiz] = useState<LmsQuizStartResponse | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizResult, setQuizResult] = useState<LmsQuizSubmitResponse | null>(null);
  const [busyLessonKey, setBusyLessonKey] = useState<string | null>(null);

  const plansQuery = useQuery({
    queryKey: ['phase3-lms-plans'],
    queryFn: () => phase3Service.getLearnerLearningPlans(),
  });

  const coursesQuery = useQuery({
    queryKey: ['phase3-lms-courses'],
    queryFn: () => phase3Service.getLearnerCourses(),
  });

  const certsQuery = useQuery({
    queryKey: ['phase3-lms-certs'],
    queryFn: () => phase3Service.getLearnerCertificates(),
  });

  const refreshAllLms = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['phase3-lms-plans'] }),
      queryClient.invalidateQueries({ queryKey: ['phase3-lms-courses'] }),
      queryClient.invalidateQueries({ queryKey: ['phase3-lms-certs'] }),
    ]);
  };

  const completeLessonMutation = useMutation({
    mutationFn: (vars: { courseId: string; lessonId: string }) =>
      phase3Service.completeLmsLesson(vars.courseId, vars.lessonId),
    onMutate: (vars) => setBusyLessonKey(`${vars.courseId}:${vars.lessonId}`),
    onSuccess: async (res) => {
      void notifySuccess();
      setBusyLessonKey(null);
      showFloatingNotice({
        title: res.courseCompleted ? 'Course Completed' : 'Lesson Completed',
        message: res.certificate
          ? `Certificate issued: ${res.certificate.certificateCode}`
          : `Course progress: ${res.progressPercent ?? 100}%`,
        tone: 'success',
      });
      await refreshAllLms();
    },
    onError: (err: unknown) => {
      void notifyError();
      setBusyLessonKey(null);
      showFloatingNotice({
        title: 'Update Failed',
        message: err instanceof Error ? err.message : 'Unable to mark lesson complete.',
        tone: 'danger',
      });
    },
  });

  const scormSyncMutation = useMutation({
    mutationFn: async (vars: { courseId: string; lessonId: string; version?: '1.2' | '2004' }) => {
      const current = await phase3Service.getScormCmi(vars.courseId, vars.lessonId);
      if (current.completed) {
        return current;
      }
      const is2004 = (vars.version || current.version) === '2004';
      const cmiPayload = is2004
        ? {
            'cmi.completion_status': 'completed',
            'cmi.success_status': 'passed',
            'cmi.score.scaled': '1.0',
          }
        : {
            'cmi.core.lesson_status': 'passed',
            'cmi.core.score.raw': '100',
          };
      return phase3Service.saveScormCmi(vars.courseId, vars.lessonId, { cmi: cmiPayload });
    },
    onMutate: (vars) => setBusyLessonKey(`${vars.courseId}:${vars.lessonId}`),
    onSuccess: async (res) => {
      void notifySuccess();
      setBusyLessonKey(null);
      showFloatingNotice({
        title: 'SCORM CMI Synced',
        message: `Status: ${res.lessonStatus || res.completionStatus || 'completed'}`,
        tone: 'success',
      });
      await refreshAllLms();
    },
    onError: (err: unknown) => {
      void notifyError();
      setBusyLessonKey(null);
      showFloatingNotice({
        title: 'SCORM Sync Failed',
        message: err instanceof Error ? err.message : 'Unable to sync SCORM progress.',
        tone: 'danger',
      });
    },
  });

  const startQuizMutation = useMutation({
    mutationFn: (vars: { courseId: string; lessonId: string }) =>
      phase3Service.startLmsQuiz(vars.courseId, vars.lessonId),
    onMutate: (vars) => setBusyLessonKey(`${vars.courseId}:${vars.lessonId}`),
    onSuccess: (quiz) => {
      impactLight();
      setBusyLessonKey(null);
      setActiveQuiz(quiz);
      setQuizAnswers({});
      setQuizResult(null);
    },
    onError: (err: unknown) => {
      void notifyError();
      setBusyLessonKey(null);
      showFloatingNotice({
        title: 'Quiz Unavailable',
        message: err instanceof Error ? err.message : 'Unable to start quiz right now.',
        tone: 'danger',
      });
    },
  });

  const submitQuizMutation = useMutation({
    mutationFn: () => {
      if (!activeQuiz) throw new Error('No active quiz session.');
      return phase3Service.submitLmsQuiz(activeQuiz.courseId, activeQuiz.lessonId, {
        sessionId: activeQuiz.sessionId,
        answers: quizAnswers,
      });
    },
    onSuccess: async (result) => {
      if (result.passed) void notifySuccess();
      else impactLight();
      setQuizResult(result);
      showFloatingNotice({
        title: result.passed ? 'Quiz Passed' : 'Quiz Graded',
        message: `Score: ${result.scorePercent}% (${result.correctCount}/${result.totalQuestions} correct)`,
        tone: result.passed ? 'success' : 'warning',
      });
      await refreshAllLms();
    },
    onError: (err: unknown) => {
      void notifyError();
      showFloatingNotice({
        title: 'Submission Failed',
        message: err instanceof Error ? err.message : 'Unable to grade quiz submission.',
        tone: 'danger',
      });
    },
  });

  const plans = plansQuery.data || [];
  const courses = coursesQuery.data || [];
  const certificates = certsQuery.data || [];

  const answeredCount = useMemo(() => {
    if (!activeQuiz) return 0;
    return activeQuiz.questions.filter((q) => quizAnswers[q.id] !== undefined).length;
  }, [activeQuiz, quizAnswers]);

  const openCourseFromPlan = (courseId: string) => {
    impactLight();
    setExpandedCourseId(courseId);
    setScope('courses');
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: 'Learning Plans & Quizzes' }} />

      <LiquidScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={plansQuery.isRefetching || coursesQuery.isRefetching || certsQuery.isRefetching}
            onRefresh={() => void refreshAllLms()}
          />
        }
      >
        <OfflineBanner />

        {/* Interactive Quiz Runner Takeover View */}
        {activeQuiz ? (
          <>
            <AppCard padding={16} style={styles.cardGap}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <AppText variant="h2">{activeQuiz.lessonTitle}</AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    {activeQuiz.courseTitle} · Attempt #{activeQuiz.attemptNumber}
                    {activeQuiz.maxAttempts > 0 ? ` of ${activeQuiz.maxAttempts}` : ''}
                  </AppText>
                </View>
                <AppBadge label={`Pass >= ${activeQuiz.passingScore}%`} tone="info" />
              </View>

              <View style={styles.rowBetween}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Answered {answeredCount} of {activeQuiz.questions.length}
                </AppText>
                <SpringPressable
                  accessibilityRole="button"
                  onPress={() => {
                    setActiveQuiz(null);
                    setQuizResult(null);
                  }}
                  style={[styles.exitQuizBtn, { backgroundColor: theme.bgSurfaceAlt }]}
                >
                  <AppSymbol name="xmark" size={14} color={theme.textPrimary} />
                  <AppText variant="captionSemiBold" color={theme.textPrimary}>
                    Close Quiz
                  </AppText>
                </SpringPressable>
              </View>
            </AppCard>

            {/* Instant Score & Certificate Result Card */}
            {quizResult ? (
              <AppCard padding={16} style={styles.cardGap}>
                <View style={styles.rowBetween}>
                  <View style={styles.rowCenterGap}>
                    <View
                      style={[
                        styles.iconCircle,
                        {
                          backgroundColor: quizResult.passed
                            ? theme.bgSuccessSoft
                            : theme.bgWarningSoft,
                        },
                      ]}
                    >
                      <AppSymbol
                        name={quizResult.passed ? 'trophy' : 'exclamationmark.triangle'}
                        size={19}
                        color={quizResult.passed ? theme.success : theme.warning}
                        filled
                      />
                    </View>
                    <View>
                      <AppText variant="h2">
                        {quizResult.passed ? 'Assessment Passed' : 'Score Below Threshold'}
                      </AppText>
                      <AppText variant="caption" color={theme.textSecondary}>
                        {quizResult.correctCount} of {quizResult.totalQuestions} questions correct
                      </AppText>
                    </View>
                  </View>
                  <AppBadge
                    label={`${quizResult.scorePercent}%`}
                    tone={quizResult.passed ? 'success' : 'warning'}
                  />
                </View>

                {quizResult.certificate ? (
                  <View
                    style={[
                      styles.certHighlight,
                      {
                        backgroundColor: theme.bgSuccessSoft,
                        borderColor: theme.success,
                      },
                    ]}
                  >
                    <AppSymbol name="award" size={20} color={theme.success} />
                    <View style={styles.flex}>
                      <AppText variant="bodySemiBold" color={theme.success}>
                        Certificate Issued · {quizResult.certificate.certificateCode}
                      </AppText>
                      <AppText variant="caption" color={theme.textSecondary}>
                        {quizResult.certificate.courseTitle} · Issued{' '}
                        {formatShortDate(quizResult.certificate.issuedAt)}
                      </AppText>
                    </View>
                  </View>
                ) : null}

                {(quizResult.breakdown || []).map((item, idx) => (
                  <View
                    key={item.questionId}
                    style={[
                      styles.breakdownRow,
                      {
                        backgroundColor: theme.bgCanvas,
                        borderColor: item.isCorrect ? theme.success : theme.danger,
                      },
                    ]}
                  >
                    <AppSymbol
                      name={item.isCorrect ? 'checkmark.circle' : 'xmark.circle'}
                      size={18}
                      filled
                      color={item.isCorrect ? theme.success : theme.danger}
                    />
                    <View style={styles.flex}>
                      <AppText variant="captionSemiBold">
                        Q{idx + 1}. {item.prompt}
                      </AppText>
                      {item.explanation ? (
                        <AppText variant="caption" color={theme.textSecondary}>
                          {item.explanation}
                        </AppText>
                      ) : null}
                    </View>
                  </View>
                ))}

                <AppButton
                  label="Back to Courses"
                  onPress={() => {
                    setActiveQuiz(null);
                    setQuizResult(null);
                  }}
                />
              </AppCard>
            ) : (
              <>
                {activeQuiz.questions.map((q, qIdx) => {
                  const chosen = quizAnswers[q.id];
                  return (
                    <AppCard key={q.id} padding={16} style={styles.cardGap}>
                      <View style={styles.rowBetween}>
                        <AppText variant="micro" color={theme.accentInfo}>
                          QUESTION {qIdx + 1} OF {activeQuiz.questions.length}
                        </AppText>
                        <AppBadge label={`${q.points} pt`} tone="neutral" />
                      </View>
                      <AppText variant="bodySemiBold">{q.prompt}</AppText>

                      <View style={styles.optionList}>
                        {q.options.map((optText, optIdx) => {
                          const selected = chosen === optIdx;
                          return (
                            <Pressable
                              key={`${q.id}-${optIdx}`}
                              accessibilityRole="radio"
                              accessibilityState={{ selected }}
                              onPress={() => {
                                impactLight();
                                setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
                              }}
                              style={[
                                styles.optionRow,
                                {
                                  backgroundColor: selected ? theme.bgInfoSoft : theme.bgCanvas,
                                  borderColor: selected ? PeekGlassTokens.cobalt : theme.border,
                                },
                              ]}
                            >
                              <AppSymbol
                                name={selected ? 'checkmark.circle' : 'circle'}
                                size={19}
                                filled={selected}
                                color={selected ? PeekGlassTokens.cobalt : theme.textMuted}
                              />
                              <AppText
                                variant="body"
                                color={selected ? theme.textPrimary : theme.textSecondary}
                                style={styles.flex}
                              >
                                {optText}
                              </AppText>
                            </Pressable>
                          );
                        })}
                      </View>
                    </AppCard>
                  );
                })}

                <AppButton
                  testID="lms-submit-quiz-btn"
                  label={
                    submitQuizMutation.isPending
                      ? 'Grading Assessment...'
                      : `Submit Quiz (${answeredCount}/${activeQuiz.questions.length})`
                  }
                  disabled={answeredCount === 0 || submitQuizMutation.isPending}
                  loading={submitQuizMutation.isPending}
                  onPress={() => submitQuizMutation.mutate()}
                  icon={<AppSymbol name="checkmark" size={16} color={theme.textOnBrand} weight="semibold" />}
                />
              </>
            )}
          </>
        ) : (
          <>
            <SegmentedControl<LmsViewScope>
              value={scope}
              onChange={setScope}
              options={[
                { key: 'plans', label: 'Plans', count: plans.length },
                { key: 'courses', label: 'Courses', count: courses.length },
                { key: 'certificates', label: 'Certs', count: certificates.length },
              ]}
            />

            {/* ── 1. ASSIGNED LEARNING PLANS ── */}
            {scope === 'plans' ? (
              plansQuery.isLoading ? (
                <ApprovalCardSkeleton count={3} />
              ) : plansQuery.isError ? (
                <ErrorState
                  message={
                    plansQuery.error instanceof Error
                      ? plansQuery.error.message
                      : 'Unable to load assigned learning plans.'
                  }
                  onRetry={() => void plansQuery.refetch()}
                />
              ) : plans.length === 0 ? (
                <EmptyState
                  illustration="assignments"
                  title="No Learning Plans Assigned"
                  message="Browse published courses and quizzes in the Courses tab."
                  actionLabel="Browse Courses"
                  onAction={() => setScope('courses')}
                />
              ) : (
                plans.map((plan: LearnerLearningPlan) => (
                  <AppCard key={plan.assignmentId} padding={16} style={styles.cardGap}>
                    <View style={styles.rowBetween}>
                      <View style={styles.flex}>
                        <AppText variant="h3">{plan.title}</AppText>
                        <AppText variant="caption" color={theme.textSecondary}>
                          {plan.matchedReason || `Trigger: ${plan.triggerType}`} ·{' '}
                          {plan.completedCoursesCount}/{plan.totalCoursesCount} courses done
                        </AppText>
                      </View>
                      <AppBadge
                        label={`${plan.overallProgressPercent}%`}
                        tone={plan.overallProgressPercent >= 100 ? 'success' : 'info'}
                      />
                    </View>

                    {/* Progress Bar */}
                    <View style={[styles.progressTrack, { backgroundColor: theme.bgSurfaceAlt }]}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            width: `${Math.min(100, Math.max(0, plan.overallProgressPercent))}%`,
                            backgroundColor:
                              plan.overallProgressPercent >= 100
                                ? theme.success
                                : PeekGlassTokens.cobalt,
                          },
                        ]}
                      />
                    </View>

                    {(plan.courses || []).map((pc) => (
                      <Pressable
                        key={pc.courseId}
                        accessibilityRole="button"
                        onPress={() => openCourseFromPlan(pc.courseId)}
                        style={[
                          styles.planCourseRow,
                          { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                        ]}
                      >
                        <View style={styles.flex}>
                          <AppText variant="bodySemiBold" numberOfLines={1}>
                            {pc.title}
                          </AppText>
                          <AppText variant="caption" color={pc.isOverdue ? theme.danger : theme.textSecondary}>
                            {pc.dueDate ? `Due ${formatShortDate(pc.dueDate)}` : 'Self-paced'}
                            {pc.isOverdue ? ' · Overdue' : ''} · {pc.progressPercent}%
                          </AppText>
                        </View>
                        <AppBadge
                          label={pc.courseCompleted ? 'DONE' : pc.isMandatory ? 'REQUIRED' : 'OPEN'}
                          tone={pc.courseCompleted ? 'success' : pc.isOverdue ? 'danger' : 'info'}
                        />
                        <AppSymbol name="chevron.right" size={14} color={theme.textMuted} />
                      </Pressable>
                    ))}
                  </AppCard>
                ))
              )
            ) : null}

            {/* ── 2. COURSES, SCORM PROGRESS & QUIZZES ── */}
            {scope === 'courses' ? (
              coursesQuery.isLoading ? (
                <ApprovalCardSkeleton count={3} />
              ) : coursesQuery.isError ? (
                <ErrorState
                  message={
                    coursesQuery.error instanceof Error
                      ? coursesQuery.error.message
                      : 'Unable to load LMS courses.'
                  }
                  onRetry={() => void coursesQuery.refetch()}
                />
              ) : courses.length === 0 ? (
                <EmptyState
                  illustration="assignments"
                  title="No Courses Published Yet"
                  message="Assigned and published corporate LMS courses will appear here."
                />
              ) : (
                courses.map((course: LearnerLmsCourse, cIdx: number) => {
                  const isOpen =
                    expandedCourseId === course.id ||
                    (expandedCourseId === null && cIdx === 0);
                  return (
                    <AppCard key={course.id} padding={16} style={styles.cardGap}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          impactLight();
                          setExpandedCourseId(isOpen ? '' : course.id);
                        }}
                        style={styles.courseHeadBtn}
                      >
                        <View style={[styles.iconCircle, { backgroundColor: theme.bgSuccessSoft }]}>
                          <AppSymbol name="graduationcap" size={19} color={theme.success} filled />
                        </View>
                        <View style={styles.flex}>
                          <AppText variant="h3" numberOfLines={2}>
                            {course.title}
                          </AppText>
                          <AppText variant="caption" color={theme.textSecondary}>
                            {course.category} · {course.estimatedMinutes}m · {course.progressPercent}% complete
                          </AppText>
                        </View>
                        <AppBadge
                          label={course.courseCompleted ? 'COMPLETED' : `${course.progressPercent}%`}
                          tone={course.courseCompleted ? 'success' : 'info'}
                        />
                      </Pressable>

                      <View style={[styles.progressTrack, { backgroundColor: theme.bgSurfaceAlt }]}>
                        <View
                          style={[
                            styles.progressFill,
                            {
                              width: `${Math.min(100, Math.max(0, course.progressPercent))}%`,
                              backgroundColor: course.courseCompleted
                                ? theme.success
                                : PeekGlassTokens.cobalt,
                            },
                          ]}
                        />
                      </View>

                      {course.certificate ? (
                        <View
                          style={[
                            styles.certHighlight,
                            { backgroundColor: theme.bgSuccessSoft, borderColor: theme.success },
                          ]}
                        >
                          <AppSymbol name="award" size={18} color={theme.success} />
                          <AppText variant="captionSemiBold" color={theme.success} style={styles.flex}>
                            Certificate {course.certificate.certificateCode} ·{' '}
                            {formatShortDate(course.certificate.issuedAt)}
                          </AppText>
                        </View>
                      ) : null}

                      {isOpen ? (
                        <View style={styles.lessonList}>
                          {(course.lessons || []).map((lesson) => {
                            const busy = busyLessonKey === `${course.id}:${lesson.id}`;
                            return (
                              <View
                                key={lesson.id}
                                style={[
                                  styles.lessonRow,
                                  { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                                ]}
                              >
                                <View style={styles.lessonLeft}>
                                  <View
                                    style={[
                                      styles.lessonIconBox,
                                      {
                                        backgroundColor: lesson.completed
                                          ? theme.bgSuccessSoft
                                          : theme.bgInfoSoft,
                                      },
                                    ]}
                                  >
                                    <AppSymbol
                                      name={lesson.completed ? 'checkmark' : lessonSymbol(lesson.type)}
                                      size={15}
                                      color={lesson.completed ? theme.success : theme.accentInfo}
                                      weight="semibold"
                                    />
                                  </View>
                                  <View style={styles.flex}>
                                    <AppText variant="bodySemiBold" numberOfLines={2}>
                                      {lesson.title}
                                    </AppText>
                                    <AppText variant="caption" color={theme.textSecondary}>
                                      {lesson.type === 'scorm_package'
                                        ? `SCORM ${lesson.scorm?.version || '1.2'} · ${lesson.scormStatus || 'not attempted'}${lesson.score != null ? ` (${lesson.score}%)` : ''}`
                                        : lesson.type === 'quiz'
                                          ? `Quiz · Pass >= ${lesson.quiz?.passingScore ?? course.passingScore}%${lesson.bestScore != null ? ` · Best ${lesson.bestScore}%` : ''}`
                                          : `${lesson.type.toUpperCase()} · ${lesson.durationMinutes} min`}
                                    </AppText>
                                  </View>
                                </View>

                                {lesson.type === 'quiz' ? (
                                  <SpringPressable
                                    testID={`lms-launch-quiz-${lesson.id}`}
                                    accessibilityRole="button"
                                    disabled={busy}
                                    onPress={() =>
                                      startQuizMutation.mutate({
                                        courseId: course.id,
                                        lessonId: lesson.id,
                                      })
                                    }
                                    style={[
                                      styles.lessonActionBtn,
                                      { backgroundColor: PeekGlassTokens.cobalt },
                                    ]}
                                  >
                                    <AppText variant="captionSemiBold" color="#FFFFFF">
                                      {busy ? '...' : lesson.passed ? 'Retake' : 'Start Quiz'}
                                    </AppText>
                                  </SpringPressable>
                                ) : lesson.type === 'scorm_package' ? (
                                  <SpringPressable
                                    accessibilityRole="button"
                                    disabled={busy}
                                    onPress={() =>
                                      scormSyncMutation.mutate({
                                        courseId: course.id,
                                        lessonId: lesson.id,
                                        version: lesson.scorm?.version,
                                      })
                                    }
                                    style={[
                                      styles.lessonActionBtn,
                                      {
                                        backgroundColor: lesson.completed
                                          ? theme.bgSuccessSoft
                                          : theme.bgInfoSoft,
                                      },
                                    ]}
                                  >
                                    <AppText
                                      variant="captionSemiBold"
                                      color={lesson.completed ? theme.success : theme.accentInfo}
                                    >
                                      {busy ? '...' : lesson.completed ? 'Synced' : 'Sync SCORM'}
                                    </AppText>
                                  </SpringPressable>
                                ) : (
                                  <SpringPressable
                                    accessibilityRole="button"
                                    disabled={busy || lesson.completed}
                                    onPress={() =>
                                      completeLessonMutation.mutate({
                                        courseId: course.id,
                                        lessonId: lesson.id,
                                      })
                                    }
                                    style={[
                                      styles.lessonActionBtn,
                                      {
                                        backgroundColor: lesson.completed
                                          ? theme.bgSuccessSoft
                                          : theme.bgBrandSoft,
                                      },
                                    ]}
                                  >
                                    <AppText
                                      variant="captionSemiBold"
                                      color={lesson.completed ? theme.success : theme.brandPrimary}
                                    >
                                      {busy ? '...' : lesson.completed ? 'Done' : 'Complete'}
                                    </AppText>
                                  </SpringPressable>
                                )}
                              </View>
                            );
                          })}
                        </View>
                      ) : null}
                    </AppCard>
                  );
                })
              )
            ) : null}

            {/* ── 3. CERTIFICATES ── */}
            {scope === 'certificates' ? (
              certsQuery.isLoading ? (
                <ApprovalCardSkeleton count={2} />
              ) : certificates.length === 0 ? (
                <EmptyState
                  illustration="assignments"
                  title="No Certificates Earned Yet"
                  message="Complete all required lessons and pass course quizzes to earn verifiable certificates."
                  actionLabel="View Courses"
                  onAction={() => setScope('courses')}
                />
              ) : (
                certificates.map((cert: LmsCertificate) => (
                  <AppCard key={cert.id} padding={16} style={styles.cardGap}>
                    <View style={styles.rowBetween}>
                      <View style={styles.rowCenterGap}>
                        <View style={[styles.iconCircle, { backgroundColor: theme.bgSuccessSoft }]}>
                          <AppSymbol name="award" size={20} color={theme.success} />
                        </View>
                        <View style={styles.flex}>
                          <AppText variant="h3">{cert.courseTitle}</AppText>
                          <AppText variant="caption" color={theme.textSecondary}>
                            Code: {cert.certificateCode} · Issued {formatShortDate(cert.issuedAt)}
                          </AppText>
                        </View>
                      </View>
                      {cert.scorePercent != null ? (
                        <AppBadge label={`${cert.scorePercent}%`} tone="success" />
                      ) : null}
                    </View>
                    <AppText variant="micro" color={theme.textMuted} numberOfLines={1}>
                      Verification Hash: {cert.verificationHash}
                    </AppText>
                  </AppCard>
                ))
              )
            ) : null}
          </>
        )}
      </LiquidScrollView>
      <LiquidGlassBackdrop />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 60,
    gap: 14,
  },
  cardGap: { gap: 12 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowCenterGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: concentricRadius(Radius.xl, 16),
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 8,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: 8,
    borderRadius: Radius.full,
  },
  planCourseRow: {
    minHeight: 52,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: concentricRadius(Radius.xl, 12),
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  courseHeadBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  certHighlight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  lessonList: {
    gap: 8,
  },
  lessonRow: {
    padding: 12,
    borderRadius: concentricRadius(Radius.xl, 12),
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  lessonLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  lessonIconBox: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lessonActionBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitQuizBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: Radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  optionList: {
    gap: 8,
  },
  optionRow: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: concentricRadius(Radius.xl, 12),
    borderCurve: 'continuous',
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  breakdownRow: {
    padding: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
});
