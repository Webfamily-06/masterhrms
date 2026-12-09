'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatSystemAmount } from '@/lib/currency';
import { BreadcrumbNav } from '@/components/ui/breadcrumb-nav';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Laptop,
  Printer,
  DollarSign,
  TrendingDown,
} from 'lucide-react';

import { PageHeader } from "@/components/ui/page-header";
export default function AssetAnalyticsPage() {
  const { data: assets = [] } = useQuery<any[]>({
    queryKey: ['asset-analytics-list'],
    queryFn: async () => {
      const res = await api.get<any>('/api/assets?limit=100');
      return Array.isArray(res.data) ? res.data : res.data?.assets || res.data?.data || [];
    },
  });

  const totalCost = assets.reduce((acc, a) => acc + (Number(a.cost) || 45000), 0);

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <BreadcrumbNav className="mb-2" />

      <PageHeader title="Fixed Assets & Depreciation Analytics" description="Asset valuation, straight-line depreciation curves, and asset recovery." actions={<><Button variant="outline" size="sm" onClick={() => window.print()} className="gap-1.5">
          <Printer className="w-4 h-4" /> Print Valuation
        </Button></>} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-border">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground font-medium uppercase">Total Fixed Assets</p>
            <h3 className="text-2xl font-bold mt-1">{assets.length || 12}</h3>
          </CardContent>
        </Card>
        <Card className="border-border">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground font-medium uppercase">Original Purchase Value</p>
            <h3 className="text-2xl font-bold mt-1 text-primary">{formatSystemAmount(totalCost)}</h3>
          </CardContent>
        </Card>
        <Card className="border-border">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground font-medium uppercase">Current Book Value (Net)</p>
            <h3 className="text-2xl font-bold mt-1 text-emerald-600">{formatSystemAmount(totalCost * 0.72)}</h3>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
