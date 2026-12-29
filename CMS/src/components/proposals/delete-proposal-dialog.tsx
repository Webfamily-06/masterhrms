"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import type { SalesProposal } from "./types";

interface DeleteProposalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  proposal: SalesProposal | null;
  onDeleted?: (deletedId: string) => void;
}

export function DeleteProposalDialog({
  open,
  onOpenChange,
  proposal,
  onDeleted,
}: DeleteProposalDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false);

  async function handleConfirmDelete() {
    if (!proposal) return;
    setIsDeleting(true);
    try {
      await api.delete(`/crm/proposals/${proposal.id}`);
      toast.success(`Proposal ${proposal.proposalNo} deleted.`);
      onOpenChange(false);
      if (onDeleted) onDeleted(proposal.id);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to delete proposal");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent variant="modal" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <span className="inline-flex size-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 border border-rose-500/20">
              <Trash2 className="size-4" />
            </span>
            Delete Sales Proposal
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            Are you sure you want to permanently delete{" "}
            <strong className="text-foreground">{proposal?.proposalNo}</strong> for{" "}
            <strong className="text-foreground">{proposal?.clientName}</strong>? This action cannot
            be undone.
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            autoFocus
            onClick={() => onOpenChange(false)}
            disabled={isDeleting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleConfirmDelete}
            disabled={isDeleting}
          >
            {isDeleting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Deleting...
              </>
            ) : (
              <>
                <Trash2 className="size-4" />
                Delete Proposal
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
