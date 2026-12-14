'use client';
import {  createFileRoute  } from "@/src/lib/router-compat";
import { useQuery } from "@tanstack/react-query";
import { api, getAuthToken } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { PdfIcon } from "@/components/ui/document-export-icons";
import {
  FileText,
  ShieldCheck,
  Building,
  RefreshCw,
  ExternalLink,
} from "lucide-react";



export default function MeStatutoryFormsPage() {
  const { data: formsData, isLoading, refetch } = useQuery({
    queryKey: ["me-payroll-statutory-forms"],
    queryFn: async () => {
      const res = await api.get("/api/v1/me/payroll/statutory-forms");
      return (res as any)?.data ?? res;
    },
  });

  const employeeInfo = formsData?.employeeInfo;
  const forms = formsData?.availableForms || [];

  const handleDownloadForm = async (code: string) => {
    try {
      const token = getAuthToken();
      const resp = await fetch(`/api/v1/me/payroll/statutory-forms/${encodeURIComponent(code)}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.error || "Download failed");
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${code}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`${code} downloaded`);
    } catch (err: any) {
      toast.error(err?.message || `Failed to download ${code}`);
    }
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Statutory Certificates & PF/ESI Forms"
        description="Download your annual Form 16 TDS certificate, investment declaration Form 12BB, and pre-filled EPF declarations."
      >
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5">
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
        </div>
      </PageHeader>

      {/* Profile Statutory Identification Card */}
      <Card className="border-emerald-200 bg-emerald-50/40 dark:bg-emerald-950/20">
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-xs uppercase font-bold text-muted-foreground">Statutory Profile Verified</span>
            <div className="font-bold text-base">{employeeInfo?.name} ({employeeInfo?.code})</div>
            <div className="text-xs text-muted-foreground">
              PAN: <span className="tabular-nums">{employeeInfo?.pan}</span> • UAN: <span className="tabular-nums">{employeeInfo?.uan}</span>
            </div>
          </div>
          <Badge variant="default" className="bg-emerald-600 text-white">Statutory Active</Badge>
        </CardContent>
      </Card>

      {/* Forms Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {forms.map((f: any) => (
          <Card key={f.code} className="hover:border-primary/50 transition-colors">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <Badge variant="outline" className="tabular-nums text-xs">{f.code}</Badge>
                {f.year && <Badge variant="secondary">{f.year}</Badge>}
              </div>
              <CardTitle className="text-base mt-2">{f.title}</CardTitle>
              <CardDescription>
                Generated using official payroll records verified by finance.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="flex items-center justify-between border-t pt-3 mt-2">
                <span className="text-xs text-muted-foreground">Ready for download</span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleDownloadForm(f.code)}
                  className="gap-1"
                >
                  <PdfIcon className="size-3.5" /> Download PDF
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
