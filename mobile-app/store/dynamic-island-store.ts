import { create } from 'zustand';

export type DynamicIslandTaskKind = 'upload' | 'download' | 'ai_job' | 'sync';
export type DynamicIslandTaskStatus = 'running' | 'processing' | 'done' | 'error';

export interface DynamicIslandTask {
  id: string;
  kind: DynamicIslandTaskKind;
  title: string;
  subtitle?: string;
  fileType?: 'pdf' | 'doc' | 'xls' | 'img' | 'zip' | 'file';
  progress: number; // 0..1
  status: DynamicIslandTaskStatus;
  route?: string | null;
  updatedAt: number;
}

export interface DynamicIslandBreakState {
  onBreak: boolean;
  breakId: string | null;
  breakType: string;
  breakStartedAt: string | null;
  totalBreakSeconds: number;
}

export interface VoiceRecordingState {
  active: boolean;
  paused: boolean;
  startedAtMs: number;
  bars: number[];
  label: string;
}

export interface NativeLiveCapabilityState {
  checked: boolean;
  supported: boolean;
  surfaceName: string;
  notificationsEnabled: boolean;
}

const INITIAL_BREAK_STATE: DynamicIslandBreakState = {
  onBreak: false,
  breakId: null,
  breakType: 'Break',
  breakStartedAt: null,
  totalBreakSeconds: 0,
};

const INITIAL_VOICE_RECORDING: VoiceRecordingState = {
  active: false,
  paused: false,
  startedAtMs: 0,
  bars: [],
  label: 'Voice Note',
};

const INITIAL_CAPABILITIES: NativeLiveCapabilityState = {
  checked: false,
  supported: false,
  surfaceName: 'Unavailable',
  notificationsEnabled: false,
};

interface DynamicIslandStoreState {
  nativeCapabilities: NativeLiveCapabilityState;
  breakState: DynamicIslandBreakState;
  tasks: Record<string, DynamicIslandTask>;
  voiceRecording: VoiceRecordingState;

  setNativeCapabilities: (cap: NativeLiveCapabilityState) => void;
  setBreakState: (patch: Partial<DynamicIslandBreakState>) => void;
  upsertTask: (task: Omit<DynamicIslandTask, 'updatedAt'>) => void;
  removeTask: (id: string) => void;
  setVoiceRecording: (patch: Partial<VoiceRecordingState>) => void;
  resetDynamicIslandState: () => void;
}

const taskPruneTimers = new Map<string, ReturnType<typeof setTimeout>>();

export function registerVoiceRecordingStopHandler(_cb: (() => void) | null): void {
  // Retained as no-op compatibility helper for voice recording lifecycle callers
}

function clearTaskTimer(id: string): void {
  const existing = taskPruneTimers.get(id);
  if (existing) {
    clearTimeout(existing);
    taskPruneTimers.delete(id);
  }
}

export const useDynamicIslandStore = create<DynamicIslandStoreState>((set) => ({
  nativeCapabilities: INITIAL_CAPABILITIES,
  breakState: INITIAL_BREAK_STATE,
  tasks: {},
  voiceRecording: INITIAL_VOICE_RECORDING,

  setNativeCapabilities: (nativeCapabilities) => set({ nativeCapabilities }),

  setBreakState: (patch) =>
    set((s) => ({
      breakState: { ...s.breakState, ...patch },
    })),

  upsertTask: (task) => {
    clearTaskTimer(task.id);
    const clamped = Math.max(0, Math.min(1, Number.isFinite(task.progress) ? task.progress : 0));
    set((s) => ({
      tasks: {
        ...s.tasks,
        [task.id]: {
          ...task,
          progress: clamped,
          updatedAt: Date.now(),
        },
      },
    }));

    if (task.status === 'done' || task.status === 'error') {
      const timer = setTimeout(() => {
        taskPruneTimers.delete(task.id);
        useDynamicIslandStore.getState().removeTask(task.id);
      }, task.status === 'done' ? 2200 : 3000);
      taskPruneTimers.set(task.id, timer);
    }
  },

  removeTask: (id) => {
    clearTaskTimer(id);
    set((s) => {
      if (!(id in s.tasks)) return s;
      const next = { ...s.tasks };
      delete next[id];
      return { tasks: next };
    });
  },

  setVoiceRecording: (patch) =>
    set((s) => ({
      voiceRecording: { ...s.voiceRecording, ...patch },
    })),

  resetDynamicIslandState: () => {
    for (const timer of taskPruneTimers.values()) {
      clearTimeout(timer);
    }
    taskPruneTimers.clear();
    set({
      breakState: INITIAL_BREAK_STATE,
      tasks: {},
      voiceRecording: INITIAL_VOICE_RECORDING,
    });
  },
}));

// Imperative helpers called by real upload, punch, and offline sync flows
export function startIslandTask(params: {
  id: string;
  kind: DynamicIslandTaskKind;
  title: string;
  subtitle?: string;
  fileType?: DynamicIslandTask['fileType'];
  progress?: number;
  route?: string | null;
}): void {
  useDynamicIslandStore.getState().upsertTask({
    id: params.id,
    kind: params.kind,
    title: params.title,
    subtitle: params.subtitle,
    fileType: params.fileType,
    progress: params.progress ?? 0.12,
    status: 'running',
    route: params.route,
  });
}

export function updateIslandTask(
  id: string,
  patch: Partial<Pick<DynamicIslandTask, 'title' | 'subtitle' | 'progress' | 'status' | 'fileType'>>
): void {
  const cur = useDynamicIslandStore.getState().tasks[id];
  if (!cur) return;
  useDynamicIslandStore.getState().upsertTask({
    ...cur,
    ...patch,
    id,
  });
}

export function completeIslandTask(id: string, subtitle = 'Completed'): void {
  const cur = useDynamicIslandStore.getState().tasks[id];
  if (!cur) return;
  useDynamicIslandStore.getState().upsertTask({
    ...cur,
    id,
    subtitle,
    progress: 1,
    status: 'done',
  });
}

export function failIslandTask(id: string, subtitle = 'Failed'): void {
  const cur = useDynamicIslandStore.getState().tasks[id];
  if (!cur) return;
  useDynamicIslandStore.getState().upsertTask({
    ...cur,
    id,
    subtitle,
    status: 'error',
  });
}
