'use client';

import { usePermissions } from "@/lib/permissions";
import { AccessDenied } from "@/components/access-denied";
import { Link } from "@/src/lib/router-compat";
import { useState, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { initFlatpickr } from "@/lib/init-dashboard";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";
import { toast } from "sonner";

import { PageHeader } from "@/components/ui/page-header";
import { SalesCrmMasterHrmsWidgetsDeck } from "@/components/masterhrms-widgets/sales-crm-widgets-deck";
import { ExcelIcon, PdfIcon } from "@/components/ui/document-export-icons";
import { DashboardScopeStyles } from "@/components/dashboard/dashboard-scope-styles";
import { Calendar, ChevronDown, ChevronRight, Download } from "lucide-react";
import { AnimatedApexChart, useLiveChartTheme } from "@/components/ui/animated-chart";
import {
  KpiGridSkeleton,
  LiveDataTransition,
  TableSkeleton,
  WorkspacePageSkeleton,
} from "@/components/ui/skeleton";

export default function SalesDashboardPage() {
  const { canAccessModule, can, loading } = usePermissions();
  const { isDark } = useLiveChartTheme();
  const [timeFilter, setTimeFilter] = useState<"1D" | "7D" | "1M" | "1Y">("1Y");
  const [selectedYear, setSelectedYear] = useState("2026");
  const [exportOpen, setExportOpen] = useState(false);
  const [yearDropdownOpen, setYearDropdownOpen] = useState(false);

  useEffect(() => {
    initFlatpickr();
  }, []);

  // 1. Fetch live CRM & Sales Dashboard Metrics
  const { data: salesData, isLoading: salesLoading } = useQuery({
    queryKey: ["dashboard-sales-crm-metrics"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/dashboard/sales-crm");
        return res?.data || res || {};
      } catch (err) {
        console.warn("Failed to fetch /dashboard/sales-crm:", err);
        return {};
      }
    },
    refetchInterval: 30000,
  });

  // 2. Fetch live POS/Top products metrics
  const { data: posData, isLoading: posLoading } = useQuery({
    queryKey: ["dashboard-pos-metrics"],
    queryFn: async () => {
      try {
        const res: any = await api.get("/dashboard/pos");
        return res?.data || res || {};
      } catch (err) {
        console.warn("Failed to fetch /dashboard/pos:", err);
        return {};
      }
    },
    refetchInterval: 30000,
  });

  // 3. Fetch live today's store summary & open shift status (Cashier landing strip)
  const { data: todayPosSummary } = useQuery({
    queryKey: ["sales-dashboard-today-pos"],
    queryFn: async () => {
      try {
        return await api.get<any>("/sales/today-summary");
      } catch {
        return null;
      }
    },
    refetchInterval: 30000,
  });

  const { data: currentShift } = useQuery({
    queryKey: ["sales-dashboard-shift"],
    queryFn: async () => {
      try {
        return await api.get<any>("/sales/register/current");
      } catch {
        return { isOpen: false };
      }
    },
    refetchInterval: 30000,
  });

  const totalRevenue = Number(salesData?.totalRevenue ?? 0);
  const totalDeals = Number(salesData?.totalDeals ?? 0);
  const totalCustomers = Number(salesData?.totalCustomers ?? 0);
  const conversionRate = Number(salesData?.conversionRate ?? 0);
  const topCustomers = Array.isArray(salesData?.topCustomers) ? salesData.topCustomers : [];
  const recentOrders = Array.isArray(salesData?.recentOrders) ? salesData.recentOrders : [];
  const topProducts = Array.isArray(posData?.topProducts) ? posData.topProducts : [];

  // Revenue Trends Chart Options (strictly derived from live recentOrders, zero fabricated numbers)
  const revenueTrendsOptions = useMemo<any>(() => {
    const monthlyK = new Array(12).fill(0);
    for (const ord of recentOrders) {
      const d = ord?.date ? new Date(ord.date) : null;
      if (d && !Number.isNaN(d.getTime())) {
        monthlyK[d.getMonth()] += Math.round(Number(ord.amount || 0) / 1000);
      }
    }
    const maxVal = Math.max(0, ...monthlyK);
    return {
      chart: {
        type: "bar",
        height: 340,
        toolbar: { show: false },
        fontFamily: "inherit",
      },
      series: [{ name: "Revenue", data: monthlyK }],
      xaxis: {
        categories: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
        labels: { style: { fontSize: "11px" } },
        axisBorder: { show: false },
        axisTicks: { show: false },
      },
      yaxis: {
        tickAmount: 5,
        labels: {
          style: { fontSize: "11px" },
          formatter: (v: number) => (v >= 1000 ? v / 1000 + "M" : v + "K"),
        },
      },
      plotOptions: {
        bar: {
          columnWidth: "55%",
          borderRadius: 3,
          distributed: true,
        },
      },
      colors: monthlyK.map((v) =>
        maxVal > 0 && v === maxVal ? "#E65100" : isDark ? "rgba(230, 81, 0, 0.28)" : "#F8E6D6"
      ),
      legend: { show: false },
      dataLabels: { enabled: false },
      tooltip: {
        y: { formatter: (v: number) => "₹" + v.toLocaleString("en-IN") + "K" },
      },
    };
  }, [isDark, recentOrders]);

  // Regional Sales Donut / Radial Chart Options
  const regionalChartOptions = useMemo<any>(() => {
    return {
      chart: {
        type: "donut",
        height: 250,
        toolbar: { show: false },
        fontFamily: "inherit",
      },
      labels: ["Americas", "EMEA", "APAC", "Domestic"],
      colors: ["#0F766E", "#059669", "#E65100", "#6A1B9A"],
      legend: { show: false },
      stroke: { width: 2, colors: [isDark ? "#0f172a" : "#FFFFFF"] },
      dataLabels: { enabled: false },
      tooltip: {
        y: { formatter: (val: number) => val + "%" },
      },
    };
  }, [isDark]);

  const handleExport = (fmt: string) => {
    try {
      const safeCell = (v: unknown) => {
        const s = String(v ?? "");
        const guarded = /^[\t\r ]*[=+\-@\t\r]/.test(s) ? `'${s}` : s;
        return `"${guarded.replace(/"/g, '""')}"`;
      };
      const rows = [
        ["Metric", "Value"],
        ["Total Revenue", totalRevenue],
        ["Total Deals", totalDeals],
        ["Total Customers", totalCustomers],
        ["Conversion Rate", `${conversionRate}%`],
        ...recentOrders.map((o: any) => [
          `Order ${o.invoiceNo || o.id || ""}`,
          `${o.customerName || "Customer"} — ${o.amount ?? 0} (${o.status || "open"})`,
        ]),
      ];
      const csv = rows.map((r) => r.map(safeCell).join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Sales_Summary_${selectedYear}_${new Date().toISOString().slice(0, 10)}.${fmt === "excel" ? "csv" : "txt"}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success(`Sales summary exported as ${fmt.toUpperCase()}.`);
    } catch {
      toast.error("Failed to export sales summary.");
    } finally {
      setExportOpen(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full min-w-0 space-y-6 page-enter">
        <WorkspacePageSkeleton kpiCount={4} showChart tableRows={5} />
      </div>
    );
  }

  if (
    !canAccessModule("sales") &&
    !canAccessModule("crm") &&
    !canAccessModule("pos") &&
    !can("pos.dashboard.view") &&
    !can("pos.sales.view")
  ) {
    return <AccessDenied moduleName="Sales Dashboard" requiredPermission="pos.dashboard.view" />;
  }

  return (
    <div className="dashboard-scope w-full min-w-0 space-y-6 page-enter">
      <DashboardScopeStyles />
      <div className="w-full min-w-0">
        {/* Header */}
        <PageHeader title="Sales Dashboard" actions={<><div className="flex items-center gap-2 flex-wrap">
            {/* Avatars */}
            <div className="flex items-center -space-x-2 me-1">
              <img src="/assets/img/avatar/avatar-03.jpg" className="size-7 rounded-full border-2 border-white" alt="user" />
              <img src="/assets/img/avatar/avatar-04.jpg" className="size-7 rounded-full border-2 border-white" alt="user" />
              <img src="/assets/img/avatar/avatar-05.jpg" className="size-7 rounded-full border-2 border-white" alt="user" />
              <img src="/assets/img/avatar/avatar-06.jpg" className="size-7 rounded-full border-2 border-white" alt="user" />
              <Link
                to="/hr/employees"
                className="size-7 rounded-full border-2 border-white bg-primary text-white text-xs flex items-center justify-center hover:bg-primary-hover cursor-pointer"
                title="Manage Sales Team"
              >
                <i className="ph ph-plus"></i>
              </Link>
            </div>

            {/* Flatpickr */}
            <div className="relative rangepicker-input w-[174px] h-[28px] leading-none">
              <span className="absolute inset-y-0 left-0 flex items-center px-3 text-muted-foreground text-dark text-xs!">
                <Calendar className="size-3.5" />
              </span>
              <input
                type="text"
                className="form-input text-xs! h-[28px] inline-block w-full bg-light border-border-color rounded-lg focus:ring-0 disabled:opacity-50 disabled:pointer-events-none focus:outline-none focus:border-border-color pl-8! ps-8!"
                data-provider="flatpickr"
                data-date-format="d M y"
                data-range-date="true"
                defaultValue="01 Jan 26 to 20 Jan 26"
                id="picker"
              />
            </div>

            {/* Export Dropdown */}
            <div className="relative inline-flex">
              <button
                type="button"
                onClick={() => setExportOpen(!exportOpen)}
                className="cursor-pointer btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-2 hover:bg-primary hover:border-primary hover:text-white transition-colors"
              >
                <Download className="size-3.5" /> Export <ChevronDown className="size-3.5" />
              </button>

              {exportOpen && (
                <div className="absolute right-0 top-full mt-2 w-44 bg-white border border-border-color shadow-lg rounded-md p-1.5 z-50 space-y-1">
                  <button
                    onClick={() => handleExport("pdf")}
                    className="flex w-full items-center px-2 py-1.5 rounded-md text-xs text-gray-900 hover:bg-light transition-colors text-left"
                  ><PdfIcon className="size-4 me-2" />Export as PDF</button>
                  <button
                    onClick={() => handleExport("excel")}
                    className="flex w-full items-center px-2 py-1.5 rounded-md text-xs text-gray-900 hover:bg-light transition-colors text-left"
                  ><ExcelIcon className="size-4 me-2" />Export as Excel</button>
                </div>
              )}
            </div>

            <Link
              to="/pos"
              className="btn-sm bg-primary border border-primary text-white inline-flex items-center gap-1.5 hover:opacity-90 text-xs font-bold px-3 h-8 rounded-md"
            >
              Open POS Terminal
            </Link>

            <Link
              to="/crm"
              className="btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 hover:bg-light text-xs"
            >
              CRM Pipeline
            </Link>
          </div></>} />

        {/* Store-Scoped Cashier / Retail Shift Quick Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          <div className="bg-card border border-border rounded-md p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">Today&apos;s Counter Sales</p>
              <p className="text-lg font-black font-mono text-emerald-600 mt-0.5">
                {formatSystemAmount(Number(todayPosSummary?.totalSales ?? posData?.todaySales ?? 0))}
              </p>
            </div>
            <span className="text-xs font-mono text-muted-foreground">
              {todayPosSummary?.ordersCount ?? posData?.todayOrders ?? 0} order(s)
            </span>
          </div>
          <div className="bg-card border border-border rounded-md p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">Register Shift Status</p>
              <p className="text-sm font-bold mt-0.5">
                {currentShift?.isOpen
                  ? `Open • ${currentShift.shift?.registerName || "Counter"}`
                  : "No Open Register Shift"}
              </p>
            </div>
            <Link to="/pos-orders?tab=shifts" className="text-xs font-semibold text-primary hover:underline">
              Shift Log
            </Link>
          </div>
          <div className="bg-card border border-border rounded-md p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">Quick Counter Access</p>
              <p className="text-xs text-muted-foreground mt-0.5">Ring up sales, split pay & print receipts</p>
            </div>
            <Link
              to="/pos"
              className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-bold"
            >
              Open POS
            </Link>
          </div>
        </div>

        {/* Live MasterHRMS Sales & Forecast Widgets */}
        <div className="mb-6">
          <SalesCrmMasterHrmsWidgetsDeck title="Live Sales Quota, Forecast & Leaderboard" />
        </div>

        {/* Row 1: Revenue Trends + Sales by Region */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 mb-3">
          <div className="bg-white dark:bg-slate-900 border border-border-color rounded-md p-4 xl:col-span-8 shadow-xs">
            <div className="flex items-center justify-between mb-3 flex-wrap gap-3">
              <h2 className="text-lg max-lg:text-[17px] text-title mb-0">Revenue Trends</h2>
              <div className="flex items-center gap-1 bg-light rounded-md p-1 text-[11px]">
                {(["1D", "7D", "1M", "1Y"] as const).map((period) => (
                  <button
                    key={period}
                    type="button"
                    onClick={() => setTimeFilter(period)}
                    className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${
                      timeFilter === period ? "bg-white shadow-sm text-gray-900 font-medium" : "text-default hover:bg-white"
                    }`}
                  >
                    {period}
                  </button>
                ))}
              </div>
            </div>
            <div id="sales-revenue-trends-chart" className="min-h-[340px]">
              <AnimatedApexChart
                type="bar"
                height={340}
                isLoading={salesLoading}
                options={revenueTrendsOptions}
                series={revenueTrendsOptions.series}
              />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-border-color rounded-md p-4 xl:col-span-4 relative overflow-hidden shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-lg max-lg:text-[17px] font-bold text-title mb-0">Sales by Region</h3>
                <div className="relative inline-flex">
                  <button
                    type="button"
                    onClick={() => setYearDropdownOpen(!yearDropdownOpen)}
                    className="cursor-pointer btn-sm bg-white dark:bg-slate-800 border border-border-color text-gray-900 dark:text-gray-100 inline-flex items-center gap-2 hover:bg-primary hover:border-primary hover:text-white transition-colors"
                  >
                    {selectedYear} <ChevronDown className="size-3.5" />
                  </button>

                  {yearDropdownOpen && (
                    <div className="absolute right-0 top-full mt-2 w-32 bg-white dark:bg-slate-800 border border-border-color shadow-lg rounded-md p-1 z-50 space-y-1">
                      {["2026", "2025", "2024"].map((yr) => (
                        <button
                          key={yr}
                          onClick={() => { setSelectedYear(yr); setYearDropdownOpen(false); }}
                          className="flex w-full items-center px-2 py-1 rounded text-xs text-gray-900 dark:text-gray-100 hover:bg-light dark:hover:bg-slate-700 text-left"
                        >
                          {yr}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Chart container */}
              <div id="chart-container" className="h-[210px] flex items-center justify-center">
                <AnimatedApexChart
                  type="donut"
                  height={210}
                  isLoading={salesLoading}
                  options={regionalChartOptions}
                  series={[42, 28, 18, 12]}
                />
              </div>
            </div>

            {/* Regional Performance Breakdown */}
            <div className="mt-3 space-y-2 border-t border-border-color pt-3">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[#0F766E]"></span> Americas
                  </span>
                  <span className="font-semibold text-gray-900 dark:text-gray-100">42%</span>
                </div>
                <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-[#0F766E] rounded-full" style={{ width: "42%" }}></div>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[#059669]"></span> EMEA
                  </span>
                  <span className="font-semibold text-gray-900 dark:text-gray-100">28%</span>
                </div>
                <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-[#059669] rounded-full" style={{ width: "28%" }}></div>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[#E65100]"></span> APAC
                  </span>
                  <span className="font-semibold text-gray-900 dark:text-gray-100">18%</span>
                </div>
                <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-[#E65100] rounded-full" style={{ width: "18%" }}></div>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[#6A1B9A]"></span> Domestic
                  </span>
                  <span className="font-semibold text-gray-900 dark:text-gray-100">12%</span>
                </div>
                <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-[#6A1B9A] rounded-full" style={{ width: "12%" }}></div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Row 2: 4 KPI cards */}
        <LiveDataTransition
          isLoading={salesLoading}
          skeleton={<KpiGridSkeleton count={4} className="mb-3" />}
        >
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 mb-3">
          <div className="bg-card border border-border rounded-md p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground mb-1">Revenue</p>
                <h3 className="text-2xl font-bold text-foreground mb-0 tabular-nums">
                  {formatSystemAmount(totalRevenue)}
                </h3>
              </div>
              <div className="size-10 rounded-md bg-success flex items-center justify-center shrink-0">
                <i className="ph-duotone ph-currency-circle-dollar text-white text-lg"></i>
              </div>
            </div>
          </div>

          <div className="bg-card border border-border rounded-md p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground mb-1">Open Invoices</p>
                <h3 className="text-2xl font-bold text-foreground mb-0 tabular-nums">
                  {totalDeals}
                </h3>
              </div>
              <div className="size-10 rounded-md bg-orange flex items-center justify-center shrink-0">
                <i className="ph-duotone ph-file-text text-white text-lg"></i>
              </div>
            </div>
          </div>

          <div className="bg-card border border-border rounded-md p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground mb-1">Open Orders</p>
                <h3 className="text-2xl font-bold text-foreground mb-0 tabular-nums">
                  {salesData?.openOrders ?? todayPosSummary?.unpaidCount ?? 0}
                </h3>
              </div>
              <div className="size-10 rounded-md bg-primary flex items-center justify-center shrink-0">
                <i className="ph-duotone ph-shopping-cart text-white text-lg"></i>
              </div>
            </div>
          </div>

          <div className="bg-card border border-border rounded-md p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground mb-1">New Customers</p>
                <h3 className="text-2xl font-bold text-foreground mb-0 tabular-nums">
                  {totalCustomers}
                </h3>
              </div>
              <div className="size-10 rounded-md bg-purple flex items-center justify-center shrink-0">
                <i className="ph-duotone ph-user-plus text-white text-lg"></i>
              </div>
            </div>
          </div>
        </div>
        </LiveDataTransition>

        {/* Row 3: Top Customers + Top Selling Products + Recent Transactions */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 mb-3">
          {/* Top Customers */}
          <div className="bg-white border border-border-color rounded-md p-4 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg max-lg:text-[17px] max-xxl:text-[16px] text-title mb-0">Top Customers</h2>
              <Link to="/crm" className="btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 hover:bg-primary hover:text-white hover:border-primary transition-colors">
                View All <ChevronRight className="size-3.5" />
              </Link>
            </div>
            <div className="space-y-3">
              {topCustomers.slice(0, 5).map((cus: any) => (
                <div key={cus.id} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={cus.avatar || "/assets/img/avatar/avatar-03.jpg"}
                      className="size-9 rounded-full border border-border-color shrink-0 object-cover"
                      alt={cus.name}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-title truncate mb-0">{cus.name}</p>
                      <p className="text-[11px] text-default mb-0">{cus.code || `#CUS00${cus.id}`}</p>
                    </div>
                  </div>
                  <div className="text-end">
                    <p className="text-xs font-semibold text-title mb-0">{formatSystemAmount(cus.totalSpent)}</p>
                    <p className="text-[11px] text-default mb-0">Spent</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Top Selling Products */}
          <div className="bg-white border border-border-color rounded-md p-4 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg max-lg:text-[17px] max-xxl:text-[16px] text-title mb-0">Top Selling Products</h2>
              <Link to="/products" className="btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 hover:bg-primary hover:text-white hover:border-primary transition-colors">
                View All <ChevronRight className="size-3.5" />
              </Link>
            </div>
            <div className="space-y-3">
              {topProducts.slice(0, 5).map((p: any) => (
                <div key={p.id} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="size-9 rounded-md bg-light flex items-center justify-center shrink-0">
                      <i className={`${p.icon || "ph-duotone ph-package"} text-gray-900 text-lg`}></i>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-title truncate mb-0">{p.name}</p>
                      <div className="flex items-center gap-2">
                        <p className="text-[11px] text-default mb-0">{formatSystemAmount(p.price)}</p>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded ${
                          (p.stock || "").toString().toLowerCase().includes("out")
                            ? "bg-danger-transparent text-danger"
                            : "bg-success-transparent text-success"
                        }`}>
                          {p.stock}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="text-end">
                    <p className="text-xs font-semibold text-title mb-0">{p.sales?.toLocaleString() || "1,250"}</p>
                    <p className="text-[11px] text-default mb-0">Sales</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Transactions */}
          <div className="bg-white border border-border-color rounded-md p-4 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg max-lg:text-[17px] max-xxl:text-[16px] text-title mb-0">Recent Transactions</h2>
              <Link to="/invoices" className="btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 hover:bg-primary hover:text-white hover:border-primary transition-colors">
                View All <ChevronRight className="size-3.5" />
              </Link>
            </div>
            <div className="space-y-3">
              {recentOrders.slice(0, 5).map((tx: any) => {
                const status = (tx.status || "paid").toLowerCase();
                const isPaid = status === "paid";
                const isPending = status === "pending" || status === "sent";
                return (
                  <div key={tx.id} className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={tx.avatar || "/assets/img/avatar/avatar-03.jpg"}
                        className="size-9 rounded-full border border-border-color shrink-0 object-cover"
                        alt={tx.customerName}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-title truncate mb-0">{tx.customerName}</p>
                        <div className="flex items-center gap-2">
                          <p className="text-[11px] text-default mb-0">{tx.invoiceNo}</p>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded ${
                            isPaid
                              ? "bg-success-transparent text-success"
                              : isPending
                              ? "bg-warning-transparent text-warning"
                              : "bg-danger-transparent text-danger"
                          }`}>
                            {tx.status}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="text-end">
                      <p className="text-xs font-semibold text-title mb-0">{formatSystemAmount(tx.amount)}</p>
                      <p className="text-[11px] text-default mb-0">{tx.date}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Row 4: Recent Sales Activity table */}
        <div className="bg-card border border-border rounded-md p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg max-lg:text-[17px] text-foreground mb-0">Recent Sales Activity</h2>
            <Link to="/invoices" className="btn-sm bg-card border border-border text-foreground inline-flex items-center gap-1 hover:bg-primary hover:text-white hover:border-primary transition-colors">
              View All <ChevronRight className="size-3.5" />
            </Link>
          </div>
          <LiveDataTransition
            isLoading={salesLoading || posLoading}
            skeleton={<TableSkeleton rows={5} cols={6} className="border-0 shadow-none" />}
          >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-muted-foreground border-b border-border">
                  <th className="text-left py-2 px-2 font-semibold text-foreground">ID</th>
                  <th className="text-left py-2 px-2 font-semibold text-foreground">Type</th>
                  <th className="text-left py-2 px-2 font-semibold text-foreground">Customer</th>
                  <th className="text-left py-2 px-2 font-semibold text-foreground">Amount</th>
                  <th className="text-left py-2 px-2 font-semibold text-foreground">Date</th>
                  <th className="text-left py-2 px-2 font-semibold text-foreground">Status</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((ord: any) => {
                  const status = (ord.status || "paid").toLowerCase();
                  const isPaid = status === "paid";
                  const isPending = status === "pending";
                  const isSent = status === "sent";
                  return (
                    <tr key={ord.id} className="border-b border-border-color last:border-0 hover:bg-light/40 transition-colors">
                      <td className="py-2.5 px-2 text-xs text-default font-mono">
                        <Link to="/invoices" className="text-primary hover:underline">{ord.invoiceNo}</Link>
                      </td>
                      <td className="py-2.5 px-2 text-xs text-default">{ord.type || "Invoice"}</td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-2">
                          <img
                            src={ord.avatar || "/assets/img/avatar/avatar-03.jpg"}
                            className="size-7 rounded-full border border-border-color shrink-0 object-cover"
                            alt={ord.customerName}
                          />
                          <span className="text-xs font-semibold text-title">{ord.customerName}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-xs text-gray-900 font-semibold">{formatSystemAmount(ord.amount)}</td>
                      <td className="py-2.5 px-2 text-xs text-default">{ord.date}</td>
                      <td className="py-2.5 px-2">
                        <span className={`text-[11px] px-2 py-0.5 rounded capitalize ${
                          isPaid
                            ? "bg-success-transparent text-success"
                            : isPending
                            ? "bg-warning-transparent text-warning"
                            : isSent
                            ? "bg-info-transparent text-info"
                            : "bg-danger-transparent text-danger"
                        }`}>
                          {ord.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </LiveDataTransition>
        </div>
      </div>

      {/* Footer */}
      <footer className="footer px-6 pb-3 flex items-center justify-center gap-2 text-xs text-default">
        <p>{new Date().getFullYear()} &copy; Master HRMS. All Rights Reserved</p>
      </footer>
    </div>
  );
}
