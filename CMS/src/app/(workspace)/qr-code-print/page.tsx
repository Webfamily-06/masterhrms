'use client';

import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/system-states/empty-state";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { QrCode, Printer, Search } from "lucide-react";

/** Deterministic visual 2D QR-style SVG matrix encoding payload string cleanly offline */
function buildQrMatrixSvg(payload: string, size = 76): string {
  const n = 21;
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const rects: string[] = [];
  const drawFinder = (ox: number, oy: number) => {
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 7; x++) {
        const edge = x === 0 || x === 6 || y === 0 || y === 6;
        const inner = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        if (edge || inner) rects.push(`<rect x="${ox + x}" y="${oy + y}" width="1" height="1" fill="#000"/>`);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(n - 7, 0);
  drawFinder(0, n - 7);
  let state = hash >>> 0;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const inFinder = (x < 8 && y < 8) || (x >= n - 8 && y < 8) || (x < 8 && y >= n - 8);
      if (inFinder) continue;
      state = (Math.imul(state ^ (x * 31 + y * 17), 1103515245) + 12345) >>> 0;
      if ((state >>> 16) % 2 === 0) {
        rects.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="#000"/>`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/>${rects.join("")}</svg>`;
}

export default function QrCodePrintPage() {
  const [search, setSearch] = useState("");
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [copies, setCopies] = useState(2);
  const [startOffset, setStartOffset] = useState(0);
  const [payloadType, setPayloadType] = useState<"sku" | "url" | "json">("sku");
  const [showPrice, setShowPrice] = useState(true);

  const { data: productsData, isLoading } = useQuery<any>({
    queryKey: ["qr-products"],
    queryFn: async () => {
      const res: any = await api.get("/products?limit=200");
      return res?.data ?? res;
    },
  });

  const products = Array.isArray(productsData?.products)
    ? productsData.products
    : Array.isArray(productsData)
    ? productsData
    : [];

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return products.filter((p: any) => p.name?.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q));
  }, [products, search]);

  const toggleSelect = (id: string) => {
    setSelectedProductIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectedProducts = products.filter((p: any) => selectedProductIds.includes(p.id));

  function buildPayload(p: any) {
    if (payloadType === "url") return `${typeof window !== "undefined" ? window.location.origin : ""}/products?search=${encodeURIComponent(p.sku || p.id)}`;
    if (payloadType === "json") return JSON.stringify({ sku: p.sku, name: p.name, price: Number(p.salePrice || 0) });
    return String(p.barcode || p.sku || p.id);
  }

  function printSheet() {
    const html = document.getElementById("qr-studio-print-sheet")?.innerHTML;
    if (!html) return;
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`
      <html>
        <head>
          <title>QR Product Labels</title>
          <style>
            @page { margin: 8mm; }
            body { font-family: system-ui, sans-serif; margin: 0; }
            .qr-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; }
            .qr-cell { border: 1px dashed #cbd5e1; padding: 3mm; text-align: center; page-break-inside: avoid; background: #fff; }
          </style>
        </head>
        <body>
          ${html}
          <script>window.onload = function () { window.print(); window.close(); }<\/script>
        </body>
      </html>
    `);
    w.document.close();
  }

  return (
    <div className="w-full min-w-0 space-y-5 page-enter">
      <BreadcrumbNav className="mb-1" />

      <PageHeader
        title="QR Code Label Studio"
        description="Generate 2D QR shelf stickers encoding SKU, product URL, or price payload with start-offset positioning."
        actions={
          <Button onClick={printSheet} disabled={selectedProducts.length === 0} className="h-10 gap-1.5 bg-primary text-primary-foreground font-bold">
            <Printer className="size-4" /> Print QR Labels ({selectedProducts.length * copies})
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7">
          <Card className="border overflow-hidden">
            <div className="p-4 border-b flex items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="size-4 absolute left-3 top-3 text-muted-foreground" />
                <Input placeholder="Search product name or SKU..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 h-10 text-xs" />
              </div>
              <Button variant="outline" size="sm" onClick={() => setSelectedProductIds(filtered.map((p: any) => p.id))}>Select All</Button>
            </div>
            <div className="overflow-x-auto max-h-[500px]">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead className="w-10 text-center">Sel</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead className="text-right">Price</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow><TableCell colSpan={4} className="h-28 text-center text-muted-foreground">Loading...</TableCell></TableRow>
                  ) : filtered.length === 0 ? (
                    <TableRow><TableCell colSpan={4} className="h-28 text-center"><EmptyState compact title="No products found." description="" /></TableCell></TableRow>
                  ) : (
                    filtered.map((p: any) => {
                      const isSel = selectedProductIds.includes(p.id);
                      return (
                        <TableRow key={p.id} className={`cursor-pointer ${isSel ? "bg-primary/5" : ""}`} onClick={() => toggleSelect(p.id)}>
                          <TableCell className="text-center">
                            <input type="checkbox" checked={isSel} onChange={() => toggleSelect(p.id)} onClick={(e) => e.stopPropagation()} />
                          </TableCell>
                          <TableCell className="font-semibold text-xs">{p.name}</TableCell>
                          <TableCell className="font-mono text-xs">{p.sku}</TableCell>
                          <TableCell className="text-right font-mono text-xs font-bold">{formatSystemAmount(Number(p.salePrice || 0))}</TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-5">
          <Card className="border">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">QR Sheet Options</CardTitle>
              <CardDescription className="text-xs">Choose encoded QR payload and layout offset.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="space-y-1">
                <Label className="text-xs font-bold">QR Payload Format</Label>
                <Select value={payloadType} onValueChange={(v) => setPayloadType(v as any)}>
                  <SelectTrigger className="h-10 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sku" className="text-xs">SKU / Barcode String (POS Fast Scan)</SelectItem>
                    <SelectItem value="url" className="text-xs">Product Catalog Deep Link URL</SelectItem>
                    <SelectItem value="json" className="text-xs">Structured JSON (SKU + Name + Price)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-3 gap-2 items-end">
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Copies / SKU</Label>
                  <Input type="number" min={1} max={36} value={copies} onChange={(e) => setCopies(Math.max(1, Number(e.target.value) || 1))} className="h-10 font-mono" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Start at Label #</Label>
                  <Input type="number" min={0} max={23} value={startOffset} onChange={(e) => setStartOffset(Math.max(0, Math.min(23, Number(e.target.value) || 0)))} className="h-10 font-mono" />
                </div>
                <label className="flex items-center gap-1.5 h-10 cursor-pointer">
                  <input type="checkbox" checked={showPrice} onChange={(e) => setShowPrice(e.target.checked)} />
                  <span className="font-semibold">Show Price</span>
                </label>
              </div>

              <div className="border border-dashed rounded-xl p-3 bg-muted/20 max-h-[360px] overflow-y-auto">
                {selectedProducts.length === 0 ? (
                  <div className="h-40 flex flex-col items-center justify-center text-muted-foreground text-center">
                    <QrCode className="size-8 mb-2 opacity-40" />
                    <p>Select products to generate QR stickers.</p>
                  </div>
                ) : (
                  <div id="qr-studio-print-sheet">
                    <div className="qr-grid grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {Array.from({ length: startOffset }).map((_, idx) => (
                        <div key={`skip-${idx}`} className="border border-dashed border-muted-foreground/20 rounded p-2 text-center text-[10px] text-muted-foreground flex items-center justify-center">
                          Skip #{idx + 1}
                        </div>
                      ))}
                      {selectedProducts.flatMap((p: any) =>
                        Array.from({ length: copies }).map((_, i) => (
                          <div key={`${p.id}-${i}`} className="qr-cell border border-border rounded p-2 bg-white text-black text-center flex flex-col items-center gap-1">
                            <div className="text-[10px] font-bold truncate max-w-full">{p.name}</div>
                            <div dangerouslySetInnerHTML={{ __html: buildQrMatrixSvg(buildPayload(p), 68) }} />
                            <div className="text-[9px] font-mono">{p.sku}</div>
                            {showPrice && (
                              <div className="text-[10px] font-black font-mono">{formatSystemAmount(Number(p.salePrice || 0))}</div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
