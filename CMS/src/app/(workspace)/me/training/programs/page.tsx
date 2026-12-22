"use client";

import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { Layers, Search, Eye, ExternalLink, RefreshCw, Clock } from "lucide-react";

export default function MeTrainingProgramsPage() {
  const [search, setSearch] = useState("");
  const [detailProgram, setDetailProgram] = useState<any | null>(null);

  const { data: programs = [], isLoading, isFetching, refetch } = useQuery<any[]>({
    queryKey: ["me-training-programs"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/training/programs");
      return unwrapArray<any>(res);
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = [...programs].sort((a, b) =>
      String(a?.name || a?.title || "").localeCompare(String(b?.name || b?.title || ""))
    );
    if (!q) return list;
    return list.filter(
      (p: any) =>
        String(p?.name || p?.title || "").toLowerCase().includes(q) ||
        String(p?.category || "").toLowerCase().includes(q) ||
        String(p?.description || "").toLowerCase().includes(q)
    );
  }, [programs, search]);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Training Programs Catalog"
        description="Explore available corporate training tracks, mandatory compliance modules, and skill development curricula."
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
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Layers className="size-4 text-primary" />
              Available Programs ({filtered.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Inspect curriculum details, estimated duration, and course materials.
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search programs..."
              className="pl-9 h-9 text-xs"
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading training catalog...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No training programs available.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Program Name</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Duration</TableHead>
                    <TableHead>Delivery</TableHead>
                    <TableHead className="text-right">Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((p: any) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <div className="font-semibold text-sm">{p.name || p.title || "Training Program"}</div>
                        {p.description && (
                          <p className="text-xs text-muted-foreground max-w-md truncate">{p.description}</p>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">
                          {p.category || p.trainingType?.name || "General"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3.5 text-muted-foreground" />
                          {Number(p.durationHours || 0) > 0 ? `${p.durationHours} hrs` : "Self-paced"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="capitalize text-xs">
                          {p.isMandatory ? "Mandatory" : "Elective"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDetailProgram(p)}
                          className="h-8 text-xs gap-1"
                        >
                          <Eye className="size-3.5" />
                          View
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(detailProgram)} onOpenChange={(o) => !o && setDetailProgram(null)}>
        <DialogContent className="sm:max-w-lg rounded-xl">
          <DialogHeader>
            <DialogTitle>{detailProgram?.name || detailProgram?.title || "Program Details"}</DialogTitle>
            <DialogDescription>
              {detailProgram?.category || "Corporate Learning"} ·{" "}
              {Number(detailProgram?.durationHours || 0) > 0
                ? `${detailProgram.durationHours} hours`
                : "Self-paced"}
            </DialogDescription>
          </DialogHeader>
          {detailProgram && (
            <div className="space-y-3 py-2 text-xs">
              <p className="text-muted-foreground bg-muted/30 p-3 rounded-lg leading-relaxed whitespace-pre-wrap">
                {detailProgram.description || "No detailed syllabus description provided yet."}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-muted/40">
                  <p className="text-muted-foreground">Passing Score</p>
                  <p className="font-semibold mt-0.5">
                    {detailProgram.passingScore != null ? `${detailProgram.passingScore}%` : "Completion based"}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-muted/40">
                  <p className="text-muted-foreground">Track Type</p>
                  <p className="font-semibold mt-0.5">
                    {detailProgram.isMandatory ? "Mandatory Compliance" : "Optional Upskilling"}
                  </p>
                </div>
              </div>
              {detailProgram.materialsUrl && (
                <a
                  href={detailProgram.materialsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-primary font-semibold hover:underline"
                >
                  <ExternalLink className="size-3.5" />
                  Open Learning Materials
                </a>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDetailProgram(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
