"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, Lock, Loader2, Mail, Send } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import { MailSenderSelect } from "./mail-sender-select";

export interface ModuleEmailSendDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  module: string;
  title: string;
  description?: string;
  defaultTo?: string;
  lockRecipient?: boolean;
  defaultSubject?: string;
  defaultBody?: string;
  sourceResourceId?: string;
  /** Optional custom API endpoint; otherwise dispatches via POST /mail/send */
  endpoint?: string;
  extraPayload?: Record<string, any>;
  idPrefix?: string;
  onSent?: (response: any) => void;
}

export function ModuleEmailSendDialog({
  open,
  onOpenChange,
  module,
  title,
  description,
  defaultTo = "",
  lockRecipient = false,
  defaultSubject = "",
  defaultBody = "",
  sourceResourceId,
  endpoint,
  extraPayload,
  idPrefix = "module-email",
  onSent,
}: ModuleEmailSendDialogProps) {
  const [requestedSenderId, setRequestedSenderId] = useState("platform");
  const [toEmail, setToEmail] = useState(defaultTo);
  const [ccEmail, setCcEmail] = useState("");
  const [subject, setSubject] = useState(defaultSubject);
  const [body, setBody] = useState(defaultBody);
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setToEmail(defaultTo);
      setCcEmail("");
      setSubject(defaultSubject);
      setBody(defaultBody);
      setErrorMessage(null);
    }
  }, [open, defaultTo, defaultSubject, defaultBody]);

  async function handleSend() {
    const cleanTo = toEmail.trim();
    if (!cleanTo || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanTo.split(",")[0].trim())) {
      setErrorMessage("Please enter a valid recipient email address.");
      return;
    }
    if (!subject.trim()) {
      setErrorMessage("Please enter an email subject.");
      return;
    }

    setIsSending(true);
    setErrorMessage(null);
    try {
      const url = endpoint || "/mail/send";
      const payload = endpoint
        ? {
            email: cleanTo,
            to: cleanTo,
            cc: ccEmail.trim() || undefined,
            subject: subject.trim(),
            message: body.trim() || undefined,
            text: body.trim() || undefined,
            requestedSenderId: requestedSenderId || "platform",
            senderId: requestedSenderId || "platform",
            sourceModule: module,
            sourceResourceId,
            ...(extraPayload || {}),
          }
        : {
            sourceModule: module,
            sourceResourceId,
            requestedSenderId: requestedSenderId || "platform",
            to: cleanTo
              .split(/[;,]/)
              .map((s) => s.trim())
              .filter(Boolean),
            cc: ccEmail.trim()
              ? ccEmail
                  .split(/[;,]/)
                  .map((s) => s.trim())
                  .filter(Boolean)
              : undefined,
            subject: subject.trim(),
            text: body.trim() || " ",
            idempotencyKey: `${module}-${sourceResourceId || "msg"}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            ...(extraPayload || {}),
          };

      const res: any = await api.post(url, payload);
      const data = res?.data || res || {};
      if (data?.success === false || data?.bounced) {
        const errText = data?.error || data?.message || "Email delivery failed.";
        setErrorMessage(errText);
        toast.error(errText);
        return;
      }

      const senderUsed = data?.sender?.email;
      const baseMsg = senderUsed ? `Email sent via ${senderUsed}.` : data?.message || "Email sent successfully.";
      if (data?.warning) {
        toast.success(`${baseMsg} ${data.warning}`, { duration: 6000 });
      } else {
        toast.success(baseMsg);
      }

      onSent?.(data);
      onOpenChange(false);
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.message || "Failed to dispatch email.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
              <Mail className="size-4" />
            </span>
            {title}
          </DialogTitle>
          {description && <DialogDescription className="text-xs">{description}</DialogDescription>}
        </DialogHeader>

        <div className="space-y-4 py-1">
          {errorMessage && (
            <Alert variant="danger" className="text-xs">
              <AlertCircle className="size-4 shrink-0" />
              <span>{errorMessage}</span>
            </Alert>
          )}

          <MailSenderSelect
            id={`${idPrefix}-sender`}
            module={module}
            value={requestedSenderId}
            onChange={setRequestedSenderId}
            disabled={isSending}
          />

          <div className="space-y-1.5">
            <Label htmlFor={`${idPrefix}-to`} className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              Recipient Email <span className="text-rose-600">*</span>
              {lockRecipient && (
                <span className="inline-flex items-center gap-1 text-[10px] font-normal text-amber-600 dark:text-amber-400">
                  <Lock className="size-3" /> Confidential — locked to registered employee email
                </span>
              )}
            </Label>
            <Input
              id={`${idPrefix}-to`}
              name="to"
              type="email"
              readOnly={lockRecipient}
              className="min-h-[44px] text-base"
              value={toEmail}
              onChange={(e) => {
                if (!lockRecipient) setToEmail(e.target.value);
              }}
              placeholder="recipient@company.com"
              disabled={isSending}
            />
          </div>

          {!lockRecipient && (
            <div className="space-y-1.5">
              <Label htmlFor={`${idPrefix}-cc`} className="text-xs font-semibold text-foreground">
                Cc (optional)
              </Label>
              <Input
                id={`${idPrefix}-cc`}
                name="cc"
                className="min-h-[44px] text-base"
                value={ccEmail}
                onChange={(e) => setCcEmail(e.target.value)}
                placeholder="cc@company.com"
                disabled={isSending}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor={`${idPrefix}-subject`} className="text-xs font-semibold text-foreground">
              Subject <span className="text-rose-600">*</span>
            </Label>
            <Input
              id={`${idPrefix}-subject`}
              name="subject"
              className="min-h-[44px] text-base"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Email subject"
              disabled={isSending}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`${idPrefix}-body`} className="text-xs font-semibold text-foreground">
              Message
            </Label>
            <Textarea
              id={`${idPrefix}-body`}
              name="message"
              rows={4}
              className="text-base"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write a message..."
              disabled={isSending}
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-[44px]"
            onClick={() => onOpenChange(false)}
            disabled={isSending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            className="min-h-[44px] gap-1.5"
            onClick={handleSend}
            disabled={isSending || !toEmail.trim()}
          >
            {isSending ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Sending...
              </>
            ) : (
              <>
                <Send className="size-4" /> Send Email
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
