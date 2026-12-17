"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Clock,
  MapPin,
  Video,
  Repeat,
  Bell,
  Users,
  History,
  Download,
  CalendarCheck,
  Ban,
  Trash2,
  Edit2,
  Cake,
  CheckSquare,
  ExternalLink,
  AlertCircle,
  Building2,
  Palette,
  UserCheck,
  Globe,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  CalendarEventFieldErrors,
  formatDateLongInTimeZone,
  formatReminderDeliveryDisplay,
  formatTimeInTimeZone,
  isCompositeReadOnlyEvent,
  resolveEffectiveTimeZone,
  validateCalendarEventDraft,
} from "@/lib/calendar-helpers";
import { OrganizationMemberSelector } from "./organization-member-selector";
import { CalendarEventFormFields } from "./calendar-event-modal";
import {
  CalendarAuditLog,
  CalendarConflictInfo,
  CalendarEventItem,
  CalendarFormDraftState,
  CalendarRecurrenceScope,
  CalendarRoom,
  COLOR_SWATCHES,
  cleanCalendarText,
  formatReminderLabel,
} from "./calendar-types";

interface CalendarDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedEvent: CalendarEventItem | null;
  activeTimeZone: string;
  tenantTimeZone?: string | null;
  todayDateStr: string;
  isEditing: boolean;
  onSetEditing: (editing: boolean) => void;
  editForm: CalendarFormDraftState;
  onChangeEditForm: (next: CalendarFormDraftState) => void;
  availableCategories: string[];
  dbRooms: CalendarRoom[];
  isUserOwnerOrAdmin: boolean;
  canUserEdit: boolean;
  isUpdating: boolean;
  isDeleting: boolean;
  isCancelling: boolean;
  isRsvping: boolean;
  isSharing: boolean;
  onUpdateSubmit: () => void;
  onDeleteEvent: (evt: CalendarEventItem) => void;
  onCancelEvent: (evt: CalendarEventItem) => void;
  onRsvp: (id: string, status: "accepted" | "tentative" | "declined") => void;
  onAddShare: (id: string, recipientId: string, permission: "view" | "edit") => void;
  onRevokeShare: (id: string, recipientId: string) => void;
  onOpenAuditTrail: (eventId: string) => void;
  onDownloadIcs: (evt: CalendarEventItem) => void;
  onOpenGoogleCalendar: (evt: CalendarEventItem) => void;
}

function getVisibilitySubtitle(evt: CalendarEventItem): string {
  if (evt.sourceDomain === "todo" || evt.category?.toLowerCase() === "todo") {
    return "Projected Enterprise Task — Synchronized with Todo & Gantt";
  }
  if (isCompositeReadOnlyEvent(evt)) {
    return `Projected ${evt.sourceDomain || "HRMS"} item (Read-only)`;
  }
  if (evt.isShared && evt.userPermission !== "owner") {
    return `Shared with you (${evt.userPermission === "edit" ? "Edit permission" : "View only"})`;
  }
  if (evt.visibility === "organization") {
    return "Organization-wide Event (All employees)";
  }
  if (evt.visibility === "team") {
    return "Team Event (Department & shared recipients)";
  }
  return "Private Event (Organizer & invited attendees only)";
}

export function CalendarDetailModal({
  open,
  onOpenChange,
  selectedEvent,
  activeTimeZone,
  tenantTimeZone,
  todayDateStr,
  isEditing,
  onSetEditing,
  editForm,
  onChangeEditForm,
  availableCategories,
  dbRooms,
  isUserOwnerOrAdmin,
  canUserEdit,
  isUpdating,
  isDeleting,
  isCancelling,
  isRsvping,
  isSharing,
  onUpdateSubmit,
  onDeleteEvent,
  onCancelEvent,
  onRsvp,
  onAddShare,
  onRevokeShare,
  onOpenAuditTrail,
  onDownloadIcs,
  onOpenGoogleCalendar,
}: CalendarDetailModalProps) {
  const router = useRouter();
  const [submittedEditOnce, setSubmittedEditOnce] = useState(false);
  const [shareInput, setShareInput] = useState<{ recipientId: string; permission: "view" | "edit" }>({
    recipientId: "",
    permission: "view",
  });

  const editErrors: CalendarEventFieldErrors =
    submittedEditOnce && isEditing
      ? validateCalendarEventDraft({
          title: editForm.title,
          date: editForm.date,
          endDate: editForm.endDate || editForm.date,
          startTime: editForm.startTime,
          endTime: editForm.endTime,
          allDay: editForm.allDay,
          timezone: editForm.timezone,
          recurrenceFreq: editForm.recurrenceFreq,
          recurrenceEndType: editForm.recurrenceEndType,
          recurrenceUntil: editForm.recurrenceUntil,
          recurrenceCount: editForm.recurrenceCount,
          reminders: editForm.reminders,
        })
      : {};

  if (!selectedEvent) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent />
      </Dialog>
    );
  }

  const isComposite = isCompositeReadOnlyEvent(selectedEvent);
  const isTodo = selectedEvent.sourceDomain === "todo" || selectedEvent.category?.toLowerCase() === "todo";
  const isBirthday = selectedEvent.category?.toLowerCase() === "birthday" || selectedEvent.id.startsWith("birthday-");
  const displayTz = resolveEffectiveTimeZone(selectedEvent.timezone, activeTimeZone);

  const handleEditSaveClick = () => {
    setSubmittedEditOnce(true);
    const errs = validateCalendarEventDraft({
      title: editForm.title,
      date: editForm.date,
      endDate: editForm.endDate || editForm.date,
      startTime: editForm.startTime,
      endTime: editForm.endTime,
      allDay: editForm.allDay,
      timezone: editForm.timezone,
      recurrenceFreq: editForm.recurrenceFreq,
      recurrenceEndType: editForm.recurrenceEndType,
      recurrenceUntil: editForm.recurrenceUntil,
      recurrenceCount: editForm.recurrenceCount,
      reminders: editForm.reminders,
    });
    if (Object.keys(errs).length > 0) {
      const firstErr = Object.values(errs)[0];
      if (firstErr) toast.error(firstErr);
      return;
    }
    onUpdateSubmit();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setSubmittedEditOnce(false);
        onOpenChange(next);
      }}
    >
      <DialogContent className="w-[94vw] sm:max-w-lg max-h-[90dvh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2 pr-6">
            {isBirthday && <Cake className="size-4 text-rose-600 dark:text-rose-400 shrink-0" />}
            {isTodo && <CheckSquare className="size-4 text-sky-600 dark:text-sky-400 shrink-0" />}
            <span>{cleanCalendarText(selectedEvent.title)}</span>
          </DialogTitle>
          <DialogDescription className="text-xs">{getVisibilitySubtitle(selectedEvent)}</DialogDescription>
        </DialogHeader>

        {isTodo ? (
          <div className="space-y-4 py-2 text-xs">
            <div className="p-3.5 bg-muted/40 rounded-xl space-y-2.5 border">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground font-medium">Task Schedule:</span>
                <span className="font-semibold text-foreground">
                  {format(new Date(selectedEvent.startDate), "MMM d, yyyy")}
                  {selectedEvent.endDate && selectedEvent.endDate !== selectedEvent.startDate
                    ? ` — ${format(new Date(selectedEvent.endDate), "MMM d, yyyy")}`
                    : ""}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground font-medium">Status:</span>
                <Badge variant="outline" className="text-[10px] capitalize font-medium">
                  {selectedEvent.status === "completed" ? "Completed" : "In Progress / Pending"}
                </Badge>
              </div>
              {selectedEvent.priority && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground font-medium">Priority:</span>
                  <span className="capitalize font-semibold">{selectedEvent.priority}</span>
                </div>
              )}
              {selectedEvent.employeeName && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground font-medium">Assignee:</span>
                  <span className="font-semibold">{selectedEvent.employeeName}</span>
                </div>
              )}
              {selectedEvent.progress !== undefined && (
                <div className="space-y-1 pt-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-muted-foreground font-medium">Execution Progress</span>
                    <span className="font-semibold">{selectedEvent.progress}%</span>
                  </div>
                  <div className="w-full bg-muted rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-primary h-full rounded-full transition-all"
                      style={{ width: `${selectedEvent.progress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {selectedEvent.description && (
              <div>
                <Label className="text-xs font-semibold text-muted-foreground block mb-1">Description</Label>
                <p className="text-xs bg-muted/20 p-2.5 rounded-lg border whitespace-pre-wrap">
                  {selectedEvent.description}
                </p>
              </div>
            )}

            <div className="p-3 bg-sky-500/10 rounded-xl border border-sky-500/20 text-sky-800 dark:text-sky-300 text-[11px] flex items-start gap-2">
              <CheckSquare className="size-4 shrink-0 mt-0.5 text-sky-600" />
              <span>
                This task is projected from the MasterHRMS Todo engine. Updates are managed directly in Todo & Projects.
              </span>
            </div>
          </div>
        ) : isEditing ? (
          <div className="space-y-3">
            <CalendarEventFormFields
              mode="edit"
              form={editForm}
              onChange={onChangeEditForm}
              availableCategories={availableCategories}
              dbRooms={dbRooms}
              todayDateStr={todayDateStr}
              tenantTimeZone={tenantTimeZone}
              excludeEventId={selectedEvent.id}
              fieldErrors={editErrors}
              showInlineShares={false}
            />

            {/* Edit-mode Attendees & Sharing Management */}
            {isUserOwnerOrAdmin && (
              <div className="border-t pt-3 space-y-2 text-xs">
                <Label className="text-xs font-semibold text-muted-foreground block">
                  Manage Attendees & Sharing ({selectedEvent.shares?.length || 0})
                </Label>
                {selectedEvent.shares && selectedEvent.shares.length > 0 && (
                  <div className="space-y-1">
                    {selectedEvent.shares.map((s) => (
                      <div
                        key={s.recipientId}
                        className="flex items-center justify-between p-1.5 rounded bg-muted/40"
                      >
                        <span className="truncate font-medium">
                          {s.recipientName || s.recipientEmail || s.recipientId}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Badge variant="outline" className="text-[10px]">
                            {s.permission === "edit" ? "Can Edit" : "View Only"}
                          </Badge>
                          <button
                            type="button"
                            onClick={() => onRevokeShare(selectedEvent.id, s.recipientId)}
                            className="text-destructive hover:underline text-[10px] cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                  <div className="flex-1">
                    <OrganizationMemberSelector
                      singleValue={shareInput.recipientId}
                      onSingleChange={(userId) => setShareInput((prev) => ({ ...prev, recipientId: userId }))}
                      placeholder="Select colleague to invite..."
                    />
                  </div>
                  <Select
                    value={shareInput.permission}
                    onValueChange={(v) =>
                      setShareInput((prev) => ({ ...prev, permission: v as "view" | "edit" }))
                    }
                  >
                    <SelectTrigger className="w-full sm:w-28 text-xs h-8">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="view">View Only</SelectItem>
                      <SelectItem value="edit">Can Edit</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={!shareInput.recipientId || isSharing}
                    onClick={() => {
                      if (!shareInput.recipientId) return;
                      onAddShare(selectedEvent.id, shareInput.recipientId, shareInput.permission);
                      setShareInput((prev) => ({ ...prev, recipientId: "" }));
                    }}
                  >
                    Add
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4 py-2 text-xs">
            <div className="p-3 bg-muted/40 rounded-xl space-y-2 border">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 text-foreground font-medium">
                  <Clock className="size-3.5 text-primary shrink-0" />
                  <span>
                    {formatDateLongInTimeZone(selectedEvent.startDate, displayTz)}{" "}
                    {selectedEvent.allDay
                      ? "• All Day"
                      : `at ${formatTimeInTimeZone(selectedEvent.startDate, displayTz)}`}
                    {!selectedEvent.allDay && selectedEvent.endDate
                      ? ` – ${formatTimeInTimeZone(selectedEvent.endDate, displayTz)}`
                      : ""}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Badge variant="outline" className="text-[10px] gap-1">
                    <Globe className="size-2.5" /> {displayTz}
                  </Badge>
                  <Badge className={cn("capitalize text-[10px]", selectedEvent.color || "bg-primary text-primary-foreground")}>
                    {selectedEvent.category}
                  </Badge>
                  {selectedEvent.status && (
                    <Badge
                      variant={selectedEvent.status === "cancelled" ? "destructive" : "secondary"}
                      className="text-[10px] capitalize"
                    >
                      {selectedEvent.status}
                    </Badge>
                  )}
                </div>
              </div>

              {(selectedEvent.organizerName || selectedEvent.organizerEmail) && (
                <div className="flex items-center gap-2 text-muted-foreground pt-1">
                  <UserCheck className="size-3.5 text-primary shrink-0" />
                  <span>
                    Organizer:{" "}
                    <strong className="text-foreground">
                      {selectedEvent.organizerName || selectedEvent.organizerEmail}
                    </strong>
                  </span>
                </div>
              )}

              {(selectedEvent.recurrenceRule || selectedEvent.recurringSeriesId || selectedEvent.isRecurringInstance) && (
                <div className="flex items-center gap-2 text-primary font-medium pt-0.5">
                  <Repeat className="size-3.5 shrink-0" />
                  <span>
                    Recurring Series{selectedEvent.recurrenceRule ? ` (${selectedEvent.recurrenceRule})` : ""}
                  </span>
                </div>
              )}

              {(selectedEvent.location || selectedEvent.room) && (
                <div className="flex items-center gap-2 text-muted-foreground pt-1">
                  <MapPin className="size-3.5 text-primary shrink-0" />
                  <span>
                    {selectedEvent.location || ""}
                    {selectedEvent.room
                      ? `${selectedEvent.location ? " • " : ""}Room: ${selectedEvent.room.name}${selectedEvent.room.location ? ` (${selectedEvent.room.location})` : ""}`
                      : ""}
                  </span>
                </div>
              )}

              {selectedEvent.meetingLink && (
                <div className="flex items-center gap-2 pt-1">
                  <Video className="size-3.5 text-primary shrink-0" />
                  <a
                    href={selectedEvent.meetingLink}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="text-primary hover:underline truncate"
                  >
                    {selectedEvent.meetingLink}
                  </a>
                </div>
              )}
            </div>

            {selectedEvent.description && (
              <div>
                <Label className="text-xs font-semibold text-muted-foreground block mb-1">Description</Label>
                <p className="text-xs text-foreground bg-muted/20 p-2.5 rounded-lg border whitespace-pre-wrap">
                  {selectedEvent.description}
                </p>
              </div>
            )}

            {/* Attendee RSVP Controls (non-owner invited attendee on native active event) */}
            {!isComposite &&
              selectedEvent.isShared &&
              selectedEvent.userPermission !== "owner" &&
              selectedEvent.status !== "cancelled" && (
                <div className="border-t pt-2 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold text-muted-foreground block">
                      Your RSVP Response
                    </Label>
                    <Badge variant="outline" className="text-[10px] capitalize">
                      Status: {selectedEvent.userRsvp || "pending"}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    {(["accepted", "tentative", "declined"] as const).map((status) => {
                      const isActive = (selectedEvent.userRsvp || "pending") === status;
                      return (
                        <Button
                          key={status}
                          size="sm"
                          type="button"
                          variant={isActive ? "default" : "outline"}
                          className={cn(
                            "text-xs h-7 flex-1 capitalize",
                            isActive && status === "accepted" && "bg-emerald-600 hover:bg-emerald-700 text-white font-semibold",
                            isActive && status === "tentative" && "bg-amber-600 hover:bg-amber-700 text-white font-semibold",
                            isActive && status === "declined" && "bg-rose-600 hover:bg-rose-700 text-white font-semibold"
                          )}
                          disabled={isRsvping}
                          onClick={() => onRsvp(selectedEvent.id, status)}
                        >
                          {status}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              )}

            {/* Configured Reminders with Honest Per-Channel Delivery Status */}
            {selectedEvent.reminders && selectedEvent.reminders.length > 0 && (
              <div className="border-t pt-2">
                <Label className="text-xs font-semibold text-muted-foreground mb-1.5 flex items-center gap-1.5">
                  <Bell className="size-3.5 text-primary" /> Configured Reminders ({selectedEvent.reminders.length})
                </Label>
                <div className="space-y-1.5">
                  {selectedEvent.reminders.map((rem, idx) => {
                    const delivery = formatReminderDeliveryDisplay(rem);
                    return (
                      <div key={rem.id || idx} className="p-2 rounded bg-muted/40 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[11px]">{formatReminderLabel(rem, displayTz)}</span>
                          <div className="flex items-center gap-1.5">
                            <Badge variant="outline" className="text-[10px]">
                              {rem.channel === "both" ? "Email & In-App" : rem.channel === "in_app" ? "In-App" : "Email"}
                            </Badge>
                            <Badge
                              variant={delivery.overallTone === "error" ? "destructive" : "secondary"}
                              className={cn(
                                "text-[9px]",
                                delivery.overallTone === "success" && "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
                                delivery.overallTone === "warning" && "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                              )}
                            >
                              {delivery.overallLabel}
                            </Badge>
                          </div>
                        </div>
                        {(delivery.emailStatus || delivery.inAppStatus) && (
                          <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                            {delivery.inAppStatus && <span>In-App: {delivery.inAppStatus}</span>}
                            {delivery.emailStatus && <span>Email: {delivery.emailStatus}</span>}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Shares list with Attendee RSVP indicators */}
            {selectedEvent.shares && selectedEvent.shares.length > 0 && (
              <div className="border-t pt-2">
                <Label className="text-xs font-semibold text-muted-foreground mb-1 block">
                  Invited Attendees ({selectedEvent.shares.length})
                </Label>
                <div className="space-y-1">
                  {selectedEvent.shares.map((s, idx) => (
                    <div
                      key={s.recipientId || idx}
                      className="flex items-center justify-between p-1.5 rounded bg-muted/40 text-xs gap-2"
                    >
                      <span className="font-medium text-[11px] truncate">
                        {s.recipientName || s.recipientEmail || "Team Member"}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Badge variant="secondary" className="text-[9px] capitalize">
                          RSVP: {s.rsvpStatus || "pending"}
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          {s.permission === "edit" ? "Can Edit" : "View Only"}
                        </Badge>
                        {isUserOwnerOrAdmin && (
                          <button
                            type="button"
                            onClick={() => onRevokeShare(selectedEvent.id, s.recipientId)}
                            className="text-destructive hover:underline text-[10px] cursor-pointer"
                            title="Revoke Share"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Add Share (Owner/Admin only on native calendar events) */}
            {isUserOwnerOrAdmin && !isComposite && (
              <div className="border-t pt-2 space-y-2">
                <Label className="text-xs font-semibold text-muted-foreground block">Share Event</Label>
                <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                  <div className="flex-1">
                    <OrganizationMemberSelector
                      singleValue={shareInput.recipientId}
                      onSingleChange={(userId) => setShareInput((prev) => ({ ...prev, recipientId: userId }))}
                      placeholder="Search organization member..."
                    />
                  </div>
                  <Select
                    value={shareInput.permission}
                    onValueChange={(v) =>
                      setShareInput((prev) => ({ ...prev, permission: v as "view" | "edit" }))
                    }
                  >
                    <SelectTrigger className="w-full sm:w-28 text-xs h-8">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="view">View Only</SelectItem>
                      <SelectItem value="edit">Can Edit</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={!shareInput.recipientId || isSharing}
                    onClick={() => {
                      if (!shareInput.recipientId) return;
                      onAddShare(selectedEvent.id, shareInput.recipientId, shareInput.permission);
                      setShareInput((prev) => ({ ...prev, recipientId: "" }));
                    }}
                  >
                    Share
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        <DialogFooter
          data-testid="dialog-footer"
          className="sticky bottom-0 bg-background/95 backdrop-blur-xs pt-3 pb-1 -mx-4 sm:-mx-6 px-4 sm:px-6 border-t border-border/50 flex flex-wrap justify-between gap-2 w-full"
        >
          {isTodo ? (
            <div className="flex items-center justify-end gap-2 w-full flex-wrap">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  onOpenChange(false);
                  const currentPath = typeof window !== "undefined" ? window.location.pathname : "";
                  const projectsPath = currentPath.startsWith("/hr") ? "/hr/projects" : "/projects/gantt";
                  router.push(projectsPath);
                }}
                className="gap-1.5 text-xs"
              >
                <ExternalLink className="size-3.5" /> View in Gantt
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  onOpenChange(false);
                  const taskId = selectedEvent.sourceId || selectedEvent.id.replace(/^todo-/, "");
                  const currentPath = typeof window !== "undefined" ? window.location.pathname : "";
                  let todoPath = "/me/todo";
                  if (currentPath.startsWith("/hr")) todoPath = "/hr/todo";
                  else if (currentPath.startsWith("/tenant")) todoPath = "/tenant/todo";
                  router.push(`${todoPath}?taskId=${encodeURIComponent(taskId)}`);
                }}
                className="bg-primary hover:bg-primary/90 text-primary-foreground font-medium gap-1.5 text-xs"
              >
                <CheckSquare className="size-3.5" /> Open in Todo
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            </div>
          ) : isEditing ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSubmittedEditOnce(false);
                  onSetEditing(false);
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                className="bg-primary hover:bg-primary/90 text-primary-foreground font-medium"
                onClick={handleEditSaveClick}
                disabled={isUpdating}
              >
                {isUpdating ? "Updating..." : "Update Event"}
              </Button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-1.5 flex-wrap">
                {!isComposite && (
                  <Button
                    type="button"
                    data-testid="audit-trail-btn"
                    variant="outline"
                    size="sm"
                    onClick={() => onOpenAuditTrail(selectedEvent.id)}
                    className="gap-1.5 text-xs"
                    title="View complete audit trail"
                  >
                    <History className="size-3.5" /> Audit Trail
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onDownloadIcs(selectedEvent)}
                  className="gap-1.5 text-xs"
                  title="Download iCalendar (.ics)"
                >
                  <Download className="size-3.5" /> .ics
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenGoogleCalendar(selectedEvent)}
                  className="gap-1.5 text-xs"
                  title="Open template in Google Calendar"
                >
                  <CalendarCheck className="size-3.5 text-primary" /> Google Calendar
                </Button>
                {isUserOwnerOrAdmin && selectedEvent.status !== "cancelled" && (
                  <Button
                    type="button"
                    data-testid="cancel-event-btn"
                    variant="outline"
                    size="sm"
                    onClick={() => onCancelEvent(selectedEvent)}
                    disabled={isCancelling}
                    className="gap-1 text-xs text-amber-700 hover:text-amber-800 border-amber-500/40 hover:bg-amber-500/10"
                  >
                    <Ban className="size-3.5" /> Cancel Event
                  </Button>
                )}
                {isUserOwnerOrAdmin && (
                  <Button
                    type="button"
                    data-testid="delete-event-btn"
                    variant="destructive"
                    size="sm"
                    onClick={() => onDeleteEvent(selectedEvent)}
                    disabled={isDeleting}
                    className="gap-1 text-xs"
                  >
                    <Trash2 className="size-3.5" /> Delete
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                {canUserEdit && selectedEvent.status !== "cancelled" && !isComposite && (
                  <Button
                    type="button"
                    data-testid="edit-event-btn"
                    variant="outline"
                    size="sm"
                    onClick={() => onSetEditing(true)}
                    className="gap-1.5 text-xs"
                  >
                    <Edit2 className="size-3.5" /> Edit
                  </Button>
                )}
                <Button type="button" data-testid="close-details-btn" size="sm" onClick={() => onOpenChange(false)}>
                  Close
                </Button>
              </div>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CalendarConflictModal({
  open,
  onOpenChange,
  conflictData,
  canOverride,
  isSubmitting,
  onProceedAnyway,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conflictData: CalendarConflictInfo | null;
  canOverride: boolean;
  isSubmitting: boolean;
  onProceedAnyway: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[94vw] sm:max-w-md max-h-[90dvh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2 text-amber-600">
            <AlertCircle className="size-4" /> Scheduling Conflict Detected
          </DialogTitle>
          <DialogDescription className="text-xs">
            One or more attendees or meeting rooms have overlapping commitments during this scheduled time.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2 text-xs">
          {conflictData?.attendeeConflicts && conflictData.attendeeConflicts.length > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                <Users className="size-3.5 text-primary" /> Attendee Overlaps ({conflictData.attendeeConflicts.length})
              </Label>
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {conflictData.attendeeConflicts.map((c, idx) => (
                  <div key={idx} className="p-2 rounded bg-amber-500/10 border border-amber-500/20 text-xs">
                    <p className="font-semibold text-foreground">{c.attendeeName || "Attendee"}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {c.conflictingEventTitle || c.reason || "Busy: Scheduled Commitment"}{" "}
                      {c.conflictingEventTime ? `• ${c.conflictingEventTime}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {conflictData?.roomConflicts && conflictData.roomConflicts.length > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                <Building2 className="size-3.5 text-primary" /> Room Double-Booking
              </Label>
              <div className="space-y-1">
                {conflictData.roomConflicts.map((c, idx) => (
                  <div key={idx} className="p-2 rounded bg-destructive/10 border border-destructive/20 text-xs">
                    <p className="font-semibold text-foreground">{c.roomName || "Meeting Room"}</p>
                    <p className="text-[11px] text-destructive mt-0.5">
                      Already booked: {c.conflictingEventTitle || c.conflictingTitle || "Conflicting Session"}{" "}
                      {c.conflictingEventTime ? `(${c.conflictingEventTime})` : ""}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <DialogFooter
          data-testid="dialog-footer"
          className="sticky bottom-0 bg-background/95 backdrop-blur-xs pt-3 pb-1 -mx-4 sm:-mx-6 px-4 sm:px-6 border-t border-border/50 flex flex-wrap items-center justify-between gap-2 w-full"
        >
          <Button
            type="button"
            data-testid="conflict-dialog-change-btn"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Change Time / Room
          </Button>
          {canOverride ? (
            <Button
              type="button"
              size="sm"
              disabled={isSubmitting}
              className="bg-amber-600 hover:bg-amber-700 text-white font-medium"
              onClick={onProceedAnyway}
            >
              {isSubmitting ? "Saving..." : "Proceed Anyway"}
            </Button>
          ) : (
            <span className="text-[11px] text-muted-foreground">
              Only Managers/Admins can override room or attendee conflicts.
            </span>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CalendarRecurrenceScopeModal({
  open,
  onOpenChange,
  actionType,
  selectedScope,
  onSelectScope,
  cancelReason,
  onChangeCancelReason,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actionType: "edit" | "cancel" | "delete";
  selectedScope: CalendarRecurrenceScope;
  onSelectScope: (scope: CalendarRecurrenceScope) => void;
  cancelReason: string;
  onChangeCancelReason: (val: string) => void;
  onConfirm: () => void;
}) {
  const scopeOptions: Array<{ value: CalendarRecurrenceScope; title: string; subtitle: string }> = [
    {
      value: "this_occurrence",
      title: "This occurrence only",
      subtitle: "Applies only to this specific scheduled date. Other dates remain untouched.",
    },
    ...(actionType !== "cancel"
      ? [
          {
            value: "this_and_following" as const,
            title: "This and following occurrences",
            subtitle: "Splits the series at this occurrence so past occurrences stay intact.",
          },
        ]
      : []),
    {
      value: "entire_series",
      title: "Entire series",
      subtitle: "Applies to every occurrence in this recurring series.",
    },
  ];

  const titleMap = {
    edit: "Edit Recurring Event",
    cancel: "Cancel Recurring Event",
    delete: "Delete Recurring Event",
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[94vw] sm:max-w-sm max-h-[90dvh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <Repeat className="size-4 text-primary" />
            {titleMap[actionType]}
          </DialogTitle>
          <DialogDescription className="text-xs">
            This event belongs to a recurring series. Choose how to apply your change.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 py-2 text-xs">
          {scopeOptions.map((opt) => (
            <label
              key={opt.value}
              className={cn(
                "p-3 rounded-lg border cursor-pointer transition-all flex items-start gap-3",
                selectedScope === opt.value
                  ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary"
                  : "border-border hover:bg-muted/40"
              )}
            >
              <input
                type="radio"
                name="recurrence_scope"
                checked={selectedScope === opt.value}
                onChange={() => onSelectScope(opt.value)}
                className="mt-0.5 accent-primary text-primary"
              />
              <div>
                <p className="font-semibold text-xs">{opt.title}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">{opt.subtitle}</p>
              </div>
            </label>
          ))}

          {actionType === "cancel" && (
            <div className="pt-2">
              <Label className="text-[11px] font-medium text-muted-foreground">Cancellation Note (Optional)</Label>
              <Input
                placeholder="Reason for attendees..."
                value={cancelReason}
                onChange={(e) => onChangeCancelReason(e.target.value)}
                className="text-xs mt-1"
              />
            </div>
          )}
        </div>

        <DialogFooter
          data-testid="dialog-footer"
          className="sticky bottom-0 bg-background/95 backdrop-blur-xs pt-3 pb-1 -mx-4 sm:-mx-6 px-4 sm:px-6 border-t border-border/50 gap-2 flex-col-reverse sm:flex-row"
        >
          <Button
            type="button"
            data-testid="recurrence-scope-cancel-btn"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Back
          </Button>
          <Button
            type="button"
            size="sm"
            variant={actionType === "delete" ? "destructive" : "default"}
            className={cn(
              "font-medium",
              actionType === "cancel" && "bg-amber-600 hover:bg-amber-700 text-white"
            )}
            onClick={onConfirm}
          >
            {actionType === "cancel" ? "Confirm Cancel" : actionType === "delete" ? "Confirm Delete" : "Confirm Update"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CalendarAuditModal({
  open,
  onOpenChange,
  logs,
  isLoading,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  logs: CalendarAuditLog[];
  isLoading: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[94vw] sm:max-w-lg max-h-[85dvh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <History className="size-4 text-primary" /> Event Audit Trail
          </DialogTitle>
          <DialogDescription className="text-xs">
            Immutable chronological activity log for this calendar event.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 py-2 text-xs">
          {isLoading ? (
            <p className="text-muted-foreground py-4 text-center">Loading audit records...</p>
          ) : logs.length === 0 ? (
            <p className="text-muted-foreground py-4 text-center">No audit entries recorded yet.</p>
          ) : (
            logs.map((log) => (
              <div key={log.id} className="p-2.5 rounded-lg border bg-muted/20 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="outline" className="text-[10px] font-mono">
                    {log.action}
                  </Badge>
                  <span className="text-[10px] text-muted-foreground">
                    {log.createdAt ? format(new Date(log.createdAt), "MMM d, yyyy h:mm a") : ""}
                  </span>
                </div>
                {log.user && (
                  <p className="text-[11px] text-muted-foreground">
                    Actor: {log.user.name || log.user.email}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
        <DialogFooter>
          <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CalendarCreateCategoryModal({
  open,
  onOpenChange,
  name,
  color,
  onChangeName,
  onChangeColor,
  isSubmitting,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  color: string;
  onChangeName: (v: string) => void;
  onChangeColor: (v: string) => void;
  isSubmitting: boolean;
  onSubmit: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[94vw] sm:max-w-sm p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <Palette className="size-4 text-primary" /> Create Custom Category
          </DialogTitle>
          <DialogDescription className="text-xs">
            Create a tenant-scoped color label for workspace events.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2 text-xs">
          <div>
            <Label className="text-xs font-medium">Category Name *</Label>
            <Input
              placeholder="e.g. Town Hall"
              value={name}
              onChange={(e) => onChangeName(e.target.value)}
              className="text-xs mt-1"
            />
          </div>
          <div>
            <Label className="text-xs font-medium block mb-1.5">Color Swatch</Label>
            <div className="grid grid-cols-4 gap-2">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch.name}
                  type="button"
                  onClick={() => onChangeColor(swatch.hex)}
                  className={cn(
                    "p-2 rounded-lg border text-[11px] flex items-center gap-1.5 cursor-pointer",
                    color === swatch.hex ? "border-primary ring-1 ring-primary bg-primary/5" : "border-border"
                  )}
                >
                  <span className={cn("size-3 rounded-full shrink-0", swatch.dot)} />
                  <span className="truncate">{swatch.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!name.trim() || isSubmitting}
            onClick={onSubmit}
          >
            {isSubmitting ? "Creating..." : "Create Category"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CalendarConfirmActionDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelReason,
  onChangeCancelReason,
  showReasonInput,
  variant = "destructive",
  isLoading,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelReason?: string;
  onChangeCancelReason?: (v: string) => void;
  showReasonInput?: boolean;
  variant?: "destructive" | "default";
  isLoading: boolean;
  onConfirm: () => void;
}) {
  return (
    <ConfirmationDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      variant={variant}
      isLoading={isLoading}
      onConfirm={onConfirm}
    >
      {showReasonInput && onChangeCancelReason && (
        <div className="pt-2 text-left">
          <Label className="text-[11px] font-medium text-muted-foreground">Cancellation Note (Optional)</Label>
          <Input
            placeholder="Reason for attendees..."
            value={cancelReason || ""}
            onChange={(e) => onChangeCancelReason(e.target.value)}
            className="text-xs mt-1"
          />
        </div>
      )}
    </ConfirmationDialog>
  );
}
