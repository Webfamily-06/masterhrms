'use client';

import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { generateBarcodeSvg } from "@/lib/barcode";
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
import { Barcode, Printer, Search } from "lucide-react";

const PAPER_PRESETS: Record<string, { label: string; cols: number; widthMm: string; heightMm: string }> = {
  "a4-24": { label: "A4 Sheet — 24 / sheet (63.5×33.9mm)", cols: 3, widthMm: "63.5mm", heightMm: "33.9mm" },
  "a4-30": { label: "A4 Sheet — 30 / sheet (66×25.4mm)", cols: 3, widthMm: "66mm", heightMm: "25.4mm" },
  "roll-50x25": { label: "Thermal Roll — 50×25mm", cols: 1, widthMm: "50mm", heightMm: "25mm" },
  "roll-38x25": { label: "Thermal Roll — 38×25mm", cols: 1, widthMm: "38mm", heightMm: "25mm" },
};

export default function BarcodePrintPage() {
  const [search, setSearch] = useState("");
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [copies, setCopies] = useState(2);
  const [paperPreset, setPaperPreset] = useState("a4-24");
  const [startOffset, setStartOffset] = useState(0);
  const [storeTitle, setStoreTitle] = useState("");
  const [showStore, setShowStore] = useState(true);
  const [showName, setShowName] = useState(true);
  const [showSku, setShowSku] = useState(true);
  const [showPrice, setShowPrice] = useState(true);

  const { data: productsData, isLoading } = useQuery<any>({
    queryKey: ["barcode-products"],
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
    return products.filter(
      (p: any) =>
        p.name?.toLowerCase().includes(q) ||
        p.sku?.toLowerCase().includes(q) ||
        p.barcode?.toLowerCase().includes(q)
    );
  }, [products, search]);

  const toggleSelect = (id: string) => {
    setSelectedProductIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectedProducts = products.filter((p: any) => selectedProductIds.includes(p.id));
  const preset = PAPER_PRESETS[paperPreset] || PAPER_PRESETS["a4-24"];

  function printSheet() {
    const sheet = document.getElementById("barcode-studio-print-sheet")?.innerHTML;
    if (!sheet) return;
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`
      <html>
        <head>
          <title>Barcode Labels</title>
          <style>
            @page { margin: 8mm; }
            body { font-family: system-ui, sans-serif; margin: 0; }
            .label-grid { display: grid; grid-template-columns: repeat(${preset.cols}, 1fr); gap: 4mm; }
            .label-cell { border: 1px dashed #cbd5e1; padding: 3mm; text-align: center; page-break-inside: avoid; background: #fff; }
            .blank-cell { border: 1px dashed transparent; min-height: ${preset.heightMm}; }
          </style>
        </head>
        <body>
          ${sheet}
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
        title="Barcode Label Studio"
        description="WYSIWYG Code-128 shelf & thermal sticker generator with sheet start-offset and field toggles."
        actions={
          <Button onClick={printSheet} disabled={selectedProducts.length === 0} className="h-10 gap-1.5 bg-primary text-primary-foreground font-bold">
            <Printer className="size-4" /> Print Labels ({selectedProducts.length * copies})
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7">
          <Card className="border overflow-hidden">
            <div className="p-4 border-b flex items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="size-4 absolute left-3 top-3 text-muted-foreground" />
                <Input placeholder="Search product, SKU, barcode..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 h-10 text-xs" />
              </div>
              <div className="flex gap-1.5">
                <Button variant="outline" size="sm" onClick={() => setSelectedProductIds(filtered.map((p: any) => p.id))}>Select All</Button>
                {selectedProductIds.length > 0 && (
                  <Button variant="ghost" size="sm" onClick={() => setSelectedProductIds([])}>Clear</Button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto max-h-[520px]">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead className="w-10 text-center">Sel</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>SKU / Barcode</TableHead>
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
                          <TableCell className="font-mono text-xs text-primary">{p.barcode || p.sku}</TableCell>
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

        <div className="lg:col-span-5 space-y-4">
          <Card className="border">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Sheet & Label Layout</CardTitle>
              <CardDescription className="text-xs">Configure paper size, partial-sheet start position, and fields.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Paper / Roll Preset</Label>
                <Select value={paperPreset} onValueChange={setPaperPreset}>
                  <SelectTrigger className="h-10 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(PAPER_PRESETS).map(([k, v]) => (
                      <SelectItem key={k} value={k} className="text-xs">{v.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Copies / SKU</Label>
                  <Input type="number" min={1} max={48} value={copies} onChange={(e) => setCopies(Math.max(1, Number(e.target.value) || 1))} className="h-10 font-mono" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Start at Label #</Label>
                  <Input type="number" min={0} max={23} value={startOffset} onChange={(e) => setStartOffset(Math.max(0, Math.min(23, Number(e.target.value) || 0)))} className="h-10 font-mono" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Store Header</Label>
                  <Input value={storeTitle} onChange={(e) => setStoreTitle(e.target.value)} placeholder="Store Name" className="h-10 text-xs" />
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                {[
                  { label: "Store", checked: showStore, set: setShowStore },
                  { label: "Name", checked: showName, set: setShowName },
                  { label: "SKU Text", checked: showSku, set: setShowSku },
                  { label: "Price", checked: showPrice, set: setShowPrice },
                ].map((opt) => (
                  <label key={opt.label} className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={opt.checked} onChange={(e) => opt.set(e.target.checked)} />
                    <span className="font-semibold">{opt.label}</span>
                  </label>
                ))}
              </div>

              <div className="border border-dashed rounded-xl p-3 bg-muted/20 max-h-[360px] overflow-y-auto">
                {selectedProducts.length === 0 ? (
                  <div className="h-40 flex flex-col items-center justify-center text-muted-foreground text-center">
                    <Barcode className="size-8 mb-2 opacity-40" />
                    <p>Select products on the left to preview scannable Code-128 stickers.</p>
                  </div>
                ) : (
                  <div id="barcode-studio-print-sheet">
                    <div className="label-grid grid gap-2" style={{ gridTemplateColumns: `repeat(${preset.cols}, minmax(0, 1fr))` }}>
                      {Array.from({ length: startOffset }).map((_, idx) => (
                        <div key={`skip-${idx}`} className="blank-cell border border-dashed border-muted-foreground/20 rounded p-2 text-center text-[10px] text-muted-foreground flex items-center justify-center">
                          Skip #{idx + 1}
                        </div>
                      ))}
                      {selectedProducts.flatMap((p: any) =>
                        Array.from({ length: copies }).map((_, i) => (
                          <div key={`${p.id}-${i}`} className="label-cell border border-border rounded p-2 bg-white text-black text-center space-y-0.5">
                            {showStore && storeTitle && <div className="text-[9px] font-bold uppercase tracking-wide">{storeTitle}</div>}
                            {showName && <div className="text-[10px] font-bold truncate">{p.name}</div>}
                            <div
                              className="flex justify-center py-0.5"
                              dangerouslySetInnerHTML={{
                                __html: generateBarcodeSvg(String(p.barcode || p.sku || p.id), { width: 120, height: 34, showText: showSku }),
                              }}
                            />
                            {showPrice && (
                              <div className="text-[11px] font-black font-mono">
                                {formatSystemAmount(Number(p.salePrice || 0))}
                              </div>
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
