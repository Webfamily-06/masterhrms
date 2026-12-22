"use client";

import React, { useEffect, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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

export interface ConfirmDialogRequest {
  kind: "confirm";
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  resolve: (accepted: boolean) => void;
}

export interface PromptDialogRequest {
  kind: "prompt";
  title: string;
  description?: string;
  defaultValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  resolve: (value: string | null) => void;
}

type DialogRequest = ConfirmDialogRequest | PromptDialogRequest;

let activeListener: ((req: DialogRequest) => void) | null = null;

/**
 * Accessible Radix AlertDialog replacement for native `window.confirm()` (CHK-02.12).
 */
export function confirmAction(
  messageOrOptions:
    | string
    | { title?: string; description: string; confirmLabel?: string; cancelLabel?: string; destructive?: boolean }
): Promise<boolean> {
  const opts =
    typeof messageOrOptions === "string"
      ? {
          title: "Confirm Action",
          description: messageOrOptions,
          confirmLabel: "Confirm",
          cancelLabel: "Cancel",
          destructive: /delete|remove|void|revoke|reset|permanently|purge|cancel/i.test(messageOrOptions),
        }
      : {
          title: messageOrOptions.title || "Confirm Action",
          description: messageOrOptions.description,
          confirmLabel: messageOrOptions.confirmLabel || "Confirm",
          cancelLabel: messageOrOptions.cancelLabel || "Cancel",
          destructive: messageOrOptions.destructive ?? true,
        };

  return new Promise<boolean>((resolve) => {
    if (!activeListener) {
      resolve(false);
      return;
    }
    activeListener({ kind: "confirm", ...opts, resolve });
  });
}

/**
 * Accessible Radix Dialog replacement for native `window.prompt()` (CHK-02.12).
 */
export function promptInput(
  titleOrOptions:
    | string
    | { title: string; description?: string; defaultValue?: string; placeholder?: string; confirmLabel?: string },
  defaultValue = ""
): Promise<string | null> {
  const opts =
    typeof titleOrOptions === "string"
      ? { title: titleOrOptions, defaultValue, placeholder: "Enter value...", confirmLabel: "Submit" }
      : {
          title: titleOrOptions.title,
          description: titleOrOptions.description,
          defaultValue: titleOrOptions.defaultValue ?? "",
          placeholder: titleOrOptions.placeholder ?? "Enter value...",
          confirmLabel: titleOrOptions.confirmLabel || "Submit",
        };

  return new Promise<string | null>((resolve) => {
    if (!activeListener) {
      resolve(null);
      return;
    }
    activeListener({ kind: "prompt", ...opts, resolve });
  });
}

export function GlobalConfirmDialogHost() {
  const [queue, setQueue] = useState<DialogRequest[]>([]);
  const [promptValue, setPromptValue] = useState("");
  const current = queue[0] || null;

  useEffect(() => {
    const enqueue = (req: DialogRequest) => {
      setQueue((prev) => [...prev, req]);
    };
    activeListener = enqueue;
    return () => {
      if (activeListener === enqueue) activeListener = null;
    };
  }, []);

  useEffect(() => {
    if (current?.kind === "prompt") {
      setPromptValue(current.defaultValue || "");
    }
  }, [current]);

  const closeCurrent = () => {
    setQueue((prev) => prev.slice(1));
  };

  if (!current) return null;

  if (current.kind === "confirm") {
    return (
      <AlertDialog
        open
        onOpenChange={(open) => {
          if (!open) {
            current.resolve(false);
            closeCurrent();
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{current.title}</AlertDialogTitle>
            <AlertDialogDescription>{current.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              className="min-h-[44px] sm:min-h-[36px]"
              onClick={() => {
                current.resolve(false);
                closeCurrent();
              }}
            >
              {current.cancelLabel || "Cancel"}
            </AlertDialogCancel>
            <AlertDialogAction
              className={
                current.destructive
                  ? "min-h-[44px] sm:min-h-[36px] bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  : "min-h-[44px] sm:min-h-[36px]"
              }
              onClick={() => {
                current.resolve(true);
                closeCurrent();
              }}
            >
              {current.confirmLabel || "Confirm"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          current.resolve(null);
          closeCurrent();
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{current.title}</DialogTitle>
          {current.description ? <DialogDescription>{current.description}</DialogDescription> : null}
        </DialogHeader>
        <div className="py-2">
          <Input
            autoFocus
            value={promptValue}
            onChange={(e) => setPromptValue(e.target.value)}
            placeholder={current.placeholder}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                current.resolve(promptValue);
                closeCurrent();
              }
            }}
          />
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              current.resolve(null);
              closeCurrent();
            }}
          >
            Cancel
          </Button>
          <Button
            onClick={() => {
              current.resolve(promptValue);
              closeCurrent();
            }}
          >
            {current.confirmLabel || "Submit"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
