'use client';

import { useQuery } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FileCheck } from "lucide-react";

export default function MeInterviewRoundsPage() {
  // M-P1-16: Safely unwrap top-level array OR wrapped `res.data`
  const { data: rounds = [], isLoading } = useQuery<any[]>({
    queryKey: ["me-interview-rounds"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/hr/recruitment/interview-rounds");
      if (Array.isArray(res)) return res;
      if (Array.isArray(res?.data)) return res.data;
      return unwrapArray<any>(res);
    },
  });

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Interview Rounds & Evaluation Stages"
        description="Review standardized recruitment stages, evaluation rubrics, and interviewer scorecards used across candidate pipelines."
      />

      <Card>
        <CardHeader>
          <CardTitle>Standard Evaluation Stages ({rounds.length})</CardTitle>
          <CardDescription>
            Pipeline assessment phases and interviewer expectations.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="py-8 text-center text-muted-foreground">Loading interview rounds...</div>
          ) : rounds.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground">No interview rounds defined.</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Stage / Round Name</TableHead>
                    <TableHead>Sequence</TableHead>
                    <TableHead>Focus Area</TableHead>
                    <TableHead>Scorecard Template</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rounds.map((round: any, idx: number) => (
                    <TableRow key={round.id || idx}>
                      <TableCell className="font-medium flex items-center gap-2">
                        <FileCheck className="h-4 w-4 text-primary shrink-0" />
                        {round.name || round.title || "Evaluation Stage"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          Round {round.order || round.sequence || round.sortOrder || idx + 1}
                        </Badge>
                      </TableCell>
                      <TableCell>{round.type || round.category || "Technical & Behavioral"}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {round.scorecardTemplate || round.description || "Standard 5-Point Evaluation Form"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
