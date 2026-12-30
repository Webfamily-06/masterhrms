import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { asNum, asStr, formatShortDate } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppInput } from '@/components/ui/app-input';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { FilterChipBar } from '@/components/ui/filter-chip-bar';
import { DatePickerField } from '@/components/ui/picker-fields';
import { showErrorToast, showSuccessToast } from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { impactLight, impactMedium, notifyError, notifySuccess } from '@/utils/haptics';

export interface WorkspaceTaskChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface WorkspaceTaskCommentItem {
  id: string;
  author: string;
  text: string;
  createdAt?: string;
}

export interface WorkspaceTaskAssignee {
  id: string;
  name?: string;
  email?: string;
  avatar?: string | null;
}

export interface WorkspaceTaskItem {
  id: string;
  title: string;
  description: string;
  tag: string;
  project: string;
  completed: boolean;
  priority: string;
  progress: number;
  dueDate?: string;
  dueBucket: 'due_soon' | 'upcoming' | 'overdue' | 'completed';
  daysUntilDue: number | null;
  checklist: WorkspaceTaskChecklistItem[];
  comments: WorkspaceTaskCommentItem[];
  assignees: WorkspaceTaskAssignee[];
}

export interface WorkspaceTaskFolder {
  id: string;
  name: string;
  color: string;
  isSystem?: boolean;
}

export function normalizeWorkspaceTask(row: Record<string, unknown>, idx: number): WorkspaceTaskItem {
  const statusStr = asStr(row.status).toLowerCase();
  const completed =
    typeof row.completed === 'boolean'
      ? row.completed
      : statusStr === 'done' || statusStr === 'completed';

  const checklistRaw = Array.isArray(row.checklist)
    ? (row.checklist as Record<string, unknown>[])
    : Array.isArray(row.subtasks)
      ? (row.subtasks as Record<string, unknown>[])
      : [];
  const checklist: WorkspaceTaskChecklistItem[] = checklistRaw.map((c, cIdx) => ({
    id: asStr(c.id, `sub-${cIdx}`),
    text: asStr(c.text || c.title, 'Subtask'),
    done: Boolean(c.done),
  }));

  const commentsRaw = Array.isArray(row.comments) ? (row.comments as Record<string, unknown>[]) : [];
  const comments: WorkspaceTaskCommentItem[] = commentsRaw.map((c, cIdx) => ({
    id: asStr(c.id, `cmt-${cIdx}`),
    author: asStr(c.author, 'Teammate'),
    text: asStr(c.text || c.content),
    createdAt: asStr(c.createdAt) || undefined,
  }));

  const assigneesRaw = Array.isArray(row.assignees) ? (row.assignees as Record<string, unknown>[]) : [];
  const assignees: WorkspaceTaskAssignee[] = assigneesRaw.map((a, aIdx) => ({
    id: asStr(a.id, `asg-${aIdx}`),
    name: asStr(a.name || a.email, 'Member'),
    email: asStr(a.email) || undefined,
    avatar: typeof a.avatar === 'string' ? a.avatar : null,
  }));

  const progressFromChecklist =
    checklist.length > 0
      ? Math.round((checklist.filter((c) => c.done).length / checklist.length) * 100)
      : null;
  const progressRaw =
    typeof row.progress === 'number'
      ? row.progress
      : progressFromChecklist !== null
        ? progressFromChecklist
        : completed
          ? 100
          : 0;

  const dueDate = typeof row.dueDate === 'string' && row.dueDate ? row.dueDate : undefined;
  let daysUntilDue: number | null = typeof row.daysUntilDue === 'number' ? row.daysUntilDue : null;
  if (daysUntilDue === null && dueDate) {
    const parsed = new Date(dueDate);
    if (!Number.isNaN(parsed.getTime())) {
      const now = new Date();
      const dUtc = Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate());
      const nUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
      daysUntilDue = Math.round((dUtc - nUtc) / 86_400_000);
    }
  }

  let dueBucket: WorkspaceTaskItem['dueBucket'] = 'upcoming';
  const rawBucket = asStr(row.dueBucket).toLowerCase();
  if (
    rawBucket === 'due_soon' ||
    rawBucket === 'upcoming' ||
    rawBucket === 'overdue' ||
    rawBucket === 'completed'
  ) {
    dueBucket = rawBucket;
  } else if (completed) {
    dueBucket = 'completed';
  } else if (daysUntilDue !== null && daysUntilDue < 0) {
    dueBucket = 'overdue';
  } else if (daysUntilDue !== null && daysUntilDue <= 3) {
    dueBucket = 'due_soon';
  }

  const tag = asStr(row.tag || row.category, 'internal').toLowerCase();
  return {
    id: asStr(row.id) || asStr(row._id) || `tk-${idx}`,
    title: asStr(row.title) || asStr(row.name, 'Untitled Task'),
    description: asStr(row.description),
    tag,
    project: asStr(row.projectName) || tag.toUpperCase(),
    completed,
    priority: asStr(row.priority, 'medium').toUpperCase(),
    progress: Math.max(0, Math.min(100, asNum(progressRaw, 0))),
    dueDate,
    dueBucket,
    daysUntilDue,
    checklist,
    comments,
    assignees,
  };
}

export function formatDueCountdown(daysUntilDue: number | null, completed: boolean): {
  label: string;
  tone: 'success' | 'danger' | 'warning' | 'info' | 'neutral';
} {
  if (completed) return { label: 'Completed', tone: 'success' };
  if (daysUntilDue === null) return { label: 'No due date', tone: 'neutral' };
  if (daysUntilDue < 0) {
    const abs = Math.abs(daysUntilDue);
    return { label: `Overdue ${abs}d`, tone: 'danger' };
  }
  if (daysUntilDue === 0) return { label: 'Due Today', tone: 'warning' };
  if (daysUntilDue === 1) return { label: 'Due Tomorrow', tone: 'warning' };
  if (daysUntilDue <= 3) return { label: `In ${daysUntilDue} days`, tone: 'info' };
  return { label: `${daysUntilDue}d left`, tone: 'neutral' };
}

function getFolderSymbol(folderId: string): AppSymbolName {
  const id = folderId.toLowerCase();
  if (id.includes('project') || id.includes('business')) return 'briefcase';
  if (id.includes('meeting') || id.includes('personal')) return 'person';
  if (id.includes('remind')) return 'bell';
  if (id.includes('research')) return 'sparkles';
  if (id.includes('operat') || id.includes('hr')) return 'person.2';
  return 'building';
}

const REFERENCE_FOLDER_PALETTE = [
  '#6C63FF', // Work — Vivid Indigo/Violet (Reference Task/Tasks.png)
  '#F5B700', // Business/Projects — Warm Amber Gold (Reference Task/Tasks.png)
  '#059669', // Personal/Meetings — MasterHRMS Emerald (Reference Task/Tasks.png)
  '#0284C7', // Operations/HR — Sky Cobalt
] as const;

export function TaskFolderGrid({
  folders,
  folderCounts,
  selectedFolderId,
  onSelectFolder,
  onCreateFolder,
}: {
  folders: WorkspaceTaskFolder[];
  folderCounts: Record<string, { total: number; open: number; overdue: number; completed: number }>;
  selectedFolderId: string | null;
  onSelectFolder: (folderId: string | null) => void;
  onCreateFolder: (name: string) => Promise<void>;
}) {
  const theme = useAppTheme();
  const [creating, setCreating] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [savingFolder, setSavingFolder] = useState(false);
  const [folderErr, setFolderErr] = useState<string | null>(null);

  const handleSaveFolder = async () => {
    const trimmed = newFolderName.trim();
    if (trimmed.length < 2) {
      setFolderErr('Folder name must be at least 2 characters.');
      void notifyError();
      return;
    }
    setSavingFolder(true);
    setFolderErr(null);
    try {
      await onCreateFolder(trimmed);
      setNewFolderName('');
      setCreating(false);
    } catch (err: unknown) {
      setFolderErr(err instanceof Error ? err.message : 'Unable to create folder.');
    } finally {
      setSavingFolder(false);
    }
  };

  return (
    <View style={styles.folderSection}>
      <View style={styles.folderGrid}>
        {folders.slice(0, 3).map((folder, idx) => {
          const stat = folderCounts[folder.id.toLowerCase()] || {
            total: 0,
            open: 0,
            overdue: 0,
            completed: 0,
          };
          const active = selectedFolderId === folder.id;
          const cardColor = REFERENCE_FOLDER_PALETTE[idx % REFERENCE_FOLDER_PALETTE.length];
          const remainingCount = stat.open;
          return (
            <Pressable
              key={folder.id}
              testID={`task-folder-card-${folder.id}`}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                impactLight();
                onSelectFolder(active ? null : folder.id);
              }}
              style={[
                styles.folderCard,
                {
                  backgroundColor: cardColor,
                  borderColor: active ? theme.textPrimary : 'transparent',
                },
              ]}
            >
              {/* Signature inverted white circular arrow corner cutout (Task/Tasks.png) */}
              <View
                style={[
                  styles.folderNotchCollar,
                  { backgroundColor: theme.bgCanvas },
                ]}
              >
                <View style={[styles.folderArrowCircle, { backgroundColor: theme.bgSurface }]}>
                  <AppSymbol
                    name="arrow.up.right"
                    size={16}
                    color={theme.textPrimary}
                    weight="semibold"
                  />
                </View>
              </View>

              <View style={styles.folderTopIcon}>
                <AppSymbol
                  name={getFolderSymbol(folder.id)}
                  size={22}
                  color="#FFFFFF"
                  weight="medium"
                />
              </View>

              <View style={styles.folderBottomMeta}>
                <AppText variant="h3" color="#FFFFFF" numberOfLines={1}>
                  {folder.name}
                </AppText>
                <AppText variant="micro" color="rgba(255,255,255,0.9)" numberOfLines={1}>
                  {remainingCount === 1 ? '1 remaining task' : `${remainingCount} remaining tasks`}
                </AppText>
              </View>
            </Pressable>
          );
        })}

        <Pressable
          testID="task-folder-add-btn"
          accessibilityRole="button"
          accessibilityLabel="Create new task folder"
          onPress={() => {
            impactLight();
            setCreating(true);
          }}
          style={[
            styles.folderCard,
            styles.newFolderCard,
            { backgroundColor: theme.bgSurface, borderColor: theme.border },
          ]}
        >
          <View style={[styles.addFolderPlusCircle, { backgroundColor: theme.bgSurfaceAlt }]}>
            <AppSymbol name="plus" size={24} color={theme.textPrimary} weight="medium" />
          </View>
        </Pressable>
      </View>

      <Modal visible={creating} transparent animationType="fade" onRequestClose={() => setCreating(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <AppText variant="h3">Create Task Folder</AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close new folder dialog"
                onPress={() => setCreating(false)}
                style={styles.closeBtn}
              >
                <AppSymbol name="xmark" size={18} color={theme.textPrimary} />
              </Pressable>
            </View>
            <AppInput
              label="Folder Name"
              required
              value={newFolderName}
              onChangeText={(v) => {
                setNewFolderName(v);
                if (folderErr) setFolderErr(null);
              }}
              placeholder="e.g. Payroll Q4 / Recruitment"
              maxLength={40}
              error={folderErr}
            />
            <AppButton
              label={savingFolder ? 'Creating...' : 'Create Folder'}
              variant="primary"
              loading={savingFolder}
              onPress={() => void handleSaveFolder()}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

export const RichTaskCard = React.memo(function RichTaskCard({
  task,
  onPress,
  onToggleComplete,
}: {
  task: WorkspaceTaskItem;
  onPress: (task: WorkspaceTaskItem) => void;
  onToggleComplete: (task: WorkspaceTaskItem) => void;
}) {
  const theme = useAppTheme();
  const countdown = formatDueCountdown(task.daysUntilDue, task.completed);
  const doneSubs = task.checklist.filter((c) => c.done).length;
  const totalSubs = task.checklist.length;
  const timeLabel = task.dueDate ? formatShortDate(task.dueDate) : countdown.label;

  return (
    <View
      testID={`rich-task-card-${task.id}`}
      style={[
        styles.richCard,
        {
          backgroundColor: theme.bgSurface,
          borderColor: task.dueBucket === 'overdue' && !task.completed ? theme.danger : theme.border,
        },
      ]}
    >
      {/* Top clickable body (avoids nested <button> DOM warning with sibling check ring) */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open task ${task.title}`}
        onPress={() => {
          impactLight();
          onPress(task);
        }}
        style={styles.richCardMainPress}
      >
        <View style={styles.rowBetween}>
          <View style={styles.metaPill}>
            <AppSymbol
              name="clock"
              size={14}
              color={task.dueBucket === 'overdue' && !task.completed ? theme.danger : theme.textSecondary}
            />
            <AppText
              variant="caption"
              color={task.dueBucket === 'overdue' && !task.completed ? theme.danger : theme.textSecondary}
            >
              {timeLabel}
            </AppText>
          </View>

          {task.assignees.length > 0 ? (
            <View style={styles.avatarStack}>
              {task.assignees.length > 3 ? (
                <View
                  style={[
                    styles.avatarOverflowBadge,
                    { borderColor: theme.bgSurface },
                  ]}
                >
                  <AppText variant="micro" color="#111827">
                    +{task.assignees.length - 3}
                  </AppText>
                </View>
              ) : null}
              {task.assignees.slice(0, 3).map((a, idx) => (
                <View
                  key={a.id || String(idx)}
                  style={[
                    styles.avatarChip,
                    {
                      backgroundColor:
                        idx === 0 ? '#DBEAFE' : idx === 1 ? '#D1FAE5' : '#FEF3C7',
                      borderColor: theme.bgSurface,
                      marginLeft: idx === 0 && task.assignees.length <= 3 ? 0 : -8,
                    },
                  ]}
                >
                  <AppText variant="micro" color="#111827">
                    {(a.name || 'M').slice(0, 1).toUpperCase()}
                  </AppText>
                </View>
              ))}
            </View>
          ) : (
            <AppBadge label={task.project} tone="info" />
          )}
        </View>

        <AppText
          variant="h3"
          numberOfLines={2}
          color={task.completed ? theme.textMuted : theme.textPrimary}
          style={task.completed ? styles.strikethrough : undefined}
        >
          {task.title}
        </AppText>

        {task.description ? (
          <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
            {task.description}
          </AppText>
        ) : null}
      </Pressable>

      {/* Bottom Meta Pills + Signature Bottom-Right Circular Check Ring (Task/Tasks.png) */}
      <View style={styles.richFooterRow}>
        <View style={styles.metaStrip}>
          <View style={[styles.softPillChip, { backgroundColor: theme.bgBrandSoft }]}>
            <AppSymbol name="checklist" size={14} color={theme.brandPrimary} />
            <AppText variant="captionSemiBold" color={theme.brandPrimary} tabular>
              {totalSubs > 0 ? `${doneSubs}/${totalSubs}` : `${task.progress}%`}
            </AppText>
          </View>
          <View style={[styles.softPillChip, { backgroundColor: theme.bgBrandSoft }]}>
            <AppSymbol name="bubble" size={14} color={theme.brandPrimary} />
            <AppText variant="captionSemiBold" color={theme.brandPrimary} tabular>
              {String(task.comments.length)}
            </AppText>
          </View>
          {task.priority === 'URGENT' || task.priority === 'HIGH' ? (
            <AppBadge label={task.priority} tone="danger" />
          ) : null}
        </View>

        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: task.completed }}
          accessibilityLabel={task.completed ? `Reopen ${task.title}` : `Complete ${task.title}`}
          onPress={() => {
            impactMedium();
            onToggleComplete(task);
          }}
          style={[
            styles.circularCheckRing,
            {
              borderColor: task.completed ? theme.success : theme.brandPrimary,
              backgroundColor: task.completed ? theme.success : 'transparent',
            },
          ]}
        >
          {task.completed ? (
            <AppSymbol name="checkmark" size={20} color="#FFFFFF" weight="bold" />
          ) : null}
        </Pressable>
      </View>
    </View>
  );
});

export function QuickCreateFabPopup({
  onAddTask,
  onAddProject,
  onScheduleMeeting,
}: {
  onAddTask: () => void;
  onAddProject: () => void;
  onScheduleMeeting: () => void;
}) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const progress = useSharedValue(0);

  useEffect(() => {
    const target = open ? 1 : 0;
    if (reducedMotion) {
      progress.set(withTiming(target, { duration: 120 }));
    } else {
      progress.set(withSpring(target, { damping: 20, stiffness: 260 }));
    }
  }, [open, progress, reducedMotion]);

  const fabIconStyle = useAnimatedStyle(() => ({
    transform: reducedMotion ? [] : [{ rotate: `${progress.get() * 45}deg` }],
  }));

  const actions = [
    {
      key: 'add-task',
      label: 'Add New Task',
      subtitle: 'Quick task with folder, due date & subtasks',
      icon: 'checkmark.square' as AppSymbolName,
      onPress: () => {
        setOpen(false);
        onAddTask();
      },
    },
    {
      key: 'add-project',
      label: 'Add New Project',
      subtitle: 'Launch a project board with milestones',
      icon: 'briefcase' as AppSymbolName,
      onPress: () => {
        setOpen(false);
        onAddProject();
      },
    },
    {
      key: 'schedule-meeting',
      label: 'Schedule a Meeting',
      subtitle: 'Book team sync on workspace calendar',
      icon: 'calendar' as AppSymbolName,
      onPress: () => {
        setOpen(false);
        onScheduleMeeting();
      },
    },
  ];

  return (
    <>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.fabScrim}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close quick create menu"
            onPress={() => setOpen(false)}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.fabMenuContainer}>
            {actions.map((item) => (
              <Pressable
                key={item.key}
                testID={`fab-action-${item.key}`}
                accessibilityRole="button"
                onPress={() => {
                  impactLight();
                  item.onPress();
                }}
                style={[
                  styles.fabActionPill,
                  { backgroundColor: theme.bgSurface, borderColor: theme.border },
                ]}
              >
                <View style={[styles.folderIconTile, { backgroundColor: theme.bgBrandSoft }]}>
                  <AppSymbol name={item.icon} size={18} color={theme.brandPrimary} weight="semibold" />
                </View>
                <View style={styles.flex}>
                  <AppText variant="bodySemiBold">{item.label}</AppText>
                  <AppText variant="micro" color={theme.textSecondary}>{item.subtitle}</AppText>
                </View>
                <AppSymbol name="chevron.right" size={14} color={theme.textMuted} />
              </Pressable>
            ))}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss quick create menu"
              onPress={() => {
                impactLight();
                setOpen(false);
              }}
              style={[styles.fabCloseCircle, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
            >
              <AppSymbol name="xmark" size={20} color={theme.textPrimary} weight="bold" />
            </Pressable>
          </View>
        </View>
      </Modal>

      <Pressable
        testID="tasks-quick-create-fab"
        accessibilityRole="button"
        accessibilityLabel={open ? 'Close quick create menu' : 'Open quick create menu'}
        onPress={() => {
          impactMedium();
          setOpen((v) => !v);
        }}
        style={[styles.fabButton, { backgroundColor: theme.brandPrimary }]}
      >
        <Animated.View style={fabIconStyle}>
          <AppSymbol name="plus" size={24} color={theme.textOnBrand} weight="bold" />
        </Animated.View>
      </Pressable>
    </>
  );
}

export function CreateWorkspaceTaskModal({
  visible,
  folders,
  defaultFolderId,
  onClose,
  onCreated,
}: {
  visible: boolean;
  folders: WorkspaceTaskFolder[];
  defaultFolderId: string | null;
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const theme = useAppTheme();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [folder, setFolder] = useState(defaultFolderId || 'internal');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [titleErr, setTitleErr] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setFolder(defaultFolderId || folders[0]?.id || 'internal');
      setTitleErr(null);
    }
  }, [visible, defaultFolderId, folders]);

  const handleSubmit = async () => {
    if (!title.trim()) {
      setTitleErr('Enter a task title.');
      void notifyError();
      return;
    }
    setSaving(true);
    try {
      await hrmsApi.createTask({
        title: title.trim(),
        description: description.trim() || undefined,
        tag: folder,
        priority,
        dueDate: dueDate || undefined,
      });
      void notifySuccess();
      showSuccessToast('Task created', 'Added to your workspace checklist.');
      setTitle('');
      setDescription('');
      setDueDate('');
      await onCreated();
      onClose();
    } catch (err: unknown) {
      void notifyError();
      showErrorToast('Create failed', err instanceof Error ? err.message : 'Unable to create task.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalSheet, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <View style={styles.rowBetween}>
            <AppText variant="h3">Add New Task</AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close create task sheet"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <AppSymbol name="xmark" size={18} color={theme.textPrimary} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody} showsVerticalScrollIndicator={false}>
            <AppInput
              label="Task Title"
              required
              value={title}
              onChangeText={(v) => {
                setTitle(v);
                if (titleErr) setTitleErr(null);
              }}
              placeholder="e.g. Review April attendance regularization"
              maxLength={140}
              error={titleErr}
            />
            <AppInput
              variant="multiline"
              label="Description (Optional)"
              value={description}
              onChangeText={setDescription}
              placeholder="Notes, deliverables, or links..."
              maxLength={500}
              showCounter
            />
            <View style={styles.fieldGroup}>
              <AppText variant="captionSemiBold">Folder</AppText>
              <FilterChipBar
                options={folders.map((f) => ({ value: f.id, label: f.name }))}
                value={folder}
                onChange={setFolder}
              />
            </View>
            <View style={styles.fieldGroup}>
              <AppText variant="captionSemiBold">Priority</AppText>
              <FilterChipBar
                options={[
                  { value: 'low', label: 'Low' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'high', label: 'High' },
                  { value: 'urgent', label: 'Urgent' },
                ]}
                value={priority}
                onChange={(v) => setPriority(v as 'low' | 'medium' | 'high' | 'urgent')}
              />
            </View>
            <DatePickerField label="Due Date (Optional)" value={dueDate} onChange={setDueDate} />
            <AppButton
              label={saving ? 'Creating Task...' : 'Create Task'}
              variant="primary"
              loading={saving}
              onPress={() => void handleSubmit()}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function WorkspaceTaskDetailModal({
  task,
  visible,
  onClose,
  onMutated,
}: {
  task: WorkspaceTaskItem | null;
  visible: boolean;
  onClose: () => void;
  onMutated: () => Promise<void>;
}) {
  const theme = useAppTheme();
  const [checklist, setChecklist] = useState<WorkspaceTaskChecklistItem[]>([]);
  const [comments, setComments] = useState<WorkspaceTaskCommentItem[]>([]);
  const [assignees, setAssignees] = useState<WorkspaceTaskAssignee[]>([]);
  const [newSubtask, setNewSubtask] = useState('');
  const [newComment, setNewComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [orgAssignees, setOrgAssignees] = useState<
    Array<{ id: string; name: string; email?: string; role?: string }>
  >([]);

  useEffect(() => {
    if (!task) return;
    setChecklist(task.checklist);
    setComments(task.comments);
    setAssignees(task.assignees);
  }, [task]);

  useEffect(() => {
    if (!pickerOpen || orgAssignees.length > 0) return;
    void hrmsApi.getTaskAssignees().then((list) => setOrgAssignees(list)).catch(() => {});
  }, [pickerOpen, orgAssignees.length]);

  if (!task) return null;

  const doneCount = checklist.filter((c) => c.done).length;
  const computedProgress =
    checklist.length > 0 ? Math.round((doneCount / checklist.length) * 100) : task.progress;
  const countdown = formatDueCountdown(task.daysUntilDue, task.completed);

  const handleAddSubtask = async () => {
    const trimmed = newSubtask.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      const res = await hrmsApi.addTaskSubtask(task.id, trimmed);
      const data = (res?.data as Record<string, unknown> | undefined) || {};
      if (Array.isArray(data.checklist)) {
        setChecklist(data.checklist as WorkspaceTaskChecklistItem[]);
      } else {
        setChecklist((prev) => [...prev, { id: `chk-${Date.now()}`, text: trimmed, done: false }]);
      }
      setNewSubtask('');
      void notifySuccess();
      await onMutated();
    } catch (err: unknown) {
      void notifyError();
      showErrorToast('Subtask failed', err instanceof Error ? err.message : 'Unable to add subtask.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSubtask = async (item: WorkspaceTaskChecklistItem) => {
    impactLight();
    const nextDone = !item.done;
    setChecklist((prev) => prev.map((c) => (c.id === item.id ? { ...c, done: nextDone } : c)));
    try {
      await hrmsApi.toggleTaskSubtask(task.id, item.id, nextDone);
      await onMutated();
    } catch (err: unknown) {
      setChecklist((prev) => prev.map((c) => (c.id === item.id ? { ...c, done: item.done } : c)));
      showErrorToast('Update failed', err instanceof Error ? err.message : 'Unable to update subtask.');
    }
  };

  const handleDeleteSubtask = async (itemId: string) => {
    impactLight();
    const prevList = checklist;
    setChecklist((prev) => prev.filter((c) => c.id !== itemId));
    try {
      await hrmsApi.deleteTaskSubtask(task.id, itemId);
      await onMutated();
    } catch {
      setChecklist(prevList);
    }
  };

  const handlePostComment = async () => {
    const trimmed = newComment.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      const res = await hrmsApi.addTaskComment(task.id, trimmed);
      if (Array.isArray(res?.comments)) {
        setComments(res.comments as WorkspaceTaskCommentItem[]);
      } else {
        setComments((prev) => [
          ...prev,
          { id: `cmt-${Date.now()}`, author: 'You', text: trimmed, createdAt: new Date().toISOString() },
        ]);
      }
      setNewComment('');
      void notifySuccess();
      await onMutated();
    } catch (err: unknown) {
      void notifyError();
      showErrorToast('Comment failed', err instanceof Error ? err.message : 'Unable to post comment.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAssignee = async (person: { id: string; name: string; email?: string }) => {
    const exists = assignees.some((a) => a.id === person.id);
    const nextList = exists
      ? assignees.filter((a) => a.id !== person.id)
      : [...assignees, { id: person.id, name: person.name, email: person.email }];
    setAssignees(nextList);
    try {
      await hrmsApi.updateTask(task.id, { assignees: nextList.map((a) => a.id) });
      void notifySuccess();
      await onMutated();
    } catch (err: unknown) {
      showErrorToast('Assignee update failed', err instanceof Error ? err.message : 'Unable to update assignees.');
    }
  };

  const handleDeleteTask = async () => {
    setBusy(true);
    try {
      await hrmsApi.deleteTask(task.id);
      void notifySuccess();
      showSuccessToast('Task deleted');
      await onMutated();
      onClose();
    } catch (err: unknown) {
      void notifyError();
      showErrorToast('Delete failed', err instanceof Error ? err.message : 'Only task owner or HR admin can delete.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalSheet, styles.detailModalSheet, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <View style={styles.rowBetween}>
            <View style={styles.badgeGroup}>
              <AppBadge label={task.project} tone="info" />
              <AppBadge label={countdown.label} tone={countdown.tone} />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close task detail"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <AppSymbol name="xmark" size={18} color={theme.textPrimary} weight="semibold" />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalBody} showsVerticalScrollIndicator={false}>
            <AppText variant="h3">{task.title}</AppText>
            {task.description ? (
              <AppText variant="body" color={theme.textSecondary}>
                {task.description}
              </AppText>
            ) : null}

            {/* Dark High-Contrast Progress Banner */}
            <View style={[styles.progressHero, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
              <View style={styles.rowBetween}>
                <AppText variant="captionSemiBold">Completion Progress</AppText>
                <AppText variant="bodySemiBold" color={theme.brandPrimary} tabular>
                  {computedProgress}%
                </AppText>
              </View>
              <View style={[styles.trackLg, { backgroundColor: theme.bgSurfaceAlt }]}>
                <View
                  style={[
                    styles.fillLg,
                    {
                      width: `${computedProgress}%`,
                      backgroundColor: computedProgress >= 100 ? theme.success : theme.brandPrimary,
                    },
                  ]}
                />
              </View>
            </View>

            {/* Assignees Chip Strip + Add */}
            <View style={styles.fieldGroup}>
              <View style={styles.rowBetween}>
                <AppText variant="captionSemiBold">Assignees ({assignees.length})</AppText>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    impactLight();
                    setPickerOpen((v) => !v);
                  }}
                  style={[styles.clearFolderBtn, { backgroundColor: theme.bgBrandSoft }]}
                >
                  <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                    {pickerOpen ? 'Done' : '+ Assign'}
                  </AppText>
                </Pressable>
              </View>
              <View style={styles.chipWrap}>
                {assignees.length === 0 ? (
                  <AppText variant="caption" color={theme.textMuted}>
                    Assigned to you · tap + Assign to add teammates
                  </AppText>
                ) : (
                  assignees.map((a) => (
                    <View
                      key={a.id}
                      style={[styles.assigneePill, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}
                    >
                      <AppText variant="captionSemiBold">{a.name || a.email || 'Member'}</AppText>
                    </View>
                  ))
                )}
              </View>
              {pickerOpen && orgAssignees.length > 0 ? (
                <View style={styles.chipWrap}>
                  {orgAssignees.slice(0, 10).map((person) => {
                    const active = assignees.some((a) => a.id === person.id);
                    return (
                      <Pressable
                        key={person.id}
                        onPress={() => void handleToggleAssignee(person)}
                        style={[
                          styles.assigneePickChip,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="micro" color={active ? theme.textOnBrand : theme.textPrimary}>
                          {person.name}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </View>

            {/* Subtasks Checklist */}
            <View style={styles.fieldGroup}>
              <AppText variant="captionSemiBold">
                Subtasks ({doneCount}/{checklist.length})
              </AppText>
              {checklist.map((item) => (
                <View
                  key={item.id}
                  style={[styles.subtaskRow, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}
                >
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: item.done }}
                    onPress={() => void handleToggleSubtask(item)}
                    style={styles.subtaskToggle}
                  >
                    <AppSymbol
                      name={item.done ? 'checkmark.square' : 'circle'}
                      size={20}
                      filled={item.done}
                      color={item.done ? theme.success : theme.textMuted}
                    />
                    <AppText
                      variant="body"
                      style={[styles.flex, item.done ? styles.strikethrough : undefined]}
                      color={item.done ? theme.textMuted : theme.textPrimary}
                    >
                      {item.text}
                    </AppText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove subtask ${item.text}`}
                    onPress={() => void handleDeleteSubtask(item.id)}
                    style={styles.closeBtn}
                  >
                    <AppSymbol name="trash" size={15} color={theme.danger} />
                  </Pressable>
                </View>
              ))}
              <View style={styles.inlineComposer}>
                <View style={styles.flex}>
                  <AppInput
                    value={newSubtask}
                    onChangeText={setNewSubtask}
                    placeholder="Add subtask checklist item..."
                    returnKeyType="done"
                    onSubmitEditing={() => void handleAddSubtask()}
                  />
                </View>
                <AppButton
                  label="Add"
                  variant="soft"
                  disabled={!newSubtask.trim() || busy}
                  onPress={() => void handleAddSubtask()}
                />
              </View>
            </View>

            {/* Comments Thread */}
            <View style={styles.fieldGroup}>
              <AppText variant="captionSemiBold">Comments ({comments.length})</AppText>
              {comments.length === 0 ? (
                <AppText variant="caption" color={theme.textMuted}>
                  No comments yet. Post a quick update for your team.
                </AppText>
              ) : (
                comments.map((c) => (
                  <View
                    key={c.id}
                    style={[styles.commentBox, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}
                  >
                    <View style={styles.rowBetween}>
                      <AppText variant="captionSemiBold">{c.author}</AppText>
                      {c.createdAt ? (
                        <AppText variant="micro" color={theme.textMuted}>
                          {formatShortDate(c.createdAt)}
                        </AppText>
                      ) : null}
                    </View>
                    <AppText variant="body">{c.text}</AppText>
                  </View>
                ))
              )}
              <View style={styles.inlineComposer}>
                <View style={styles.flex}>
                  <AppInput
                    value={newComment}
                    onChangeText={setNewComment}
                    placeholder="Write a comment..."
                    returnKeyType="send"
                    onSubmitEditing={() => void handlePostComment()}
                  />
                </View>
                <AppButton
                  label="Post"
                  variant="primary"
                  disabled={!newComment.trim() || busy}
                  onPress={() => void handlePostComment()}
                />
              </View>
            </View>

            <AppButton
              label="Delete Task"
              variant="danger"
              loading={busy}
              onPress={() => void handleDeleteTask()}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  folderSection: { gap: 10 },
  folderGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  folderCard: {
    width: '48%',
    minHeight: 126,
    padding: 16,
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: 2,
    justifyContent: 'space-between',
    position: 'relative',
    overflow: 'visible',
  },
  folderNotchCollar: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  folderArrowCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  folderTopIcon: {
    width: 34,
    height: 34,
    justifyContent: 'center',
  },
  folderBottomMeta: {
    gap: 2,
    marginTop: 14,
  },
  newFolderCard: {
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addFolderPlusCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  folderIconTile: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearFolderBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: Radius.full,
    justifyContent: 'center',
  },
  richCard: {
    padding: 16,
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 12,
    marginBottom: 12,
  },
  richCardMainPress: {
    gap: 8,
  },
  richFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  softPillChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
  },
  circularCheckRing: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarOverflowBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F5B700',
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 4,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badgeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  taskHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  checkHitArea: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -10,
  },
  strikethrough: {
    textDecorationLine: 'line-through',
  },
  progRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  track: { flex: 1, height: 6, borderRadius: Radius.full, overflow: 'hidden' },
  fill: { height: 6, borderRadius: Radius.full },
  trackLg: { height: 8, borderRadius: Radius.full, overflow: 'hidden' },
  fillLg: { height: 8, borderRadius: Radius.full },
  metaStrip: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  metaPill: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  avatarStack: { flexDirection: 'row', alignItems: 'center' },
  avatarChip: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabButton: {
    position: 'absolute',
    left: '50%',
    marginLeft: -28,
    bottom: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 14,
    elevation: 8,
  },
  fabScrim: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    justifyContent: 'flex-end',
    padding: 20,
    paddingBottom: 32,
  },
  fabMenuContainer: {
    gap: 10,
    alignItems: 'center',
  },
  fabActionPill: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  fabCloseCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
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
  detailModalSheet: {
    maxHeight: '92%',
  },
  modalBody: { gap: 14, paddingBottom: 18 },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldGroup: { gap: 8 },
  progressHero: {
    padding: 14,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  assigneePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  assigneePickChip: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  subtaskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
    paddingRight: 4,
    minHeight: 48,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  subtaskToggle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  inlineComposer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  commentBox: {
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
});
