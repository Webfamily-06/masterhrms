import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { formatShortDate } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppInput } from '@/components/ui/app-input';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge, type BadgeTone } from '@/components/ui/badge';
import { CircularProgress } from '@/components/ui/circular-progress';
import { FilterChipBar } from '@/components/ui/filter-chip-bar';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { MorphSegmentedControl, SpringDraggableCard } from '@/components/ui/motion-primitives';
import { RadioCardGroup } from '@/components/ui/radio-card';
import { EmptyState } from '@/components/ui/state-view';
import { showErrorToast, showSuccessToast } from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  type MobileProjectActivityItem,
  type MobileProjectHealth,
  type MobileProjectMilestone,
  type MobileProjectOrgUser,
  type MobileProjectRisk,
  type MobileProjectSummary,
  type MobileProjectTask,
} from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { impactLight, impactMedium, notifyError, notifySuccess } from '@/utils/haptics';

export interface ProjectStatusColumn {
  key: string;
  label: string;
  color?: string;
  order?: number;
}

export const DEFAULT_PROJECT_COLUMNS: ProjectStatusColumn[] = [
  { key: 'todo', label: 'To Do', color: '#64748b', order: 0 },
  { key: 'in_progress', label: 'In Progress', color: '#d97706', order: 1 },
  { key: 'done', label: 'Done', color: '#059669', order: 2 },
];

export function resolveProjectColumns(project?: MobileProjectSummary | null): ProjectStatusColumn[] {
  const raw = (project as unknown as { taskStates?: ProjectStatusColumn[] } | null)?.taskStates;
  if (Array.isArray(raw) && raw.length > 0) {
    return [...raw].sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));
  }
  return DEFAULT_PROJECT_COLUMNS;
}

function priorityTone(p?: string): BadgeTone {
  const low = String(p || 'medium').toLowerCase();
  if (low === 'critical') return 'danger';
  if (low === 'high') return 'warning';
  if (low === 'low') return 'neutral';
  return 'info';
}

function healthStatusTone(status?: string): BadgeTone {
  if (status === 'off_track') return 'danger';
  if (status === 'at_risk') return 'warning';
  return 'success';
}

// =========================================================================
// TAB 1: LIST VIEW (Collapsible Status Accordions)
// =========================================================================
export function ProjectListAccordionView({
  columns,
  tasks,
  canEdit,
  onOpenTask,
  onMoveTask,
  onCreateInColumn,
}: {
  columns: ProjectStatusColumn[];
  tasks: MobileProjectTask[];
  canEdit: boolean;
  onOpenTask: (task: MobileProjectTask) => void;
  onMoveTask: (task: MobileProjectTask, nextStatus: string) => void;
  onCreateInColumn: (statusKey: string) => void;
}) {
  const theme = useAppTheme();
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const grouped = useMemo(() => {
    return columns.map((col) => {
      const items = tasks.filter((t) => String(t.status || 'todo').toLowerCase() === col.key.toLowerCase());
      return { col, items };
    });
  }, [columns, tasks]);

  if (tasks.length === 0) {
    return (
      <EmptyState
        compact
        illustration="assignments"
        title="No Project Tasks Yet"
        message="Create your first deliverable to populate the List, Kanban Board, and Timeline."
        actionLabel={canEdit ? 'New Task' : undefined}
        onAction={canEdit ? () => onCreateInColumn('todo') : undefined}
      />
    );
  }

  return (
    <View style={styles.stack}>
      {grouped.map(({ col, items }, colIdx) => {
        const isClosed = Boolean(collapsed[col.key]);
        const nextCol = columns[colIdx + 1];
        return (
          <View
            key={col.key}
            style={[styles.accordionCard, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
          >
            {/* Non-nested siblings: left Pressable toggles accordion, right Pressable adds task (0 nested <button> DOM warnings) */}
            <View style={styles.accordionHeader}>
              <Pressable
                testID={`project-list-accordion-${col.key}`}
                accessibilityRole="button"
                accessibilityState={{ expanded: !isClosed }}
                onPress={() => {
                  impactLight();
                  setCollapsed((prev) => ({ ...prev, [col.key]: !prev[col.key] }));
                }}
                style={styles.accordionTitlePress}
              >
                <View style={[styles.statusSectionPill, { borderColor: theme.border, backgroundColor: theme.bgCanvas }]}>
                  <View style={[styles.colDot, { backgroundColor: col.color || theme.brandPrimary }]} />
                  <AppText variant="captionSemiBold" color={theme.textPrimary}>
                    {col.label}
                  </AppText>
                </View>
                <AppText variant="caption" color={theme.textSecondary} tabular>
                  {items.length === 1 ? '1 task' : `${items.length} tasks`}
                </AppText>
                <View style={styles.flex} />
                <AppSymbol
                  name={isClosed ? 'chevron.down' : 'chevron.up'}
                  size={14}
                  color={theme.textMuted}
                />
              </Pressable>

              {canEdit ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Add task to ${col.label}`}
                  onPress={() => {
                    impactLight();
                    onCreateInColumn(col.key);
                  }}
                  style={styles.iconHit}
                >
                  <AppSymbol name="plus" size={16} color={theme.brandPrimary} weight="bold" />
                </Pressable>
              ) : null}
            </View>

            {!isClosed ? (
              items.length === 0 ? (
                <AppText variant="caption" color={theme.textMuted} style={styles.emptyColNote}>
                  No tasks in {col.label}.
                </AppText>
              ) : (
                <View style={styles.accordionBody}>
                  {items.map((task) => {
                    const assigneeText = task.assignees?.[0]?.name || task.assignee || 'Unassigned';
                    const subDone = (task.subtasks || []).filter((s) => s.done).length;
                    const subTotal = (task.subtasks || []).length;
                    const pct =
                      String(task.status || '').toLowerCase() === 'done'
                        ? 100
                        : subTotal > 0
                          ? Math.round((subDone / subTotal) * 100)
                          : String(task.status || '').toLowerCase() === 'in_progress'
                            ? 50
                            : 0;
                    return (
                      <SpringDraggableCard
                        key={task.id}
                        onSwipeRight={
                          canEdit && nextCol
                            ? () => onMoveTask(task, nextCol.key)
                            : undefined
                        }
                      >
                        <Pressable
                          testID={`project-task-row-${task.id}`}
                          accessibilityRole="button"
                          onPress={() => onOpenTask(task)}
                          style={[
                            styles.taskRowItem,
                            { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                          ]}
                        >
                          <View style={styles.rowGap}>
                            <AppBadge label={(task.priority || 'medium').toUpperCase()} tone={priorityTone(task.priority)} />
                            <AppBadge label={task.taskKey || 'TSK'} tone="info" />
                          </View>

                          <AppText variant="bodySemiBold" numberOfLines={2}>
                            {task.title}
                          </AppText>

                          {task.description || (canEdit && nextCol) ? (
                            <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                              {`↳ ${task.description || `Swipe right to move to ${nextCol?.label || 'next stage'}`}`}
                            </AppText>
                          ) : null}

                          <View style={[styles.taskMetaFooter, { borderTopColor: theme.border }]}>
                            <View style={styles.rowGap}>
                              <View style={[styles.miniAvatarCircle, { backgroundColor: theme.bgBrandSoft }]}>
                                <AppText variant="micro" color={theme.brandPrimary}>
                                  {assigneeText.slice(0, 1).toUpperCase()}
                                </AppText>
                              </View>
                              <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                                {assigneeText}
                              </AppText>
                            </View>

                            <View style={styles.rowGap}>
                              {task.dueDate ? (
                                <View style={styles.metaMini}>
                                  <AppSymbol name="calendar" size={12} color={theme.textMuted} />
                                  <AppText variant="micro" color={theme.textSecondary}>
                                    {formatShortDate(task.dueDate)}
                                  </AppText>
                                </View>
                              ) : null}
                              <View style={styles.metaMini}>
                                <CircularProgress
                                  progress={pct / 100}
                                  size={20}
                                  strokeWidth={2.5}
                                  color={pct >= 100 ? theme.success : theme.brandPrimary}
                                />
                                <AppText variant="micro" color={theme.brandPrimary} tabular>
                                  {`${pct}%`}
                                </AppText>
                              </View>
                            </View>
                          </View>
                        </Pressable>
                      </SpringDraggableCard>
                    );
                  })}
                </View>
              )
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

// =========================================================================
// TAB 2: KANBAN BOARD VIEW (Drag/Swipe + Explicit Move Sheet + Undo Toast)
// =========================================================================
export function ProjectKanbanBoardView({
  columns,
  tasks,
  canEdit,
  onOpenTask,
  onMoveTask,
  onCreateInColumn,
}: {
  columns: ProjectStatusColumn[];
  tasks: MobileProjectTask[];
  canEdit: boolean;
  onOpenTask: (task: MobileProjectTask) => void;
  onMoveTask: (task: MobileProjectTask, nextStatus: string) => void;
  onCreateInColumn: (statusKey: string) => void;
}) {
  const theme = useAppTheme();
  const [movingTask, setMovingTask] = useState<MobileProjectTask | null>(null);

  return (
    <View style={styles.stack}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.kanbanRow}
      >
        {columns.map((col, colIdx) => {
          const colTasks = tasks.filter(
            (t) => String(t.status || 'todo').toLowerCase() === col.key.toLowerCase()
          );
          const nextCol = columns[colIdx + 1];
          const prevCol = columns[colIdx - 1];

          return (
            <View
              key={col.key}
              testID={`kanban-column-${col.key}`}
              style={[
                styles.kanbanColumn,
                { backgroundColor: theme.bgSurface, borderColor: theme.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={styles.rowGap}>
                  <View style={[styles.colDot, { backgroundColor: col.color || theme.brandPrimary }]} />
                  <AppText variant="bodySemiBold">{col.label}</AppText>
                  <AppBadge label={String(colTasks.length)} tone="neutral" />
                </View>
                {canEdit ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Create task in ${col.label}`}
                    onPress={() => {
                      impactLight();
                      onCreateInColumn(col.key);
                    }}
                    style={styles.iconHit}
                  >
                    <AppSymbol name="plus" size={16} color={theme.brandPrimary} weight="bold" />
                  </Pressable>
                ) : null}
              </View>

              {colTasks.length === 0 ? (
                <View style={[styles.kanbanDropHint, { borderColor: theme.border }]}>
                  <AppText variant="caption" color={theme.textMuted}>
                    No cards in {col.label}
                  </AppText>
                </View>
              ) : (
                colTasks.map((task) => {
                  const subDone = (task.subtasks || []).filter((s) => s.done).length;
                  const subTotal = (task.subtasks || []).length;
                  return (
                    <SpringDraggableCard
                      key={task.id}
                      onSwipeRight={
                        canEdit && nextCol
                          ? () => {
                              impactMedium();
                              onMoveTask(task, nextCol.key);
                            }
                          : undefined
                      }
                      onSwipeLeft={
                        canEdit && prevCol
                          ? () => {
                              impactMedium();
                              onMoveTask(task, prevCol.key);
                            }
                          : undefined
                      }
                    >
                      <View
                        testID={`kanban-card-${task.id}`}
                        style={[
                          styles.kanbanCard,
                          { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                        ]}
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Open task ${task.title}`}
                          onPress={() => onOpenTask(task)}
                          style={{ gap: 8 }}
                        >
                          <View style={styles.rowBetween}>
                            <AppBadge label={task.taskKey || 'TSK'} tone="neutral" />
                            <AppBadge
                              label={(task.priority || 'medium').toUpperCase()}
                              tone={priorityTone(task.priority)}
                            />
                          </View>
                          <AppText variant="bodySemiBold" numberOfLines={2}>
                            {task.title}
                          </AppText>
                        </Pressable>
                        <View style={styles.rowBetween}>
                          <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                            {task.assignees?.[0]?.name || task.assignee || 'Unassigned'}
                            {subTotal > 0 ? ` · ${subDone}/${subTotal}` : ''}
                          </AppText>
                          {canEdit ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Move ${task.title} to another column`}
                              onPress={() => {
                                impactLight();
                                setMovingTask(task);
                              }}
                              style={[styles.movePill, { backgroundColor: theme.bgBrandSoft }]}
                            >
                              <AppText variant="micro" color={theme.brandPrimary}>
                                Move
                              </AppText>
                            </Pressable>
                          ) : null}
                        </View>
                      </View>
                    </SpringDraggableCard>
                  );
                })
              )}
            </View>
          );
        })}
      </ScrollView>

      {/* Accessible Tap Fallback Move Column Sheet */}
      <Modal
        visible={Boolean(movingTask)}
        transparent
        animationType="slide"
        onRequestClose={() => setMovingTask(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <AppText variant="h3" style={styles.flex} numberOfLines={1}>
                Move Task Column
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close move column sheet"
                onPress={() => setMovingTask(null)}
                style={styles.iconHit}
              >
                <AppSymbol name="xmark" size={18} color={theme.textPrimary} />
              </Pressable>
            </View>
            {movingTask ? (
              <>
                <AppText variant="caption" color={theme.textSecondary}>
                  {movingTask.title}
                </AppText>
                <RadioCardGroup
                  value={String(movingTask.status || 'todo')}
                  onChange={(nextStatus) => {
                    const target = movingTask;
                    setMovingTask(null);
                    if (nextStatus !== target.status) {
                      onMoveTask(target, nextStatus);
                    }
                  }}
                  options={columns.map((c) => ({
                    value: c.key,
                    title: c.label,
                    subtitle: `Move card into ${c.label} column`,
                  }))}
                />
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

// =========================================================================
// TAB 3: TIMELINE GANTT VIEW + MILESTONE DETAIL SHEET
// =========================================================================
export function ProjectGanttTimelineView({
  tasks,
  milestones,
  canEdit,
  onOpenTask,
  onInvoiceMilestone,
  onCreateMilestone,
}: {
  tasks: MobileProjectTask[];
  milestones: MobileProjectMilestone[];
  canEdit: boolean;
  onOpenTask: (task: MobileProjectTask) => void;
  onInvoiceMilestone: (milestoneId: string) => void;
  onCreateMilestone: (title: string, cost: number) => Promise<void>;
}) {
  const theme = useAppTheme();
  const [scale, setScale] = useState<'week' | 'month'>('week');
  const [selectedMilestone, setSelectedMilestone] = useState<MobileProjectMilestone | null>(null);
  const [addingMilestone, setAddingMilestone] = useState(false);
  const [msTitle, setMsTitle] = useState('');
  const [msCost, setMsCost] = useState('');
  const [msSaving, setMsSaving] = useState(false);

  const windowDays = scale === 'week' ? 14 : 30;
  const todayMs = useMemo(() => {
    const d = new Date();
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  }, []);
  const startWindowMs = todayMs - 3 * 86_400_000;
  const totalWindowMs = windowDays * 86_400_000;
  const todayPct = Math.round(((todayMs - startWindowMs) / totalWindowMs) * 100);

  const timelineTasks = useMemo(() => {
    return tasks.slice(0, 12).map((t) => {
      const endMs = t.dueDate ? new Date(t.dueDate).getTime() : todayMs + 4 * 86_400_000;
      const startMs = t.createdAt ? Math.min(new Date(t.createdAt).getTime(), endMs - 86_400_000) : endMs - 3 * 86_400_000;
      const leftPct = Math.max(0, Math.min(82, ((startMs - startWindowMs) / totalWindowMs) * 100));
      const rightPct = Math.max(leftPct + 14, Math.min(100, ((endMs - startWindowMs) / totalWindowMs) * 100));
      return {
        task: t,
        leftPct,
        widthPct: Math.max(14, rightPct - leftPct),
      };
    });
  }, [tasks, todayMs, startWindowMs, totalWindowMs]);

  const handleSaveMs = async () => {
    if (!msTitle.trim()) return;
    setMsSaving(true);
    try {
      await onCreateMilestone(msTitle.trim(), Number(msCost.replace(/,/g, '')) || 0);
      setMsTitle('');
      setMsCost('');
      setAddingMilestone(false);
    } finally {
      setMsSaving(false);
    }
  };

  return (
    <View style={styles.stack}>
      <View style={styles.rowBetween}>
        <AppText variant="cardTitle">Schedule & Milestones</AppText>
        <View style={{ width: 168 }}>
          <MorphSegmentedControl<'week' | 'month'>
            value={scale}
            onChange={setScale}
            options={[
              { value: 'week', label: '2 Weeks' },
              { value: 'month', label: 'Month' },
            ]}
          />
        </View>
      </View>

      {/* Milestones Strip with Diamond Markers */}
      <AppCard padding={14} style={styles.stack}>
        <View style={styles.rowBetween}>
          <AppText variant="captionSemiBold">Milestones ({milestones.length})</AppText>
          {canEdit ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                impactLight();
                setAddingMilestone((v) => !v);
              }}
              style={[styles.movePill, { backgroundColor: theme.bgBrandSoft }]}
            >
              <AppText variant="micro" color={theme.brandPrimary}>
                {addingMilestone ? 'Cancel' : '+ Milestone'}
              </AppText>
            </Pressable>
          ) : null}
        </View>

        {addingMilestone ? (
          <View style={styles.stack}>
            <AppInput
              label="Milestone Title"
              required
              value={msTitle}
              onChangeText={setMsTitle}
              placeholder="e.g. Phase 1 Go-Live Sign-off"
            />
            <AppInput
              variant="currency"
              label="Billing Amount (Optional)"
              value={msCost}
              onChangeText={setMsCost}
              placeholder="0"
            />
            <AppButton
              label={msSaving ? 'Adding...' : 'Add Milestone'}
              variant="primary"
              loading={msSaving}
              disabled={!msTitle.trim() || msSaving}
              onPress={() => void handleSaveMs()}
            />
          </View>
        ) : null}

        {milestones.length === 0 ? (
          <AppText variant="caption" color={theme.textMuted}>
            No milestones configured for this project yet.
          </AppText>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowGap}>
            {milestones.map((m) => (
              <Pressable
                key={m.id}
                testID={`milestone-diamond-${m.id}`}
                accessibilityRole="button"
                onPress={() => {
                  impactLight();
                  setSelectedMilestone(m);
                }}
                style={[styles.milestonePill, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}
              >
                <View style={[styles.diamondMarker, { backgroundColor: theme.brandPrimary }]} />
                <View>
                  <AppText variant="captionSemiBold" numberOfLines={1}>
                    {m.title}
                  </AppText>
                  <AppText variant="micro" color={theme.textSecondary}>
                    {m.dueDate ? formatShortDate(m.dueDate) : 'TBD'} · {String(m.status || 'open').toUpperCase()}
                  </AppText>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </AppCard>

      {/* Gantt Bar Chart */}
      <AppCard padding={14} style={styles.stack}>
        <View style={styles.rowBetween}>
          <AppText variant="captionSemiBold">Gantt Delivery Window</AppText>
          <AppBadge label="Today marker active" tone="success" />
        </View>

        {timelineTasks.length === 0 ? (
          <AppText variant="caption" color={theme.textMuted}>
            Add tasks with due dates to visualize schedule overlap.
          </AppText>
        ) : (
          <View style={styles.ganttWrap}>
            {timelineTasks.map(({ task, leftPct, widthPct }) => {
              const isDone = String(task.status || '').toLowerCase() === 'done';
              return (
                <Pressable
                  key={task.id}
                  accessibilityRole="button"
                  onPress={() => onOpenTask(task)}
                  style={styles.ganttRow}
                >
                  <AppText variant="caption" numberOfLines={1} style={styles.ganttLabel}>
                    {task.title}
                  </AppText>
                  <View style={[styles.ganttTrack, { backgroundColor: theme.bgSurfaceAlt }]}>
                    <View
                      style={[
                        styles.todayCursor,
                        { left: `${todayPct}%`, backgroundColor: theme.brandPrimary },
                      ]}
                    />
                    <View
                      style={[
                        styles.ganttBar,
                        {
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          backgroundColor: isDone ? theme.success : theme.accentInfo,
                        },
                      ]}
                    />
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </AppCard>

      {/* Milestone Detail Bottom Sheet */}
      <Modal
        visible={Boolean(selectedMilestone)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedMilestone(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <AppText variant="h3" style={styles.flex} numberOfLines={1}>
                {selectedMilestone?.title || 'Milestone'}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close milestone details"
                onPress={() => setSelectedMilestone(null)}
                style={styles.iconHit}
              >
                <AppSymbol name="xmark" size={18} color={theme.textPrimary} />
              </Pressable>
            </View>
            {selectedMilestone ? (
              <View style={styles.stack}>
                <View style={styles.rowBetween}>
                  <AppBadge label={String(selectedMilestone.status || 'OPEN').toUpperCase()} tone="info" />
                  <AppText variant="bodySemiBold" tabular>
                    ₹{Number(selectedMilestone.cost || 0).toLocaleString('en-IN')}
                  </AppText>
                </View>
                <AppText variant="caption" color={theme.textSecondary}>
                  Target Date: {selectedMilestone.dueDate ? formatShortDate(selectedMilestone.dueDate) : 'Not scheduled'}
                </AppText>
                {selectedMilestone.description ? (
                  <AppText variant="body">{selectedMilestone.description}</AppText>
                ) : null}
                {canEdit && !selectedMilestone.saleId && Number(selectedMilestone.cost || 0) > 0 ? (
                  <AppButton
                    label="Draft Invoice to Finance Ledger"
                    variant="primary"
                    onPress={() => {
                      const id = selectedMilestone.id;
                      setSelectedMilestone(null);
                      onInvoiceMilestone(id);
                    }}
                  />
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

// =========================================================================
// TAB 4: ACTIVITY FEED + PERSON FILTER SHEET
// =========================================================================
export function ProjectActivityFeedView({
  items,
  actors,
  selectedPerson,
  onSelectPerson,
}: {
  items: MobileProjectActivityItem[];
  actors: string[];
  selectedPerson: string;
  onSelectPerson: (person: string) => void;
}) {
  const theme = useAppTheme();
  const [filterOpen, setFilterOpen] = useState(false);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, MobileProjectActivityItem[]>();
    for (const item of items) {
      const list = map.get(item.dateGroup) || [];
      list.push(item);
      map.set(item.dateGroup, list);
    }
    return Array.from(map.entries());
  }, [items]);

  return (
    <View style={styles.stack}>
      <View style={styles.rowBetween}>
        <AppText variant="cardTitle">Project Activity</AppText>
        <Pressable
          testID="project-activity-person-filter"
          accessibilityRole="button"
          onPress={() => {
            impactLight();
            setFilterOpen(true);
          }}
          style={[styles.filterTrigger, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
        >
          <AppSymbol name="person.2" size={14} color={theme.brandPrimary} />
          <AppText variant="captionSemiBold" color={theme.brandPrimary}>
            {selectedPerson === 'all' ? 'All Members' : selectedPerson}
          </AppText>
        </Pressable>
      </View>

      {groupedByDate.length === 0 ? (
        <EmptyState
          compact
          title="No Activity Yet"
          message="Task updates, comments, milestones, and risks will stream here."
        />
      ) : (
        groupedByDate.map(([dateKey, entries]) => (
          <GroupedSection key={dateKey} header={formatShortDate(dateKey)} disableViewToggle>
            {entries.map((entry, idx) => (
              <GroupedRow
                key={entry.id}
                title={entry.actor}
                subtitle={entry.message}
                trailing={<AppBadge label={entry.kind.toUpperCase()} tone="neutral" />}
                isLast={idx === entries.length - 1}
              />
            ))}
          </GroupedSection>
        ))
      )}

      <Modal visible={filterOpen} transparent animationType="slide" onRequestClose={() => setFilterOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <AppText variant="h3">Filter Activity by Person</AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close person filter"
                onPress={() => setFilterOpen(false)}
                style={styles.iconHit}
              >
                <AppSymbol name="xmark" size={18} color={theme.textPrimary} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              <RadioCardGroup
                value={selectedPerson}
                onChange={(val) => {
                  onSelectPerson(val);
                  setFilterOpen(false);
                }}
                options={[
                  { value: 'all', title: 'All Project Members', subtitle: 'Show complete workspace feed' },
                  ...actors.map((a) => ({
                    value: a,
                    title: a,
                    subtitle: 'Filter updates by this member',
                  })),
                ]}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// =========================================================================
// TAB 5: HEALTH SCORE + 7-BAR SPARKLINE + WORKLOAD + RISKS
// =========================================================================
export function ProjectHealthView({
  health,
  risks,
  canEdit,
  onLogRisk,
}: {
  health: MobileProjectHealth | null;
  risks: MobileProjectRisk[];
  canEdit: boolean;
  onLogRisk: (payload: { title: string; type: string; severity: string }) => Promise<void>;
}) {
  const theme = useAppTheme();
  const [loggingRisk, setLoggingRisk] = useState(false);
  const [riskTitle, setRiskTitle] = useState('');
  const [riskType, setRiskType] = useState<'risk' | 'issue' | 'dependency'>('risk');
  const [riskSev, setRiskSev] = useState<'low' | 'medium' | 'high'>('high');
  const [savingRisk, setSavingRisk] = useState(false);

  const score = health?.score ?? 100;
  const status = health?.status ?? 'on_track';
  const velocity = health?.dailyVelocity || [];
  const maxBar = Math.max(1, ...velocity.map((v) => Math.max(v.completed, v.updated)));

  const handleSaveRisk = async () => {
    if (!riskTitle.trim()) return;
    setSavingRisk(true);
    try {
      await onLogRisk({ title: riskTitle.trim(), type: riskType, severity: riskSev });
      setRiskTitle('');
      setLoggingRisk(false);
    } finally {
      setSavingRisk(false);
    }
  };

  return (
    <View style={styles.stack}>
      <AppCard padding={16} style={styles.stack}>
        <View style={styles.rowBetween}>
          <View style={styles.flex}>
            <AppText variant="h3">Project Health Score</AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              Computed live from overdue, blocked, risk & workload data
            </AppText>
            <View style={{ marginTop: 8, alignSelf: 'flex-start' }}>
              <AppBadge
                label={status.replace('_', ' ').toUpperCase()}
                tone={healthStatusTone(status)}
              />
            </View>
          </View>
          <CircularProgress
            progress={score / 100}
            size={84}
            strokeWidth={8}
            color={
              status === 'off_track'
                ? theme.danger
                : status === 'at_risk'
                  ? theme.warning
                  : theme.brandPrimary
            }
            accessibilityLabel={`Project health score ${score} out of 100`}
          >
            <AppText variant="h3" tabular>{score}</AppText>
            <AppText variant="micro" color={theme.textSecondary}>/100</AppText>
          </CircularProgress>
        </View>

        {/* 4 Deterministic Health KPIs */}
        <View style={styles.kpiGrid}>
          {[
            { label: 'Overdue', val: health?.kpis.overdueTasks ?? 0, tone: theme.danger },
            { label: 'Blocked', val: health?.kpis.blockedTasks ?? 0, tone: theme.warning },
            { label: 'Overloaded', val: health?.kpis.overloadedMembers ?? 0, tone: theme.accentViolet },
            { label: 'Open Risks', val: health?.kpis.openRisks ?? risks.length, tone: theme.accentInfo },
          ].map((k) => (
            <View
              key={k.label}
              style={[styles.kpiTile, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}
            >
              <AppText variant="h3" color={k.val > 0 ? k.tone : theme.textPrimary} tabular>
                {k.val}
              </AppText>
              <AppText variant="micro" color={theme.textSecondary}>{k.label}</AppText>
            </View>
          ))}
        </View>

        {/* 7-Bar Velocity Sparkline */}
        {velocity.length > 0 ? (
          <View style={styles.sparkSection}>
            <AppText variant="captionSemiBold" color={theme.textSecondary}>
              7-Day Delivery Pulse (Completed & Updated Tasks)
            </AppText>
            <View style={styles.sparkRow}>
              {velocity.map((day) => {
                const count = Math.max(day.completed, day.updated);
                const heightPx = Math.max(8, Math.round((count / maxBar) * 52));
                return (
                  <View key={day.date} style={styles.sparkCol}>
                    <AppText variant="micro" color={theme.textSecondary} tabular>
                      {count}
                    </AppText>
                    <View
                      style={[
                        styles.sparkBar,
                        {
                          height: heightPx,
                          backgroundColor: day.completed > 0 ? theme.brandPrimary : theme.bgSurfaceAlt,
                        },
                      ]}
                    />
                    <AppText variant="micro" color={theme.textMuted}>
                      {day.label}
                    </AppText>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}
      </AppCard>

      {/* Workload Hints */}
      {health && health.workloadByPerson.length > 0 ? (
        <GroupedSection header="Team Workload Distribution" disableViewToggle>
          {health.workloadByPerson.slice(0, 8).map((w, idx) => (
            <GroupedRow
              key={w.key}
              title={w.name}
              subtitle={`${w.openTasks} open task(s)${w.overdueTasks > 0 ? ` · ${w.overdueTasks} overdue` : ''}`}
              trailing={
                <AppBadge
                  label={w.overloaded ? 'OVERLOADED' : 'BALANCED'}
                  tone={w.overloaded ? 'danger' : 'success'}
                />
              }
              isLast={idx === Math.min(health.workloadByPerson.length, 8) - 1}
            />
          ))}
        </GroupedSection>
      ) : null}

      {/* Active Risks & RAID Log */}
      <View style={styles.rowBetween}>
        <AppText variant="cardTitle">Active Risks & RAID ({risks.length})</AppText>
        {canEdit ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              impactLight();
              setLoggingRisk((v) => !v);
            }}
            style={[styles.movePill, { backgroundColor: theme.bgBrandSoft }]}
          >
            <AppText variant="micro" color={theme.brandPrimary}>
              {loggingRisk ? 'Cancel' : '+ Log Risk'}
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {loggingRisk ? (
        <AppCard padding={14} style={styles.stack}>
          <AppInput
            label="Risk / Blocker Description"
            required
            value={riskTitle}
            onChangeText={setRiskTitle}
            placeholder="e.g. Vendor payroll API sandbox approval pending"
          />
          <FilterChipBar<'risk' | 'issue' | 'dependency'>
            value={riskType}
            onChange={setRiskType}
            options={[
              { value: 'risk', label: 'Risk' },
              { value: 'issue', label: 'Issue' },
              { value: 'dependency', label: 'Dependency' },
            ]}
          />
          <FilterChipBar<'low' | 'medium' | 'high'>
            value={riskSev}
            onChange={setRiskSev}
            options={[
              { value: 'low', label: 'Low' },
              { value: 'medium', label: 'Medium' },
              { value: 'high', label: 'High' },
            ]}
          />
          <AppButton
            label={savingRisk ? 'Logging...' : 'Log Risk Entry'}
            variant="primary"
            loading={savingRisk}
            disabled={!riskTitle.trim() || savingRisk}
            onPress={() => void handleSaveRisk()}
          />
        </AppCard>
      ) : null}

      {risks.length === 0 ? (
        <EmptyState
          compact
          title="Zero Active Risks"
          message="This project has no logged risks or blockers."
        />
      ) : (
        <GroupedSection header="RAID Register" disableViewToggle>
          {risks.map((r, idx) => (
            <GroupedRow
              key={r.id}
              title={r.title}
              subtitle={`${String(r.type || 'risk').toUpperCase()} · ${String(r.status || 'open').toUpperCase()}`}
              trailing={
                <AppBadge
                  label={String(r.severity || 'medium').toUpperCase()}
                  tone={r.severity === 'high' || r.severity === 'critical' ? 'danger' : 'warning'}
                />
              }
              isLast={idx === risks.length - 1}
            />
          ))}
        </GroupedSection>
      )}
    </View>
  );
}

// =========================================================================
// PROJECT SETTINGS & ADD MEMBER SHEETS
// =========================================================================
export function ProjectSettingsSheet({
  visible,
  project,
  columns,
  canEdit,
  onClose,
  onOpenAddMember,
  onSaveMeta,
}: {
  visible: boolean;
  project: MobileProjectSummary | null;
  columns: ProjectStatusColumn[];
  canEdit: boolean;
  onClose: () => void;
  onOpenAddMember: () => void;
  onSaveMeta: (patch: Record<string, unknown>) => Promise<void>;
}) {
  const theme = useAppTheme();
  const [name, setName] = useState(project?.name || '');
  const [description, setDescription] = useState(project?.description || '');
  const [orderedCols, setOrderedCols] = useState<ProjectStatusColumn[]>(columns);
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (visible && project) {
      setName(project.name || '');
      setDescription(project.description || '');
      setOrderedCols(columns);
    }
  }, [visible, project, columns]);

  if (!project) return null;

  const moveCol = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= orderedCols.length) return;
    impactLight();
    const copy = [...orderedCols];
    const [picked] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, picked);
    setOrderedCols(copy.map((c, idx) => ({ ...c, order: idx })));
  };

  const handleSave = async () => {
    if (!name.trim()) {
      void notifyError();
      showErrorToast('Project name is required');
      return;
    }
    setSaving(true);
    try {
      await onSaveMeta({
        name: name.trim(),
        description: description.trim(),
        taskStates: orderedCols,
      });
      void notifySuccess();
      showSuccessToast('Project settings updated');
      onClose();
    } catch (err: unknown) {
      void notifyError();
      showErrorToast('Save failed', err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalSheet, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <View style={styles.rowBetween}>
            <AppText variant="h3">Project Settings</AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close project settings"
              onPress={onClose}
              style={styles.iconHit}
            >
              <AppSymbol name="xmark" size={18} color={theme.textPrimary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.stack} showsVerticalScrollIndicator={false}>
            <AppInput label="Project Name" required value={name} onChangeText={setName} editable={canEdit} />
            <AppInput
              variant="multiline"
              label="Brief / Description"
              value={description}
              onChangeText={setDescription}
              maxLength={400}
              showCounter
              editable={canEdit}
            />

            <View style={styles.rowBetween}>
              <AppText variant="captionSemiBold">Members ({project.members?.length || 0})</AppText>
              {canEdit ? (
                <Pressable
                  testID="project-settings-add-member-btn"
                  accessibilityRole="button"
                  onPress={() => {
                    onClose();
                    onOpenAddMember();
                  }}
                  style={[styles.movePill, { backgroundColor: theme.bgBrandSoft }]}
                >
                  <AppText variant="micro" color={theme.brandPrimary}>+ Add Member</AppText>
                </Pressable>
              ) : null}
            </View>

            <AppText variant="captionSemiBold">Kanban Status Columns (Reorder)</AppText>
            {orderedCols.map((col, idx) => (
              <View
                key={col.key}
                style={[styles.colReorderRow, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}
              >
                <View style={[styles.colDot, { backgroundColor: col.color || theme.brandPrimary }]} />
                <AppText variant="bodySemiBold" style={styles.flex}>{col.label}</AppText>
                {canEdit ? (
                  <View style={styles.rowGap}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Move ${col.label} up`}
                      disabled={idx === 0}
                      onPress={() => moveCol(idx, -1)}
                      style={[styles.iconHit, { opacity: idx === 0 ? 0.3 : 1 }]}
                    >
                      <AppSymbol name="chevron.up" size={15} color={theme.textPrimary} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Move ${col.label} down`}
                      disabled={idx === orderedCols.length - 1}
                      onPress={() => moveCol(idx, 1)}
                      style={[styles.iconHit, { opacity: idx === orderedCols.length - 1 ? 0.3 : 1 }]}
                    >
                      <AppSymbol name="chevron.down" size={15} color={theme.textPrimary} />
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ))}

            {canEdit ? (
              <>
                <AppButton
                  label={saving ? 'Saving...' : 'Save Settings'}
                  variant="primary"
                  loading={saving}
                  onPress={() => void handleSave()}
                />
                <AppButton
                  label={project.isArchived ? 'Unarchive Project' : 'Archive Project'}
                  variant="danger"
                  onPress={() =>
                    void onSaveMeta({ isArchived: !project.isArchived }).then(() => {
                      showSuccessToast(project.isArchived ? 'Project restored' : 'Project archived');
                      onClose();
                    })
                  }
                />
              </>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function AddProjectMemberSheet({
  visible,
  orgUsers,
  existingEmails,
  onClose,
  onAddMembers,
}: {
  visible: boolean;
  orgUsers: MobileProjectOrgUser[];
  existingEmails: string[];
  onClose: () => void;
  onAddMembers: (emails: string[], accessLevel: string) => Promise<void>;
}) {
  const theme = useAppTheme();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<'can_edit' | 'can_view' | 'admin'>('can_edit');
  const [selected, setSelected] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const existingSet = useMemo(() => new Set(existingEmails.map((e) => e.toLowerCase())), [existingEmails]);

  const candidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orgUsers.filter((u) => {
      if (!u.email || existingSet.has(u.email.toLowerCase())) return false;
      if (!q) return true;
      return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    });
  }, [orgUsers, existingSet, search]);

  const toggleEmail = (email: string) => {
    impactLight();
    setSelected((prev) =>
      prev.includes(email) ? prev.filter((e) => e !== email) : [...prev, email]
    );
  };

  const handleInvite = async () => {
    if (selected.length === 0) return;
    setSubmitting(true);
    try {
      await onAddMembers(selected, role);
      setSelected([]);
      setSearch('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalSheet, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <View style={styles.rowBetween}>
            <AppText variant="h3">Add Project Members</AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close add member sheet"
              onPress={onClose}
              style={styles.iconHit}
            >
              <AppSymbol name="xmark" size={18} color={theme.textPrimary} />
            </Pressable>
          </View>

          <AppInput
            variant="search"
            value={search}
            onChangeText={setSearch}
            placeholder="Search teammate by name or email..."
            clearable
          />

          <FilterChipBar<'can_edit' | 'can_view' | 'admin'>
            value={role}
            onChange={setRole}
            options={[
              { value: 'can_edit', label: 'Editor' },
              { value: 'can_view', label: 'Viewer' },
              { value: 'admin', label: 'Admin' },
            ]}
          />

          <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={styles.stack}>
            {candidates.length === 0 ? (
              <AppText variant="caption" color={theme.textMuted}>
                No additional teammates match your search.
              </AppText>
            ) : (
              candidates.slice(0, 20).map((u) => {
                const checked = selected.includes(u.email);
                return (
                  <Pressable
                    key={u.email}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    onPress={() => toggleEmail(u.email)}
                    style={[styles.colReorderRow, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}
                  >
                    <AppSymbol
                      name={checked ? 'checkmark.circle' : 'circle'}
                      size={20}
                      filled={checked}
                      color={checked ? theme.brandPrimary : theme.textMuted}
                    />
                    <View style={styles.flex}>
                      <AppText variant="bodySemiBold" numberOfLines={1}>{u.name}</AppText>
                      <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                        {u.email}
                      </AppText>
                    </View>
                  </Pressable>
                );
              })
            )}
          </ScrollView>

          <AppButton
            label={
              submitting
                ? 'Adding...'
                : selected.length > 0
                  ? `Add ${selected.length} Member${selected.length === 1 ? '' : 's'}`
                  : 'Select Members to Add'
            }
            variant="primary"
            disabled={selected.length === 0 || submitting}
            loading={submitting}
            onPress={() => void handleInvite()}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stack: { gap: 12 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  colDot: { width: 10, height: 10, borderRadius: 5 },
  iconHit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  accordionCard: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    paddingLeft: 12,
    paddingRight: 6,
  },
  accordionTitlePress: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
  },
  statusSectionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  accordionBody: { padding: 12, paddingTop: 2, gap: 10 },
  emptyColNote: { paddingHorizontal: 14, paddingBottom: 14 },
  taskRowItem: {
    padding: 14,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  taskMetaFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 8,
    marginTop: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  miniAvatarCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaMini: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  kanbanRow: { gap: 12, paddingBottom: 8 },
  kanbanColumn: {
    width: 280,
    padding: 12,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  kanbanDropHint: {
    padding: 20,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
  },
  kanbanCard: {
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  movePill: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: Radius.full,
    justifyContent: 'center',
  },
  milestonePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 220,
  },
  diamondMarker: {
    width: 12,
    height: 12,
    transform: [{ rotate: '45deg' }],
    borderRadius: 2,
  },
  ganttWrap: { gap: 10 },
  ganttRow: { gap: 4 },
  ganttLabel: { fontSize: 13 },
  ganttTrack: {
    height: 18,
    borderRadius: Radius.full,
    position: 'relative',
    overflow: 'hidden',
  },
  todayCursor: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    zIndex: 2,
  },
  ganttBar: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    borderRadius: Radius.full,
  },
  filterTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  kpiGrid: { flexDirection: 'row', gap: 8 },
  kpiTile: {
    flex: 1,
    padding: 10,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 2,
  },
  sparkSection: { gap: 10, marginTop: 4 },
  sparkRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 86,
    paddingTop: 12,
  },
  sparkCol: { flex: 1, alignItems: 'center', gap: 4 },
  sparkBar: { width: 18, borderRadius: 6 },
  colReorderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 12,
    paddingRight: 4,
    minHeight: 48,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    gap: 14,
    maxHeight: '88%',
  },
});
