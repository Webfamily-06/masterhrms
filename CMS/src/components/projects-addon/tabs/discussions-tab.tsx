"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Search, Plus, Send, SmilePlus, Trash2, MessageSquare, ThumbsUp, Rocket, Heart, CheckCircle2, Flame } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  getInitials,
  type ProjectDiscussionThread,
} from "../types";

const QUICK_REACTIONS = [
  { key: "thumbs_up", label: "Like", icon: "ph ph-thumbs-up" },
  { key: "rocket", label: "Launch", icon: "ph ph-rocket-launch" },
  { key: "heart", label: "Appreciate", icon: "ph ph-heart" },
  { key: "check", label: "Approved", icon: "ph ph-check-circle" },
  { key: "flame", label: "Great", icon: "ph ph-fire" },
];

function renderReactionIcon(key: string) {
  const found = QUICK_REACTIONS.find((r) => r.key === key);
  if (found) {
    return <i className={cn(found.icon, "text-xs text-primary")} aria-hidden="true" />;
  }
  return <i className="ph ph-thumbs-up text-xs text-primary" aria-hidden="true" />;
}

function renderMessageWithLinks(text: string) {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = String(text || "").split(urlRegex);
  return parts.map((part, i) =>
    /^https?:\/\//i.test(part) ? (
      <a
        key={i}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        className="text-primary underline underline-offset-2 hover:text-primary/80 break-all"
      >
        {part}
      </a>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

interface DiscussionsTabProps {
  projectId: string;
  chatThreadId?: string | null;
  portalMode?: "tenant" | "hr" | "employee";
  canCreate: boolean;
  canDelete: boolean;
}

export function DiscussionsTab({
  projectId,
  chatThreadId: initialThreadId,
  portalMode = "tenant",
  canCreate,
  canDelete,
}: DiscussionsTabProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [newPostOpen, setNewPostOpen] = useState(false);
  const [newPostContent, setNewPostContent] = useState("");
  const [openThreadIds, setOpenThreadIds] = useState<Record<string, boolean>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const { data: discussionPayload, isLoading } = useQuery<{
    threads: ProjectDiscussionThread[];
    threadId?: string | null;
  }>({
    queryKey: ["project-discussions", projectId, search],
    queryFn: async () => {
      const res: any = await api.get(
        `/projects/${projectId}/discussions${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ""}`
      );
      const raw = res?.data || res || {};
      return {
        threads: Array.isArray(raw.threads) ? raw.threads : [],
        threadId: raw.threadId || null,
      };
    },
    enabled: Boolean(projectId),
  });
  const threads = discussionPayload?.threads || [];
  const activeThreadId = discussionPayload?.threadId || initialThreadId || null;
  const chatBaseRoute = portalMode === "employee" ? "/me/chat" : "/chat";
  const chatHref = activeThreadId ? `${chatBaseRoute}?thread=${encodeURIComponent(activeThreadId)}` : chatBaseRoute;

  const postMutation = useMutation({
    mutationFn: async (payload: { content: string; parentId?: string }) =>
      api.post(`/projects/${projectId}/discussions`, payload),
    onSuccess: (_data, vars) => {
      if (vars.parentId) {
        setReplyDrafts((prev) => ({ ...prev, [vars.parentId!]: "" }));
      } else {
        setNewPostContent("");
        setNewPostOpen(false);
        toast.success("Discussion thread posted");
      }
      queryClient.invalidateQueries({ queryKey: ["project-discussions", projectId] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to post"),
  });

  const reactMutation = useMutation({
    mutationFn: async ({ did, emoji }: { did: string; emoji: string }) =>
      api.post(`/projects/${projectId}/discussions/${did}/react`, { emoji }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project-discussions", projectId] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (did: string) => api.delete(`/projects/${projectId}/discussions/${did}`),
    onSuccess: () => {
      toast.success("Discussion deleted");
      queryClient.invalidateQueries({ queryKey: ["project-discussions", projectId] });
    },
  });

  return (
    <div className="space-y-5" data-testid="project-tab-discussions">
      {/* Search + Start Thread */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="size-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            data-testid="input-discussion-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search for a thread"
            className="h-10 pl-10 pr-12 rounded-xl bg-muted/40 border-border/60 text-xs"
          />
          <span className="text-[10px] font-medium text-muted-foreground border border-border/60 rounded px-1.5 py-0.5 absolute right-3 top-1/2 -translate-y-1/2 bg-card">
            ⌘1
          </span>
        </div>
        <Link href={chatHref}>
          <Button
            type="button"
            variant="outline"
            data-testid="btn-open-project-chat-group"
            className="h-10 px-3.5 rounded-xl font-medium text-xs gap-1.5 shrink-0"
          >
            <MessageSquare className="size-3.5 text-primary" />
            Open in Chat Group
          </Button>
        </Link>
        {canCreate && (
          <Button
            type="button"
            variant="primary"
            data-testid="btn-new-discussion"
            onClick={() => setNewPostOpen((p) => !p)}
            className="h-10 px-4 rounded-xl font-semibold text-xs gap-1.5 shrink-0"
          >
            <Plus className="size-4" />
            New Discussion
          </Button>
        )}
      </div>

      {/* New Thread Composer */}
      {newPostOpen && canCreate && (
        <div className="bg-card border border-border/80 rounded-2xl p-4 space-y-3 shadow-xs">
          <Textarea
            data-testid="input-new-discussion-content"
            value={newPostContent}
            onChange={(e) => setNewPostContent(e.target.value)}
            placeholder="Start a project update, kickoff summary, or share links and agenda..."
            rows={4}
            className="rounded-xl text-xs bg-muted/30"
          />
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setNewPostOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              data-testid="btn-submit-new-discussion"
              disabled={!newPostContent.trim() || postMutation.isPending}
              onClick={() => postMutation.mutate({ content: newPostContent.trim() })}
              className="gap-1.5"
            >
              <Send className="size-3.5" />
              Post Thread
            </Button>
          </div>
        </div>
      )}

      {/* Threads Stack */}
      {isLoading ? (
        <div className="text-xs text-muted-foreground py-8 text-center">Loading discussions...</div>
      ) : threads.length === 0 ? (
        <div className="bg-card border border-dashed border-border/80 rounded-2xl p-10 text-center space-y-2">
          <p className="text-sm font-medium text-foreground">No project discussions yet</p>
          <p className="text-xs text-muted-foreground">
            Start the conversation by posting kickoff notes, links, or questions for your team.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {threads.map((thread) => {
            const isOpen = Boolean(openThreadIds[thread.id]);
            const reactionEntries = Object.entries(thread.reactions || {});
            const replyText = replyDrafts[thread.id] || "";

            return (
              <div
                key={thread.id}
                data-testid={`discussion-thread-${thread.id}`}
                className="bg-card border border-border/80 rounded-2xl p-5 shadow-2xs space-y-4"
              >
                {/* Author Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <Avatar className="size-10 shrink-0">
                      {thread.authorAvatar && <AvatarImage src={thread.authorAvatar} alt={thread.authorName} />}
                      <AvatarFallback className="bg-teal-500/15 text-teal-700 font-semibold text-xs">
                        {getInitials(thread.authorName)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">{thread.authorName}</span>
                        <span className="text-xs text-muted-foreground">
                          {new Date(thread.createdAt).toLocaleString("en-US", {
                            hour: "2-digit",
                            minute: "2-digit",
                            day: "numeric",
                            month: "long",
                            year: "numeric",
                          })}
                        </span>
                      </div>
                      <div className="text-[13px] text-muted-foreground whitespace-pre-line leading-relaxed">
                        {renderMessageWithLinks(thread.content)}
                      </div>
                    </div>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => deleteMutation.mutate(thread.id)}
                      className="text-muted-foreground/60 hover:text-rose-600 cursor-pointer p-1"
                      title="Delete Thread"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>

                {/* Reaction Bar */}
                {!isOpen && (
                  <div className="flex items-center gap-2 flex-wrap pl-[54px]">
                    {reactionEntries.map(([emoji, users]) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => canCreate && reactMutation.mutate({ did: thread.id, emoji })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-muted/60 hover:bg-muted text-xs border border-border/50 cursor-pointer"
                      >
                        {renderReactionIcon(emoji)}
                        <span className="text-[11px] font-medium text-muted-foreground">{users.length}</span>
                      </button>
                    ))}
                    {canCreate && (
                      <Popover>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            className="size-7 rounded-full bg-muted/60 hover:bg-muted inline-flex items-center justify-center text-muted-foreground cursor-pointer"
                          >
                            <Plus className="size-3.5" />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent align="start" className="w-auto p-1.5 rounded-xl flex gap-1">
                          {QUICK_REACTIONS.map((rx) => (
                            <button
                              key={rx.key}
                              type="button"
                              title={rx.label}
                              onClick={() => reactMutation.mutate({ did: thread.id, emoji: rx.key })}
                              className="size-8 rounded-lg hover:bg-muted text-sm flex items-center justify-center cursor-pointer"
                            >
                              <i className={rx.icon} aria-hidden="true" />
                            </button>
                          ))}
                        </PopoverContent>
                      </Popover>
                    )}
                  </div>
                )}

                {/* Replies Summary Footer */}
                {!isOpen && (
                  <div className="flex items-center justify-between gap-3 pt-3 border-t border-border/60 pl-[54px]">
                    <div className="flex items-center gap-2.5 text-xs">
                      {thread.replies.length > 0 && (
                        <div className="flex items-center -space-x-2">
                          {thread.replies.slice(0, 3).map((r) => (
                            <Avatar key={r.id} className="size-6 border-2 border-card">
                              {r.authorAvatar && <AvatarImage src={r.authorAvatar} alt={r.authorName} />}
                              <AvatarFallback className="text-[9px] bg-primary/15 text-primary">
                                {getInitials(r.authorName)}
                              </AvatarFallback>
                            </Avatar>
                          ))}
                        </div>
                      )}
                      <span className="font-semibold text-foreground">
                        {thread.replyCount} {thread.replyCount === 1 ? "reply" : "replies"}
                      </span>
                      {thread.lastReplyAt && (
                        <span className="text-muted-foreground">
                          last reply {new Date(thread.lastReplyAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      data-testid={`btn-open-thread-${thread.id}`}
                      onClick={() => setOpenThreadIds((prev) => ({ ...prev, [thread.id]: true }))}
                      className="text-xs font-semibold text-primary hover:text-primary/80 cursor-pointer"
                    >
                      Open Thread
                    </button>
                  </div>
                )}

                {/* Expanded Replies View (Matches Thread Opened Mockup) */}
                {isOpen && (
                  <div className="pl-[54px] space-y-3 pt-1">
                    {thread.replies.map((reply) => {
                      const replyReactions = Object.entries(reply.reactions || {});
                      return (
                        <div
                          key={reply.id}
                          className="bg-muted/20 border border-border/70 rounded-2xl p-4 space-y-3"
                        >
                          <div className="flex items-start gap-3">
                            <Avatar className="size-9 shrink-0">
                              {reply.authorAvatar && <AvatarImage src={reply.authorAvatar} alt={reply.authorName} />}
                              <AvatarFallback className="text-[10px] font-semibold bg-primary/15 text-primary">
                                {getInitials(reply.authorName)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="space-y-1.5 min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-semibold text-foreground">{reply.authorName}</span>
                                  <span className="text-[11px] text-muted-foreground">
                                    {new Date(reply.createdAt).toLocaleString()}
                                  </span>
                                </div>
                              </div>
                              <div className="text-xs text-muted-foreground leading-relaxed whitespace-pre-line">
                                {renderMessageWithLinks(reply.content)}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                            <div className="flex items-center gap-1.5">
                              {replyReactions.map(([em, users]) => (
                                <button
                                  key={em}
                                  type="button"
                                  onClick={() => canCreate && reactMutation.mutate({ did: reply.id, emoji: em })}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-card border border-border/60 text-xs cursor-pointer"
                                >
                                  {renderReactionIcon(em)}
                                  <span className="text-[10px] text-muted-foreground">{users.length}</span>
                                </button>
                              ))}
                              {canCreate && (
                                <Popover>
                                  <PopoverTrigger asChild>
                                    <button
                                      type="button"
                                      className="size-6 rounded-full bg-card border border-border/60 inline-flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                                    >
                                      <SmilePlus className="size-3" />
                                    </button>
                                  </PopoverTrigger>
                                  <PopoverContent align="end" className="w-auto p-1.5 rounded-xl flex gap-1">
                                    {QUICK_REACTIONS.map((rx) => (
                                      <button
                                        key={rx.key}
                                        type="button"
                                        title={rx.label}
                                        onClick={() => reactMutation.mutate({ did: reply.id, emoji: rx.key })}
                                        className="size-7 rounded hover:bg-muted text-sm flex items-center justify-center cursor-pointer"
                                      >
                                        <i className={rx.icon} aria-hidden="true" />
                                      </button>
                                    ))}
                                  </PopoverContent>
                                </Popover>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Inline Reply Input Card */}
                    {canCreate && (
                      <div className="flex items-center gap-2 bg-card border border-border/80 rounded-xl px-3 py-1.5 shadow-2xs">
                        <Input
                          data-testid={`input-thread-reply-${thread.id}`}
                          value={replyText}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [thread.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && replyText.trim()) {
                              postMutation.mutate({ content: replyText.trim(), parentId: thread.id });
                            }
                          }}
                          placeholder="Send Your Message ..."
                          className="border-0 bg-transparent shadow-none focus-visible:ring-0 text-xs h-8 flex-1 px-1"
                        />
                        <button
                          type="button"
                          data-testid={`btn-send-reply-${thread.id}`}
                          disabled={!replyText.trim() || postMutation.isPending}
                          onClick={() =>
                            postMutation.mutate({ content: replyText.trim(), parentId: thread.id })
                          }
                          className="size-7 rounded-lg inline-flex items-center justify-center text-primary hover:bg-primary/10 disabled:opacity-40 cursor-pointer"
                        >
                          <Send className="size-4" />
                        </button>
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenThreadIds((prev) => ({ ...prev, [thread.id]: false }))
                        }
                        className="text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        Collapse Thread
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
