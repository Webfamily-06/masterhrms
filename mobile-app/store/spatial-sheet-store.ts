import { create } from 'zustand';

interface SpatialSheetState {
  /** Number of currently mounted Android/Web bottom sheets requesting 3D parent recess. */
  activeSheetCount: number;
  /** Live progress 0..1 (1 = fully presented, drops smoothly toward 0 during finger drag-down). */
  recessProgress: number;
  openSheet: () => void;
  setRecessProgress: (progress: number) => void;
  closeSheet: () => void;
}

export const useSpatialSheetStore = create<SpatialSheetState>((set) => ({
  activeSheetCount: 0,
  recessProgress: 0,
  openSheet: () =>
    set((s) => ({
      activeSheetCount: s.activeSheetCount + 1,
      recessProgress: 1,
    })),
  setRecessProgress: (progress) =>
    set((s) => {
      if (s.activeSheetCount <= 0) return s;
      const clamped = Math.max(0, Math.min(1, progress));
      if (Math.abs(clamped - s.recessProgress) < 0.01) return s;
      return { recessProgress: clamped };
    }),
  closeSheet: () =>
    set((s) => {
      const nextCount = Math.max(0, s.activeSheetCount - 1);
      return {
        activeSheetCount: nextCount,
        recessProgress: nextCount === 0 ? 0 : s.recessProgress,
      };
    }),
}));
