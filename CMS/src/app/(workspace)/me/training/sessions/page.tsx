"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Calendar, MapPin, Eye, CheckCircle2, UserPlus, RefreshCw, ExternalLink } from "lucide-react";

function formatDate(val?: string | null) {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

export default function MeTrainingSessionsPage() {
  const queryClient = useQueryClient();
  const [detailSession, setDetailSession] = useState<any | null>(null);
  const [registeredIds, setRegisteredIds] = useState<Set<string>>(new Set());

  const { data: sessions = [], isLoading, isFetching, refetch } = useQuery<any[]>({
    queryKey: ["me-training-sessions"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/training/sessions");
      return unwrapArray<any>(res);
    },
  });

  // M-P1-15: Real self-registration action wired to POST /api/me/training/sessions/:id/register
  const registerMutation = useMutation({
    mutationFn: async (sessionId: string) =>
      api.post(`/api/me/training/sessions/${sessionId}/register`, {}),
    onSuccess: (_data, sessionId) => {
      toast.success("Successfully registered for training session");
      setRegisteredIds((prev) => new Set(prev).add(sessionId));
      queryClient.invalidateQueries({ queryKey: ["me-training-sessions"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to register for session");
    },
  });

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Training Sessions"
        description="Browse upcoming instructor-led workshops and live webinars, view session details, and register with one click."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="h-9 text-xs gap-1.5"
          >
            <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Calendar className="size-4 text-primary" />
            Scheduled Training Sessions ({sessions.length})
          </CardTitle>
          <CardDescription className="text-xs">
            View session schedules or register to reserve your seat.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading training sessions...
            </div>
          ) : sessions.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No training sessions are scheduled at this time.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Session Title</TableHead>
                    <TableHead>Program</TableHead>
                    <TableHead>Date &amp; Time</TableHead>
                    <TableHead>Location / Mode</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sessions.map((s: any) => {
                    const isRegistered = Boolean(s.isRegistered || s.registered || registeredIds.has(s.id));
                    return (
                      <TableRow key={s.id}>
                        <TableCell className="font-semibold text-sm">
                          {s.title || s.name || "Training Session"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {s.course?.title || s.program?.name || s.trainingProgram?.name || "—"}
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          {formatDate(s.startDate || s.sessionDate)}
                          {s.startTime ? ` · ${s.startTime}` : ""}
                        </TableCell>
                        <TableCell className="text-xs">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3.5 text-primary/70" />
                            {s.location || s.mode || "Virtual / Classroom"}
                          </span>
                        </TableCell>
                        <TableCell>
                          {isRegistered ? (
                            <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs gap-1">
                              <CheckCircle2 className="size-3" /> Registered
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="capitalize text-xs">
                              {s.status || "scheduled"}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDetailSession(s)}
                              className="h-8 text-xs gap-1"
                            >
                              <Eye className="size-3.5" />
                              View
                            </Button>
                            {!isRegistered && (
                              <Button
                                size="sm"
                                disabled={registerMutation.isPending}
                                onClick={() => registerMutation.mutate(s.id)}
                                className="h-8 text-xs gap-1"
                              >
                                <UserPlus className="size-3.5" />
                                Register
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(detailSession)} onOpenChange={(o) => !o && setDetailSession(null)}>
        <DialogContent className="sm:max-w-lg rounded-xl">
          <DialogHeader>
            <DialogTitle>{detailSession?.title || detailSession?.name || "Session Details"}</DialogTitle>
            <DialogDescription>
              {formatDate(detailSession?.startDate || detailSession?.sessionDate)}
              {detailSession?.startTime ? ` at ${detailSession.startTime}` : ""} ·{" "}
              {detailSession?.location || detailSession?.mode || "Virtual"}
            </DialogDescription>
          </DialogHeader>
          {detailSession && (
            <div className="space-y-3 py-2 text-xs">
              {detailSession.description && (
                <p className="text-muted-foreground bg-muted/30 p-3 rounded-lg leading-relaxed">
                  {detailSession.description}
                </p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-muted/40">
                  <p className="text-muted-foreground">Instructor / Trainer</p>
                  <p className="font-semibold mt-0.5">{detailSession.trainerName || detailSession.instructor || "Assigned Trainer"}</p>
                </div>
                <div className="p-3 rounded-lg bg-muted/40">
                  <p className="text-muted-foreground">Capacity</p>
                  <p className="font-semibold mt-0.5">
                    {detailSession.maxParticipants ? `${detailSession.maxParticipants} seats` : "Open"}
                  </p>
                </div>
              </div>
              {detailSession.meetingUrl && (
                <a
                  href={detailSession.meetingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-primary font-semibold hover:underline"
                >
                  <ExternalLink className="size-3.5" />
                  Join Session Link
                </a>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDetailSession(null)}>
              Close
            </Button>
            {detailSession && !detailSession.isRegistered && !registeredIds.has(detailSession.id) && (
              <Button
                size="sm"
                disabled={registerMutation.isPending}
                onClick={() => registerMutation.mutate(detailSession.id)}
              >
                {registerMutation.isPending ? "Registering..." : "Register for Session"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
