import { create } from 'zustand';
import type { AppSymbolName } from '@/components/ui/app-symbol';

export interface DatePickerRequest {
  title?: string;
  value: string; // YYYY-MM-DD
  minDate?: string;
  maxDate?: string;
  onSelect: (isoDate: string) => void;
}

export interface TimePickerRequest {
  title?: string;
  value: string; // HH:mm (24h)
  onSelect: (hhmm: string) => void;
}

export interface ApprovalConfirmRequest {
  title?: string;
  requesterName: string;
  requestType: string;
  summary: string;
  action: 'approve' | 'reject' | 'changes';
  checklistOptions?: readonly string[];
  requireRemarksOnReject?: boolean;
  profileDiff?: {
    oldValues?: Record<string, unknown>;
    newValues?: Record<string, unknown>;
  };
  onConfirm: (remarks: string, checklist?: string[]) => Promise<void> | void;
}

export interface ConfirmActionRequest {
  title: string;
  message: string;
  detailLabel?: string;
  detailValue?: string;
  warningText?: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary' | 'warning';
  icon?: AppSymbolName;
  onConfirm: () => Promise<void> | void;
}

export interface ApplicationStatusRequest {
  state: 'approved' | 'pending' | 'rejected';
  title?: string;
  subtitle?: string;
  referenceId?: string;
  applicantName?: string;
  requestType?: string;
  helperNote?: string;
  ctaLabel?: string;
  onCtaPress?: () => void;
}

interface SheetStoreState {
  datePicker: DatePickerRequest | null;
  timePicker: TimePickerRequest | null;
  approvalConfirm: ApprovalConfirmRequest | null;
  confirmAction: ConfirmActionRequest | null;
  applicationStatus: ApplicationStatusRequest | null;

  setDatePicker: (req: DatePickerRequest | null) => void;
  setTimePicker: (req: TimePickerRequest | null) => void;
  setApprovalConfirm: (req: ApprovalConfirmRequest | null) => void;
  setConfirmAction: (req: ConfirmActionRequest | null) => void;
  setApplicationStatus: (req: ApplicationStatusRequest | null) => void;
}

export const useSheetStore = create<SheetStoreState>((set) => ({
  datePicker: null,
  timePicker: null,
  approvalConfirm: null,
  confirmAction: null,
  applicationStatus: null,

  setDatePicker: (datePicker) => set({ datePicker }),
  setTimePicker: (timePicker) => set({ timePicker }),
  setApprovalConfirm: (approvalConfirm) => set({ approvalConfirm }),
  setConfirmAction: (confirmAction) => set({ confirmAction }),
  setApplicationStatus: (applicationStatus) => set({ applicationStatus }),
}));
