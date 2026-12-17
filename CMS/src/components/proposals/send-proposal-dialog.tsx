"use client";

import { useEffect, useState } from "react";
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
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Loader2, Mail, Send, AlertCircle } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { formatSystemAmount, type SystemCurrencySettings } from "@/lib/currency";
import { MailSenderSelect } from "@/components/email/mail-sender-select";
import type { SalesProposal } from "./types";

interface SendProposalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  proposal: SalesProposal | null;
  currencyConfig?: Partial<SystemCurrencySettings> | null;
  onSent?: (updated: SalesProposal) => void;
}

export function SendProposalDialog({
  open,
  onOpenChange,
  proposal,
  currencyConfig,
  onSent,
}: SendProposalDialogProps) {
  const [requestedSenderId, setRequestedSenderId] = useState("platform");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open && proposal) {
      setRecipientEmail(proposal.clientEmail || "");
      setSubject(`Sales Proposal #${proposal.proposalNo}`);
      setMessage(
        `Hello ${proposal.clientName},\n\nPlease review the attached details for Sales Proposal #${proposal.proposalNo}. You can view and respond online using the secure link included in this email.`,
      );
      setErrorMessage(null);
    }
  }, [open, proposal]);

  async function handleSend() {
    if (!proposal) return;
    const email = recipientEmail.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setErrorMessage("Please enter a valid customer email address.");
      return;
    }

    setIsSending(true);
    setErrorMessage(null);
    try {
      const res: any = await api.post(`/crm/proposals/${proposal.id}/send`, {
        email,
        subject: subject.trim() || undefined,
        message: message.trim() || undefined,
        requestedSenderId: requestedSenderId || "platform",
        originUrl: typeof window !== "undefined" ? window.location.origin : undefined,
        currencySymbol: currencyConfig?.currencySymbol || "₹",
      });
      const payload = res?.data || res || {};
      if (payload.emailSent === false || payload.success === false) {
        const msg = payload.error || "Failed to send proposal email.";
        setErrorMessage(msg);
        toast.error(msg);
        return;
      }
      toast.success(payload.message || `Proposal ${proposal.proposalNo} sent to ${email}`);
      if (payload.proposal && onSent) {
        onSent(payload.proposal);
      }
      onOpenChange(false);
    } catch (err: any) {
      const msg =
        err?.response?.data?.error ||
        err?.message ||
        "Failed to send proposal email. Please check your SMTP settings.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
              <Mail className="size-4" />
            </span>
            Send Sales Proposal
          </DialogTitle>
          <DialogDescription className="text-xs">
            Deliver this proposal directly to the customer&apos;s email with an interactive view &amp; accept link.
          </DialogDescription>
        </DialogHeader>

        {proposal && (
          <div className="space-y-4 py-2">
            <div className="flex items-center justify-between rounded-lg border border-border/80 bg-muted/30 px-3.5 py-2.5 text-xs">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="font-mono text-[11px] bg-primary/10 text-primary border-primary/20">
                    {proposal.proposalNo}
                  </Badge>
                  <span className="font-semibold text-foreground">{proposal.clientName}</span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Due: {proposal.dueDate || "Not specified"} • {proposal.items?.length || 0} item(s)
                </p>
              </div>
              <div className="text-right">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">Total</span>
                <span className="font-bold text-sm text-foreground tabular-nums">
                  {formatSystemAmount(proposal.totalAmount, currencyConfig || undefined)}
                </span>
              </div>
            </div>

            {errorMessage && (
              <Alert variant="danger" className="text-xs">
                <AlertCircle className="size-4 shrink-0" />
                <span>{errorMessage}</span>
              </Alert>
            )}

            <MailSenderSelect
              id="proposal-sender-select"
              module="crm"
              value={requestedSenderId}
              onChange={setRequestedSenderId}
              disabled={isSending}
            />

            <div className="space-y-1.5">
              <Label htmlFor="proposal-recipient-email" className="text-xs font-semibold text-foreground">
                Customer Email <span className="text-rose-600">*</span>
              </Label>
              <Input
                id="proposal-recipient-email"
                name="recipientEmail"
                type="email"
                className="min-h-[44px] text-base"
                placeholder="customer@company.com"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                disabled={isSending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="proposal-email-subject" className="text-xs font-semibold text-foreground">Email Subject</Label>
              <Input
                id="proposal-email-subject"
                name="subject"
                className="min-h-[44px] text-base"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder={`Sales Proposal #${proposal.proposalNo}`}
                disabled={isSending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="proposal-email-message" className="text-xs font-semibold text-foreground">Message</Label>
              <Textarea
                id="proposal-email-message"
                name="message"
                rows={4}
                className="text-base"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write a note to accompany this sales proposal..."
                disabled={isSending}
              />
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={handleSend}
            disabled={isSending || !recipientEmail.trim()}
          >
            {isSending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Sending...
              </>
            ) : (
              <>
                <Send className="size-4" />
                Send Proposal
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
