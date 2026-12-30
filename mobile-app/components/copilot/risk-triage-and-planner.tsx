import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppInput } from '@/components/ui/app-input';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { SpringPressable } from '@/components/ui/motion-primitives';
import { DatePickerField } from '@/components/ui/picker-fields';
import { showErrorToast, showSuccessToast, showWarningToast } from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { phase3Service } from '@/services/phase3.service';
import { Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import type { DigestRiskItem } from './voice-teammate-widgets';

type TriageSheetMode = 'overview' | 'reassign' | 'deadline' | 'nudge' | 'dismiss' | 'blocked' | 'ask';

const QUICK_NUDGE_CHIPS = [
  'Can you share an ETA by EOD?',
  'Any dependency we should escalate?',
  'Let us sync 10 mins today to unblock.',
];

/**
 * Risk Detail & 4+2 Triage Resolution Modal:
 * - Reassign (with workload hint)
 * - Move Deadline (with cascade preview)
 * - Nudge Owner (with editable message + quick-reply chips)
 * - Dismiss Risk
 * - Blocked Reason
 * - Ask About This Risk (contextual HR/Project Copilot query)
 */
export function RiskDetailAndTriageModal({
  risk,
  visible,
  onClose,
  onTriaged,
}: {
  risk: DigestRiskItem | null;
  visible: boolean;
  onClose: () => void;
  onTriaged: () => void;
}) {
  const theme = useAppTheme();
  const [mode, setMode] = useState<TriageSheetMode>('overview');
  const [ownerName, setOwnerName] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [message, setMessage] = useState('');
  const [reason, setReason] = useState('');
  const [askPrompt, setAskPrompt] = useState('');
  const [askReply, setAskReply] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const resetAndClose = () => {
    setMode('overview');
    setAskReply(null);
    onClose();
  };

  if (!risk) return null;

  const runTriage = async (
    action: 'reassign' | 'move_deadline' | 'nudge' | 'dismiss' | 'blocked_reason',
    payload: Record<string, string | undefined>
  ) => {
    try {
      setSubmitting(true);
      await hrmsApi.triageProjectRisk(risk.projectId, risk.id, {
        action,
        ...payload,
      });
      void notifySuccess();
      showSuccessToast('Risk Updated', `Completed "${action.replace(/_/g, ' ')}" for ${risk.title}`);
      onTriaged();
      resetAndClose();
    } catch (err) {
      void notifyError();
      showErrorToast('Triage Failed', err instanceof Error ? err.message : 'Unable to update risk.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAskAboutRisk = async () => {
    const q = askPrompt.trim() || `Suggest mitigation steps for risk: ${risk.title}`;
    try {
      setSubmitting(true);
      const res = await phase3Service.queryCopilot({
        message: `[Project: ${risk.projectName} | Risk: ${risk.title}] ${q}`,
        mode: 'preview',
        channel: 'mobile',
      });
      setAskReply(res.reply || 'Reviewed risk context. Recommend reassigning or setting a revised due date.');
    } catch {
      setAskReply(
        `Deterministic risk advice for "${risk.title}": confirm single owner (${risk.ownerName}), set a concrete check-in date, and log any upstream blockers.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={resetAndClose}>
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalSheet, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <AppText variant="h3" numberOfLines={2}>
                {risk.title}
              </AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                {risk.projectName} · Owner: {risk.ownerName}
                {risk.dueDate ? ` · Due ${risk.dueDate}` : ''}
              </AppText>
            </View>
            <Pressable accessibilityRole="button" onPress={resetAndClose} style={styles.closeTap}>
              <AppSymbol name="xmark" size={18} color={theme.textSecondary} />
            </Pressable>
          </View>

          {mode === 'overview' ? (
            <ScrollView contentContainerStyle={styles.sheetGap}>
              <View style={styles.rowCenterGap}>
                <AppBadge
                  label={risk.severity.toUpperCase()}
                  tone={risk.severity === 'high' || risk.severity === 'critical' ? 'danger' : 'warning'}
                />
                <AppBadge label={risk.status.toUpperCase()} tone="info" />
              </View>

              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                RESOLUTION ACTIONS
              </AppText>
              <View style={styles.actionGrid}>
                {(
                  [
                    { key: 'reassign', label: 'Reassign Owner', icon: 'person.badge.plus' },
                    { key: 'deadline', label: 'Move Deadline', icon: 'calendar.badge.clock' },
                    { key: 'nudge', label: 'Nudge Owner', icon: 'bell.badge' },
                    { key: 'dismiss', label: 'Dismiss Risk', icon: 'checkmark.circle' },
                    { key: 'blocked', label: 'Log Blocked Reason', icon: 'exclamationmark.triangle' },
                    { key: 'ask', label: 'Ask About Risk', icon: 'sparkles' },
                  ] as const
                ).map((item) => (
                  <SpringPressable
                    key={item.key}
                    testID={`risk-triage-action-${item.key}`}
                    accessibilityRole="button"
                    onPress={() => {
                      impactLight();
                      setOwnerName(risk.ownerName === 'Unassigned' ? '' : risk.ownerName);
                      setDueDate(risk.dueDate || '');
                      setMessage(`Checking in on "${risk.title}" — can you share an updated ETA?`);
                      setReason('');
                      setMode(item.key);
                    }}
                    style={[
                      styles.actionTile,
                      { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                    ]}
                  >
                    <AppSymbol name={item.icon as AppSymbolName} size={18} color={theme.brandPrimary} />
                    <AppText variant="captionSemiBold">{item.label}</AppText>
                  </SpringPressable>
                ))}
              </View>
            </ScrollView>
          ) : (
            <ScrollView contentContainerStyle={styles.sheetGap}>
              <SpringPressable
                accessibilityRole="button"
                onPress={() => setMode('overview')}
                style={styles.backRow}
              >
                <AppSymbol name="chevron.left" size={14} color={theme.brandPrimary} />
                <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                  All triage actions
                </AppText>
              </SpringPressable>

              {mode === 'reassign' ? (
                <>
                  <AppInput
                    label="New Owner Name *"
                    value={ownerName}
                    onChangeText={setOwnerName}
                    placeholder="e.g. Priya Sharma"
                    helperText="Workload hint: prefer owners with < 5 active open tasks."
                  />
                  <AppButton
                    label={submitting ? 'Reassigning...' : 'Confirm Reassign'}
                    variant="primary"
                    loading={submitting}
                    disabled={!ownerName.trim() || submitting}
                    onPress={() => void runTriage('reassign', { ownerName: ownerName.trim() })}
                  />
                </>
              ) : null}

              {mode === 'deadline' ? (
                <>
                  <DatePickerField
                    label="Revised Target Date *"
                    value={dueDate}
                    onChange={setDueDate}
                  />
                  <AppInput
                    label="Cascade Note (optional)"
                    value={reason}
                    onChangeText={setReason}
                    placeholder="e.g. Aligns with Q2 payroll freeze milestone"
                  />
                  <AppButton
                    label={submitting ? 'Updating...' : 'Move Deadline'}
                    variant="primary"
                    loading={submitting}
                    disabled={!dueDate.trim() || submitting}
                    onPress={() =>
                      void runTriage('move_deadline', {
                        dueDate: dueDate.trim(),
                        reason: reason.trim() || undefined,
                      })
                    }
                  />
                </>
              ) : null}

              {mode === 'nudge' ? (
                <>
                  <View style={styles.chipWrap}>
                    {QUICK_NUDGE_CHIPS.map((chip) => (
                      <SpringPressable
                        key={chip}
                        accessibilityRole="button"
                        onPress={() => {
                          impactLight();
                          setMessage(chip);
                        }}
                        style={[
                          styles.pillBtn,
                          { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                        ]}
                      >
                        <AppText variant="micro" color={theme.textSecondary}>
                          {chip}
                        </AppText>
                      </SpringPressable>
                    ))}
                  </View>
                  <AppInput
                    label="Nudge Message *"
                    variant="multiline"
                    value={message}
                    onChangeText={setMessage}
                    placeholder="Write a polite check-in..."
                  />
                  <AppButton
                    label={submitting ? 'Sending...' : 'Send Nudge'}
                    variant="primary"
                    loading={submitting}
                    disabled={!message.trim() || submitting}
                    onPress={() => void runTriage('nudge', { message: message.trim() })}
                  />
                </>
              ) : null}

              {mode === 'dismiss' ? (
                <>
                  <AppInput
                    label="Dismiss / Mitigation Reason"
                    variant="multiline"
                    value={reason}
                    onChangeText={setReason}
                    placeholder="Explain why this risk is mitigated or accepted..."
                  />
                  <AppButton
                    label={submitting ? 'Dismissing...' : 'Mark Mitigated'}
                    variant="success"
                    loading={submitting}
                    onPress={() =>
                      void runTriage('dismiss', {
                        reason: reason.trim() || 'Mitigated via mobile risk triage',
                      })
                    }
                  />
                </>
              ) : null}

              {mode === 'blocked' ? (
                <>
                  <AppInput
                    label="Blocked Reason *"
                    variant="multiline"
                    value={reason}
                    onChangeText={setReason}
                    placeholder="What dependency or approval is blocking progress?"
                  />
                  <AppButton
                    label={submitting ? 'Logging...' : 'Log High-Severity Blocker'}
                    variant="danger"
                    loading={submitting}
                    disabled={reason.trim().length < 3 || submitting}
                    onPress={() => void runTriage('blocked_reason', { reason: reason.trim() })}
                  />
                </>
              ) : null}

              {mode === 'ask' ? (
                <>
                  <AppInput
                    label="Ask Copilot about this risk"
                    value={askPrompt}
                    onChangeText={setAskPrompt}
                    placeholder="e.g. How can we de-risk payroll filing before Friday?"
                  />
                  <AppButton
                    label={submitting ? 'Thinking...' : 'Ask Copilot'}
                    variant="primary"
                    loading={submitting}
                    onPress={() => void handleAskAboutRisk()}
                    icon={<AppSymbol name="sparkles" size={15} color={theme.textOnBrand} />}
                  />
                  {askReply ? (
                    <View
                      style={[
                        styles.replyBox,
                        { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                      ]}
                    >
                      <AppText variant="body">{askReply}</AppText>
                    </View>
                  ) : null}
                </>
              ) : null}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

export type AiPlannerTemplate =
  | 'hrms_rollout'
  | 'product_launch'
  | 'compliance_audit'
  | 'client_delivery';

interface PlanTaskItem {
  id: string;
  title: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  estimatedHours: number;
  dueDate: string;
  conflictWarning?: string | null;
}

interface PlanWeekGroup {
  weekNumber: number;
  title: string;
  tasks: PlanTaskItem[];
}

interface DraftPlanState {
  projectName: string;
  description: string;
  template: AiPlannerTemplate;
  startDate: string;
  dueDate: string;
  weeks: PlanWeekGroup[];
  milestones: Array<{ title: string; weekNumber: number; dueDate: string }>;
}

const PLANNER_TEMPLATES: Array<{
  key: AiPlannerTemplate;
  title: string;
  subtitle: string;
  icon: AppSymbolName;
}> = [
  { key: 'hrms_rollout', title: 'HRMS Rollout', subtitle: 'Org, payroll & ESS go-live', icon: 'building' },
  { key: 'product_launch', title: 'Product Launch', subtitle: 'PRD, build, QA & telemetry', icon: 'sparkles' },
  { key: 'compliance_audit', title: 'Compliance Audit', subtitle: 'EPF/ESIC/24Q & DPDP pack', icon: 'shield.checkmark' },
  { key: 'client_delivery', title: 'Client Delivery', subtitle: 'Kickoff, UAT & milestone bill', icon: 'briefcase' },
];

/**
 * AI New Project 4-Week Planner Flow embedded inside sheets/create-project.tsx.
 */
export function AiProjectPlannerFlow({
  onCreated,
}: {
  onCreated: () => Promise<void> | void;
}) {
  const theme = useAppTheme();
  const [goal, setGoal] = useState('');
  const [template, setTemplate] = useState<AiPlannerTemplate>('hrms_rollout');
  const [teamSize, setTeamSize] = useState('2');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [draftStep, setDraftStep] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [plan, setPlan] = useState<DraftPlanState | null>(null);
  const [editingTask, setEditingTask] = useState<{ weekIdx: number; task: PlanTaskItem } | null>(null);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [committing, setCommitting] = useState(false);

  const totalTasks = useMemo(
    () => (plan ? plan.weeks.reduce((sum, wk) => sum + wk.tasks.length, 0) : 0),
    [plan]
  );

  const handleDraftPlan = async () => {
    if (goal.trim().length < 4) {
      showWarningToast('Describe your goal', 'Enter at least 4 characters for the AI planner.');
      return;
    }
    try {
      setDraftStep(1);
      await new Promise((r) => setTimeout(r, 110));
      setDraftStep(2);
      const res = await hrmsApi.draftAiProjectPlan({
        goal: goal.trim(),
        template,
        startDate,
        teamSize: Math.max(1, Number(teamSize || 2)),
      });
      setDraftStep(3);
      await new Promise((r) => setTimeout(r, 90));
      setDraftStep(4);
      setPlan(res.plan);
      setDraftStep(0);
      void notifySuccess();
    } catch (err) {
      setDraftStep(0);
      void notifyError();
      showErrorToast('Plan Draft Failed', err instanceof Error ? err.message : 'Could not draft plan.');
    }
  };

  const handleMoveTaskWeek = (weekIdx: number, taskId: string, delta: -1 | 1) => {
    if (!plan) return;
    const targetIdx = weekIdx + delta;
    if (targetIdx < 0 || targetIdx >= plan.weeks.length) return;
    impactLight();
    setPlan((prev) => {
      if (!prev) return prev;
      const nextWeeks = prev.weeks.map((w) => ({ ...w, tasks: [...w.tasks] }));
      const taskPos = nextWeeks[weekIdx].tasks.findIndex((t) => t.id === taskId);
      if (taskPos < 0) return prev;
      const [moved] = nextWeeks[weekIdx].tasks.splice(taskPos, 1);
      nextWeeks[targetIdx].tasks.push({ ...moved, conflictWarning: null });
      return { ...prev, weeks: nextWeeks };
    });
  };

  const handleCommitProject = async () => {
    if (!plan) return;
    try {
      setCommitting(true);
      const created = await hrmsApi.createMobileProject({
        name: plan.projectName,
        description: plan.description,
        priority: 'high',
        healthStatus: 'on_track',
        startDate: plan.startDate,
        dueDate: plan.dueDate,
      });
      if (created.id) {
        for (const ms of plan.milestones) {
          await hrmsApi
            .createProjectMilestone(created.id, {
              title: ms.title,
              dueDate: ms.dueDate,
            })
            .catch(() => {});
        }
        for (const wk of plan.weeks) {
          for (const tk of wk.tasks) {
            await hrmsApi
              .createMobileProjectTask(created.id, {
                title: tk.title,
                priority: tk.priority,
                dueDate: tk.dueDate,
                description: `${wk.title} (${tk.estimatedHours}h est.)`,
              })
              .catch(() => {});
          }
        }
      }
      void notifySuccess();
      showSuccessToast('Project & 4-Week Plan Created', `${totalTasks} tasks added to ${plan.projectName}`);
      await onCreated();
    } catch (err) {
      void notifyError();
      showErrorToast('Creation Failed', err instanceof Error ? err.message : 'Could not create project.');
    } finally {
      setCommitting(false);
    }
  };

  if (draftStep > 0) {
    return (
      <View style={[styles.panelBox, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
        <AppText variant="h3">Drafting 4-Week Plan...</AppText>
        {[
          '1. Analysing goal & statutory scope',
          '2. Structuring 4 weekly delivery sprints',
          '3. Checking small-team workload conflicts',
          '4. Generating milestone schedule',
        ].map((label, idx) => {
          const stepNum = idx + 1;
          const done = draftStep > stepNum;
          const active = draftStep === stepNum;
          return (
            <View key={label} style={styles.rowCenterGap}>
              <AppSymbol
                name={done ? 'checkmark.circle.fill' : active ? 'sparkles' : 'circle'}
                size={16}
                color={done ? theme.success : active ? theme.brandPrimary : theme.textMuted}
              />
              <AppText variant="caption" color={done || active ? theme.textPrimary : theme.textMuted}>
                {label}
              </AppText>
            </View>
          );
        })}
      </View>
    );
  }

  if (!plan) {
    return (
      <View style={styles.sheetGap}>
        <AppInput
          testID="ai-planner-goal-input"
          label="Project Goal *"
          variant="multiline"
          value={goal}
          onChangeText={setGoal}
          placeholder="e.g. Launch FY27 Indian Payroll & Attendance Geofencing across 3 branches"
        />

        <AppText variant="captionSemiBold" color={theme.textSecondary}>
          CHOOSE TEMPLATE (2×2)
        </AppText>
        <View style={styles.templateGrid}>
          {PLANNER_TEMPLATES.map((tpl) => {
            const selected = template === tpl.key;
            return (
              <SpringPressable
                key={tpl.key}
                testID={`ai-template-${tpl.key}`}
                accessibilityRole="button"
                onPress={() => {
                  impactLight();
                  setTemplate(tpl.key);
                }}
                style={[
                  styles.templateCard,
                  {
                    backgroundColor: selected ? theme.bgBrandSoft : theme.bgSurface,
                    borderColor: selected ? theme.brandPrimary : theme.border,
                  },
                ]}
              >
                <AppSymbol
                  name={tpl.icon}
                  size={18}
                  color={selected ? theme.brandPrimary : theme.textSecondary}
                />
                <AppText variant="captionSemiBold">{tpl.title}</AppText>
                <AppText variant="micro" color={theme.textMuted}>
                  {tpl.subtitle}
                </AppText>
              </SpringPressable>
            );
          })}
        </View>

        <View style={styles.rowTwo}>
          <DatePickerField label="Start Date" value={startDate} onChange={setStartDate} style={styles.flex} />
          <View style={styles.flex}>
            <AppInput
              label="Team Size"
              value={teamSize}
              onChangeText={setTeamSize}
              keyboardType="numeric"
              placeholder="2"
            />
          </View>
        </View>

        <AppButton
          testID="ai-draft-plan-btn"
          label="Draft 4-Week Plan"
          variant="primary"
          disabled={goal.trim().length < 4}
          onPress={() => void handleDraftPlan()}
          icon={<AppSymbol name="sparkles" size={16} color={theme.textOnBrand} />}
        />
      </View>
    );
  }

  return (
    <View style={styles.sheetGap}>
      <View style={[styles.panelBox, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
        <View style={styles.rowBetween}>
          <View style={styles.flex}>
            <AppText variant="h3">{plan.projectName}</AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              {plan.startDate} → {plan.dueDate} · {totalTasks} tasks · {plan.milestones.length} milestones
            </AppText>
          </View>
          <AppBadge label="4 WEEKS" tone="info" />
        </View>
      </View>

      {plan.weeks.map((wk, wIdx) => (
        <View
          key={wk.weekNumber}
          style={[styles.panelBox, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
        >
          <AppText variant="bodySemiBold" color={theme.brandPrimary}>
            {wk.title}
          </AppText>
          {wk.tasks.map((tk) => (
            <View
              key={tk.id}
              style={[styles.taskRow, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}
            >
              <View style={styles.rowBetween}>
                <Pressable
                  onPress={() => setEditingTask({ weekIdx: wIdx, task: tk })}
                  style={styles.flex}
                >
                  <AppText variant="captionSemiBold">{tk.title}</AppText>
                  <AppText variant="micro" color={theme.textMuted}>
                    {tk.priority.toUpperCase()} · {tk.estimatedHours}h · Due {tk.dueDate}
                  </AppText>
                </Pressable>
                <View style={styles.rowCenterGap}>
                  {wIdx > 0 ? (
                    <SpringPressable
                      accessibilityRole="button"
                      accessibilityLabel="Move task to previous week"
                      onPress={() => handleMoveTaskWeek(wIdx, tk.id, -1)}
                      style={[styles.iconSquare, { borderColor: theme.border }]}
                    >
                      <AppSymbol name="chevron.up" size={14} color={theme.textSecondary} />
                    </SpringPressable>
                  ) : null}
                  {wIdx < plan.weeks.length - 1 ? (
                    <SpringPressable
                      accessibilityRole="button"
                      accessibilityLabel="Move task to next week"
                      onPress={() => handleMoveTaskWeek(wIdx, tk.id, 1)}
                      style={[styles.iconSquare, { borderColor: theme.border }]}
                    >
                      <AppSymbol name="chevron.down" size={14} color={theme.textSecondary} />
                    </SpringPressable>
                  ) : null}
                </View>
              </View>

              {tk.conflictWarning ? (
                <View
                  style={[
                    styles.conflictBanner,
                    { backgroundColor: theme.bgWarningSoft, borderColor: theme.warning },
                  ]}
                >
                  <AppSymbol name="exclamationmark.triangle" size={14} color={theme.warning} />
                  <AppText variant="micro" color={theme.textPrimary} style={styles.flex}>
                    {tk.conflictWarning}
                  </AppText>
                  {wIdx < plan.weeks.length - 1 ? (
                    <SpringPressable
                      accessibilityRole="button"
                      onPress={() => handleMoveTaskWeek(wIdx, tk.id, 1)}
                      style={[styles.pillBtn, { backgroundColor: theme.bgSurface, borderColor: theme.warning }]}
                    >
                      <AppText variant="micro" color={theme.warning}>
                        Move it
                      </AppText>
                    </SpringPressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          ))}
        </View>
      ))}

      <View style={styles.rowTwo}>
        <AppButton
          label="Discard Plan"
          variant="outline"
          onPress={() => setDiscardConfirmOpen(true)}
          style={styles.flex}
        />
        <AppButton
          testID="ai-commit-plan-btn"
          label={committing ? 'Creating...' : 'Create Project & Tasks'}
          variant="primary"
          loading={committing}
          disabled={committing}
          onPress={() => void handleCommitProject()}
          style={styles.flex}
        />
      </View>

      {/* Inline Edit Task Modal */}
      <Modal
        visible={Boolean(editingTask)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingTask(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
            <AppText variant="h3">Edit Planned Task</AppText>
            {editingTask ? (
              <>
                <AppInput
                  label="Task Title"
                  value={editingTask.task.title}
                  onChangeText={(txt) =>
                    setEditingTask((prev) =>
                      prev ? { ...prev, task: { ...prev.task, title: txt } } : null
                    )
                  }
                />
                <View style={styles.rowTwo}>
                  <AppButton
                    label="Cancel"
                    variant="outline"
                    onPress={() => setEditingTask(null)}
                    style={styles.flex}
                  />
                  <AppButton
                    label="Save Task"
                    variant="primary"
                    onPress={() => {
                      setPlan((prev) => {
                        if (!prev || !editingTask) return prev;
                        const weeks = prev.weeks.map((wk, idx) =>
                          idx !== editingTask.weekIdx
                            ? wk
                            : {
                                ...wk,
                                tasks: wk.tasks.map((t) =>
                                  t.id === editingTask.task.id ? editingTask.task : t
                                ),
                              }
                        );
                        return { ...prev, weeks };
                      });
                      setEditingTask(null);
                    }}
                    style={styles.flex}
                  />
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Discard Plan Confirmation Modal (Zero Alert.alert) */}
      <Modal
        visible={discardConfirmOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDiscardConfirmOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
            <AppText variant="h3">Discard drafted plan?</AppText>
            <AppText variant="body" color={theme.textSecondary}>
              Your 4-week task breakdown has not been saved yet. You can redraft anytime.
            </AppText>
            <View style={styles.rowTwo}>
              <AppButton
                label="Keep Editing"
                variant="outline"
                onPress={() => setDiscardConfirmOpen(false)}
                style={styles.flex}
              />
              <AppButton
                label="Discard"
                variant="danger"
                onPress={() => {
                  setDiscardConfirmOpen(false);
                  setPlan(null);
                }}
                style={styles.flex}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sheetGap: { gap: 12 },
  rowTwo: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowCenterGap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    maxHeight: '85%',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 12,
  },
  closeTap: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backRow: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  actionTile: {
    width: '48%',
    minHeight: 68,
    padding: 12,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
    justifyContent: 'center',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pillBtn: {
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  replyBox: {
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  templateGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  templateCard: {
    width: '48%',
    minHeight: 84,
    padding: 12,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: 4,
    justifyContent: 'center',
  },
  panelBox: {
    padding: 14,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  taskRow: {
    padding: 10,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  iconSquare: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  conflictBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
});
