'use client';

import { useQuery } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Laptop } from "lucide-react";

function computeBookValue(asset: any, assignedAt?: string | null): {
  purchasePrice: number | null;
  bookValue: number | null;
  methodLabel: string;
} {
  // M-P1-16: Read authoritative purchasePrice without fabricating ₹50,000/₹35,000 fallbacks
  const rawPrice = asset?.purchasePrice ?? asset?.purchaseCost ?? asset?.cost;
  const purchasePrice =
    rawPrice !== null && rawPrice !== undefined && rawPrice !== "" && Number.isFinite(Number(rawPrice)) && Number(rawPrice) > 0
      ? Number(rawPrice)
      : null;

  if (purchasePrice === null) {
    return {
      purchasePrice: null,
      bookValue: null,
      methodLabel: asset?.depreciationMethod || "Not Configured",
    };
  }

  const salvageValue = Number(asset?.salvageValue ?? 0);
  const usefulLifeYears = Math.max(1, Number(asset?.usefulLifeYears ?? 3));
  const startRaw = asset?.purchaseDate || assignedAt || asset?.createdAt;
  const startDate = startRaw ? new Date(startRaw) : null;
  const elapsedYears =
    startDate && !Number.isNaN(startDate.getTime())
      ? Math.max(0, (Date.now() - startDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000))
      : 0;

  if (asset?.currentBookValue != null && Number.isFinite(Number(asset.currentBookValue))) {
    return {
      purchasePrice,
      bookValue: Math.max(0, Math.round(Number(asset.currentBookValue))),
      methodLabel: asset?.depreciationMethod || "Straight Line (SLM)",
    };
  }

  const depreciableBase = Math.max(0, purchasePrice - salvageValue);
  const annualDep = depreciableBase / usefulLifeYears;
  const accumulated = Math.min(depreciableBase, annualDep * elapsedYears);
  const bookValue = Math.max(salvageValue, Math.round(purchasePrice - accumulated));

  return {
    purchasePrice,
    bookValue,
    methodLabel: asset?.depreciationMethod || `Straight Line (${usefulLifeYears}y)`,
  };
}

export default function MeAssetDepreciationsPage() {
  const { data: assignments = [], isLoading } = useQuery<any[]>({
    queryKey: ["me-asset-depreciations"],
    queryFn: async () => {
      const res = await api.get("/api/v1/me/assets");
      return unwrapArray<any>(res);
    },
  });

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Asset Valuation & Depreciation"
        description="View actual purchase price and straight-line book value for company equipment assigned to your custody."
      />

      <Card>
        <CardHeader>
          <CardTitle>Custody Equipment Valuation Schedule</CardTitle>
          <CardDescription>
            Based on recorded asset purchase prices from IT Asset Management.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="py-8 text-center text-muted-foreground">Loading asset valuation records...</div>
          ) : assignments.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground">No assets currently assigned to your custody.</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Asset Name / Tag</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Assigned Date</TableHead>
                    <TableHead>Purchase Price</TableHead>
                    <TableHead>Est. Current Book Value</TableHead>
                    <TableHead>Depreciation Method</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assignments.map((item: any) => {
                    const asset = item.asset || item;
                    const { purchasePrice, bookValue, methodLabel } = computeBookValue(asset, item.assignedAt);
                    return (
                      <TableRow key={item.id}>
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-2">
                            <Laptop className="h-4 w-4 text-primary shrink-0" />
                            <div>
                              <div>{asset.name || asset.title || "Enterprise Hardware"}</div>
                              <div className="text-xs text-muted-foreground tabular-nums">
                                {asset.assetTag || asset.serialNumber || "—"}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          {asset.categoryRel?.name || asset.category?.name || asset.category || "IT Equipment"}
                        </TableCell>
                        <TableCell>
                          {item.assignedAt ? new Date(item.assignedAt).toLocaleDateString() : "—"}
                        </TableCell>
                        <TableCell className="tabular-nums font-medium">
                          {purchasePrice !== null
                            ? `₹${purchasePrice.toLocaleString("en-IN")}`
                            : <span className="text-muted-foreground">Not Recorded</span>}
                        </TableCell>
                        <TableCell className="tabular-nums font-semibold text-emerald-600">
                          {bookValue !== null
                            ? `₹${bookValue.toLocaleString("en-IN")}`
                            : <span className="text-muted-foreground font-normal">—</span>}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{methodLabel}</Badge>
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
    </div>
  );
}
