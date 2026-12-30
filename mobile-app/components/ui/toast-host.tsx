import { FloatingStatusDock } from '@/components/ui/floating-status-dock';
import {
  showFloatingNotice,
  type FloatingNoticePayload,
  type FloatingNoticeTone,
  useFloatingDockStore,
} from '@/store/floating-dock-store';

/**
 * Canonical ToastHost alias backed by MasterHRMS's root-mounted FloatingStatusDock.
 * Avoids duplicate toast overlays while exposing ergonomic Undo/Offline/Success/Error helpers.
 */
export const ToastHost = FloatingStatusDock;
export { useFloatingDockStore, showFloatingNotice };
export type { FloatingNoticePayload, FloatingNoticeTone };

export function showUndoToast(params: {
  title: string;
  message?: string;
  undoLabel?: string;
  onUndo: () => void;
  tone?: FloatingNoticeTone;
  durationMs?: number;
}): void {
  showFloatingNotice({
    title: params.title,
    message: params.message,
    tone: params.tone ?? 'success',
    actionLabel: params.undoLabel ?? 'Undo',
    onAction: params.onUndo,
    durationMs: params.durationMs ?? 4800,
  });
}

export function showSuccessToast(title: string, message?: string): void {
  showFloatingNotice({ title, message, tone: 'success' });
}

export function showErrorToast(title: string, message?: string): void {
  showFloatingNotice({ title, message, tone: 'danger', durationMs: 4200 });
}

export function showWarningToast(title: string, message?: string): void {
  showFloatingNotice({ title, message, tone: 'warning', durationMs: 4000 });
}

export function showOfflineToast(title = 'Saved offline', message?: string): void {
  showFloatingNotice({
    title,
    message: message ?? 'We will sync automatically when you reconnect.',
    tone: 'warning',
    durationMs: 4200,
  });
}
