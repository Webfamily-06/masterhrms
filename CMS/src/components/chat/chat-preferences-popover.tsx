"use client";

import React, { useState } from "react";
import {
  Settings,
  X,
  ChevronRight,
  MoreVertical,
  Info,
  ShieldBan,
  Flag,
  Archive,
  Timer,
  Star,
} from "lucide-react";
import { ExcelIcon } from "@/components/ui/document-export-icons";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface UserChatPreferencesState {
  activeStatus: boolean;
  notificationSound: boolean;
  doNotDisturb: boolean;
}

export interface ChatPreferencesPopoverProps {
  preferences: UserChatPreferencesState;
  isUpdating?: boolean;
  onUpdate: (patch: Partial<UserChatPreferencesState>) => void;
  pushEnabled?: boolean;
  isPushUpdating?: boolean;
  onTogglePush?: () => void;
}

export function ChatPreferencesPopover({
  preferences,
  isUpdating = false,
  onUpdate,
  pushEnabled,
  isPushUpdating = false,
  onTogglePush,
}: ChatPreferencesPopoverProps) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid="btn-chat-preferences"
          className={cn(
            "size-8 rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer",
            open
              ? "bg-muted text-foreground"
              : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
          )}
          title="Preferences"
          aria-label="Chat Preferences"
        >
          <Settings className="size-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        data-testid="chat-preferences-popover"
        className="w-60 p-0 rounded-2xl border border-border/80 bg-card shadow-xl overflow-hidden font-sans"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/60">
          <span className="text-xs font-semibold text-foreground">Preferences</span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-muted-foreground hover:text-foreground rounded-md p-0.5 cursor-pointer"
            aria-label="Close preferences"
          >
            <X className="size-3.5" />
          </button>
        </div>

        <div className="divide-y divide-border/50 px-4">
          <div className="flex items-center justify-between py-3 gap-3">
            <span className="text-xs text-muted-foreground font-medium">Active Status</span>
            <Switch
              data-testid="switch-pref-active-status"
              checked={preferences.activeStatus}
              disabled={isUpdating}
              onCheckedChange={(checked) => onUpdate({ activeStatus: checked })}
              className="data-[state=checked]:bg-amber-400"
            />
          </div>

          <div className="flex items-center justify-between py-3 gap-3">
            <span className="text-xs text-muted-foreground font-medium">
              Notifications Sound
            </span>
            <Switch
              data-testid="switch-pref-notif-sound"
              checked={preferences.notificationSound}
              disabled={isUpdating}
              onCheckedChange={(checked) => onUpdate({ notificationSound: checked })}
              className="data-[state=checked]:bg-amber-400"
            />
          </div>

          <div className="flex items-center justify-between py-3 gap-3">
            <span className="text-xs text-muted-foreground font-medium">Do Not Disturb</span>
            <Switch
              data-testid="switch-pref-dnd"
              checked={preferences.doNotDisturb}
              disabled={isUpdating}
              onCheckedChange={(checked) => onUpdate({ doNotDisturb: checked })}
              className="data-[state=checked]:bg-amber-400"
            />
          </div>

          {onTogglePush && (
            <div className="flex items-center justify-between py-3 gap-3">
              <span className="text-xs text-muted-foreground font-medium">Push Alerts</span>
              <Switch
                data-testid="switch-pref-push"
                checked={Boolean(pushEnabled)}
                disabled={isPushUpdating}
                onCheckedChange={() => onTogglePush()}
                className="data-[state=checked]:bg-amber-400"
              />
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export interface ThreadActionsPopoverProps {
  threadId: string;
  threadTitle: string;
  threadType: "direct" | "group";
  targetUserId?: string;
  isMuted: boolean;
  isRestricted: boolean;
  isPinned: boolean;
  isBlocked?: boolean;
  isArchived?: boolean;
  disappearingTtlSeconds?: number;
  onToggleMute: (nextMuted: boolean) => void;
  onToggleRestrict: (nextRestricted: boolean) => void;
  onTogglePin: () => void;
  onToggleArchive?: () => void;
  onOpenDisappearing?: () => void;
  onOpenStarred?: () => void;
  onExportExcel?: () => void;
  onBlockUser: (targetUserId: string, block: boolean) => Promise<void>;
  onReportUser: (targetUserId: string, reason: string, details?: string) => Promise<void>;
  onOpenDetails: () => void;
}

function formatTtlShort(seconds?: number): string {
  if (!seconds || seconds <= 0) return "Off";
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h`;
  return `${Math.round(seconds / 86400)}d`;
}

export function ThreadActionsPopover({
  threadTitle,
  threadType,
  targetUserId,
  isMuted,
  isRestricted,
  isPinned,
  isBlocked = false,
  isArchived = false,
  disappearingTtlSeconds = 0,
  onToggleMute,
  onToggleRestrict,
  onTogglePin,
  onToggleArchive,
  onOpenDisappearing,
  onOpenStarred,
  onExportExcel,
  onBlockUser,
  onReportUser,
  onOpenDetails,
}: ThreadActionsPopoverProps) {
  const [open, setOpen] = useState(false);
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [reportReason, setReportReason] = useState("harassment");
  const [reportDetails, setReportDetails] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleConfirmBlock = async () => {
    if (!targetUserId) return;
    setIsSubmitting(true);
    try {
      await onBlockUser(targetUserId, !isBlocked);
      setBlockDialogOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitReport = async () => {
    if (!targetUserId) return;
    setIsSubmitting(true);
    try {
      await onReportUser(targetUserId, reportReason, reportDetails);
      setReportDetails("");
      setReportDialogOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            data-testid="btn-thread-actions-menu"
            className={cn(
              "size-9 rounded-xl border border-border/70 bg-muted/40 inline-flex items-center justify-center transition-colors cursor-pointer",
              open
                ? "bg-muted text-foreground border-border"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
            )}
            title="Conversation Actions"
            aria-label="Conversation Actions"
          >
            <MoreVertical className="size-4" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          sideOffset={8}
          data-testid="thread-actions-popover"
          className="w-60 p-0 rounded-2xl border border-border/80 bg-card shadow-xl overflow-hidden font-sans"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-border/60">
            <span className="text-xs font-semibold text-foreground">Action</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-muted-foreground hover:text-foreground rounded-md p-0.5 cursor-pointer"
              aria-label="Close actions menu"
            >
              <X className="size-3.5" />
            </button>
          </div>

          <div className="divide-y divide-border/50 px-4">
            <div className="flex items-center justify-between py-3 gap-3">
              <span className="text-xs text-muted-foreground font-medium">
                Mute Notifications
              </span>
              <Switch
                data-testid="switch-action-mute"
                checked={isMuted}
                onCheckedChange={(checked) => onToggleMute(checked)}
                className="data-[state=checked]:bg-amber-400"
              />
            </div>

            <div className="flex items-center justify-between py-3 gap-3">
              <span className="text-xs text-muted-foreground font-medium">Restrict</span>
              <Switch
                data-testid="switch-action-restrict"
                checked={isRestricted}
                onCheckedChange={(checked) => onToggleRestrict(checked)}
                className="data-[state=checked]:bg-amber-400"
              />
            </div>

            <div className="flex items-center justify-between py-3 gap-3">
              <span className="text-xs text-muted-foreground font-medium">Pin</span>
              <Switch
                data-testid="switch-action-pin"
                checked={isPinned}
                onCheckedChange={() => onTogglePin()}
                className="data-[state=checked]:bg-amber-400"
              />
            </div>

            {onOpenDisappearing && (
              <button
                type="button"
                data-testid="btn-action-disappearing"
                onClick={() => {
                  setOpen(false);
                  onOpenDisappearing();
                }}
                className="w-full flex items-center justify-between py-3 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <span className="font-medium flex items-center gap-1.5">
                  <Timer className="size-3.5" />
                  <span>Disappearing Messages</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <span>{formatTtlShort(disappearingTtlSeconds)}</span>
                  <ChevronRight className="size-3.5" />
                </span>
              </button>
            )}

            {onOpenStarred && (
              <button
                type="button"
                data-testid="btn-action-starred"
                onClick={() => {
                  setOpen(false);
                  onOpenStarred();
                }}
                className="w-full flex items-center justify-between py-3 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <span className="font-medium flex items-center gap-1.5">
                  <Star className="size-3.5 text-amber-500" />
                  <span>Starred Messages</span>
                </span>
                <ChevronRight className="size-3.5 text-muted-foreground" />
              </button>
            )}

            {onExportExcel && (
              <button
                type="button"
                data-testid="btn-action-export-excel"
                onClick={() => {
                  setOpen(false);
                  onExportExcel();
                }}
                className="w-full flex items-center justify-between py-3 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <span className="font-medium flex items-center gap-1.5">
                  <ExcelIcon className="size-3.5" />
                  <span>Export Chat (Excel)</span>
                </span>
                <ChevronRight className="size-3.5 text-muted-foreground" />
              </button>
            )}

            {threadType === "direct" && targetUserId && (
              <>
                <button
                  type="button"
                  data-testid="btn-action-block-user"
                  onClick={() => {
                    setOpen(false);
                    setBlockDialogOpen(true);
                  }}
                  className="w-full flex items-center justify-between py-3 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <span className="font-medium">
                    {isBlocked ? "Unblock User" : "Block User"}
                  </span>
                  <ChevronRight className="size-3.5 text-muted-foreground" />
                </button>

                <button
                  type="button"
                  data-testid="btn-action-report-user"
                  onClick={() => {
                    setOpen(false);
                    setReportDialogOpen(true);
                  }}
                  className="w-full flex items-center justify-between py-3 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <span className="font-medium">Report User</span>
                  <ChevronRight className="size-3.5 text-muted-foreground" />
                </button>
              </>
            )}

            {onToggleArchive && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onToggleArchive();
                }}
                className="w-full flex items-center justify-between py-3 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <span className="font-medium flex items-center gap-1.5">
                  <Archive className="size-3.5" />
                  <span>{isArchived ? "Unarchive Chat" : "Archive Chat"}</span>
                </span>
                <ChevronRight className="size-3.5 text-muted-foreground" />
              </button>
            )}

            <button
              type="button"
              data-testid="btn-action-open-details"
              onClick={() => {
                setOpen(false);
                onOpenDetails();
              }}
              className="w-full flex items-center justify-between py-3 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <span className="font-medium flex items-center gap-1.5">
                <Info className="size-3.5" />
                <span>{threadType === "group" ? "Group Info & Members" : "Profile & Shared Files"}</span>
              </span>
              <ChevronRight className="size-3.5 text-muted-foreground" />
            </button>
          </div>
        </PopoverContent>
      </Popover>

      {/* Block User Confirmation Dialog */}
      <Dialog open={blockDialogOpen} onOpenChange={setBlockDialogOpen}>
        <DialogContent className="sm:max-w-md font-sans">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <ShieldBan className="size-4 text-rose-600" />
              <span>{isBlocked ? `Unblock ${threadTitle}?` : `Block ${threadTitle}?`}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {isBlocked
                ? `Unblocking ${threadTitle} will restore direct messaging and audio/video calls between you.`
                : `Blocked users cannot send you direct messages or initiate audio/video calls with you.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setBlockDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={isBlocked ? "primary" : "destructive"}
              size="sm"
              disabled={isSubmitting}
              onClick={handleConfirmBlock}
              data-testid="btn-confirm-block-user"
            >
              {isBlocked ? "Unblock User" : "Block User"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Report User Dialog */}
      <Dialog open={reportDialogOpen} onOpenChange={setReportDialogOpen}>
        <DialogContent className="sm:max-w-md font-sans">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Flag className="size-4 text-amber-500" />
              <span>Report {threadTitle}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Submit a confidential report to workspace HR/Security administrators for review.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1">
              <Label className="text-xs font-medium">Reason</Label>
              <Select value={reportReason} onValueChange={setReportReason}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="harassment">Harassment or Unwanted Contact</SelectItem>
                  <SelectItem value="spam">Spam or Solicitations</SelectItem>
                  <SelectItem value="inappropriate">Inappropriate Content</SelectItem>
                  <SelectItem value="security">Policy / Security Concern</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-medium">Additional Details (Optional)</Label>
              <Textarea
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                rows={3}
                placeholder="Provide brief context for administrators..."
                className="text-xs"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReportDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isSubmitting}
              onClick={handleSubmitReport}
              data-testid="btn-submit-report-user"
            >
              Submit Report
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
