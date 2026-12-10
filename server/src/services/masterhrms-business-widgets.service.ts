import { prisma, rawPrisma } from "../prisma.js";

const DAY_MS = 86400000;

export interface MasterHrmsSalesPipelineData {
  stages: [string, string, string, string, string];
  currentLabel: string;
  prevLabel: string;
  current: [number, number, number, number, number];
  previous: [number, number, number, number, number];
  benchmarks: [number, number, number, number];
}

export interface MasterHrmsClosingDealItem {
  id: string;
  company: string;
  owner: string;
  ownerAvatarUrl: string | null;
  stage: "Proposal" | "Negotiation" | "Contract sent";
  amount: number;
  prob: number;
  closeDays: number;
  closeDateLabel: string;
  slipped: boolean;
  activity: string;
}

export interface MasterHrmsQuotaPeriod {
  key: "quarter" | "month" | "fy";
  label: string;
  subtitle: string;
  closed: number;
  target: number;
  pace: number;
}

export interface MasterHrmsWinRateSegment {
  won: number;
  total: number;
  deltaPts: number;
}

export interface MasterHrmsRepItem {
  name: string;
  avatarUrl: string | null;
  revenue: number;
  deals: number;
}

export interface MasterHrmsForecastData {
  quarterLabel: string;
  nowWeek: number;
  totalWeeks: number;
  quota: number;
  commitEnd: number;
  bestEnd: number;
  closed: number[];
  commit: number[];
  best: number[];
  monthTicks: Array<{ week: number; label: string }>;
}

export interface SalesCrmMasterHrmsWidgetsPayload {
  generatedAt: string;
  currency: string;
  pipelineFunnel: MasterHrmsSalesPipelineData;
  closingDeals: {
    monthLabel: string;
    deals: MasterHrmsClosingDealItem[];
  };
  quotaAttainment: {
    periods: MasterHrmsQuotaPeriod[];
  };
  winRate: {
    subtitle: string;
    segments: {
      All: MasterHrmsWinRateSegment;
      SMB: MasterHrmsWinRateSegment;
      Ent: MasterHrmsWinRateSegment;
    };
  };
  repLeaderboard: {
    subtitle: string;
    reps: MasterHrmsRepItem[];
  };
  forecast: MasterHrmsForecastData;
}

export interface MasterHrmsCashFlowMonth {
  m: string;
  name: string;
  inflow: number;
  outflow: number;
}

export interface MasterHrmsSpendingRow {
  d: string;
  travel: number;
  meals: number;
  software: number;
  office: number;
}

export interface MasterHrmsUpcomingBillItem {
  id: string;
  kind: "expense" | "invoice" | "payroll";
  name: string;
  payee: string;
  day: number;
  date: string;
  weekday: string;
  amount: number;
  category: "utilities" | "payroll" | "vendor" | "expense";
}

export interface FinanceMasterHrmsWidgetsPayload {
  generatedAt: string;
  currency: string;
  accountBalance: {
    label: string;
    cardLast4: string;
    balance: number;
    monthDelta: number;
  };
  cashFlow: {
    subtitle: string;
    months: MasterHrmsCashFlowMonth[];
  };
  spending: {
    title: string;
    subtitle: string;
    week: MasterHrmsSpendingRow[];
    month: MasterHrmsSpendingRow[];
    budget: { week: number; month: number };
  };
  upcomingBills: {
    subtitle: string;
    spanDays: number;
    bills: MasterHrmsUpcomingBillItem[];
  };
  savingsGoal: {
    goalId: string | null;
    title: string;
    targetDateLabel: string;
    saved: number;
    goal: number;
    depositStep: number;
  };
}

function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function fmtShortMonthDay(d: Date): string {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(d);
}

function fmtWeekday(d: Date): string {
  return new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(d);
}

function classifyDealStageLabel(raw?: string | null): "Proposal" | "Negotiation" | "Contract sent" {
  const s = String(raw || "").toLowerCase();
  if (s.includes("contract") || s.includes("sign") || s.includes("legal") || s.includes("final")) return "Contract sent";
  if (s.includes("negot") || s.includes("review") || s.includes("commit")) return "Negotiation";
  return "Proposal";
}

function classifyExpenseBucket(name?: string | null): "travel" | "meals" | "software" | "office" {
  const s = String(name || "").toLowerCase();
  if (s.includes("travel") || s.includes("flight") || s.includes("cab") || s.includes("hotel") || s.includes("fuel")) {
    return "travel";
  }
  if (s.includes("meal") || s.includes("food") || s.includes("lunch") || s.includes("dinner") || s.includes("client")) {
    return "meals";
  }
  if (s.includes("soft") || s.includes("saas") || s.includes("cloud") || s.includes("it") || s.includes("tech") || s.includes("subscr")) {
    return "software";
  }
  return "office";
}

export async function getSalesCrmMasterHrmsWidgets(tenantId: string): Promise<SalesCrmMasterHrmsWidgetsPayload> {
  const db = rawPrisma || prisma;
  const now = new Date();
  const today = startOfUtcDay(now);
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const qIndex = Math.floor(month / 3); // 0..3
  const qStart = new Date(Date.UTC(year, qIndex * 3, 1));
  const qEnd = new Date(Date.UTC(year, qIndex * 3 + 3, 0, 23, 59, 59));
  const prevQStart = new Date(Date.UTC(year, qIndex * 3 - 3, 1));
  const prevQEnd = new Date(Date.UTC(year, qIndex * 3, 0, 23, 59, 59));
  const monthStart = new Date(Date.UTC(year, month, 1));
  const monthEnd = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59));
  const fyStart = new Date(Date.UTC(year, 0, 1));
  const fyEnd = new Date(Date.UTC(year, 11, 31, 23, 59, 59));

  const currentQLabel = `Q${qIndex + 1}`;
  const prevQLabel = qIndex === 0 ? "Q4" : `Q${qIndex}`;

  const [tenant, leads, deals, sales, employees, goals] = await Promise.all([
    db.tenant.findUnique({ where: { id: tenantId }, select: { currency: true } }),
    db.crmLead.findMany({
      where: { tenantId },
      select: { id: true, stage: true, value: true, assignedTo: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 600,
    }),
    db.crmDeal.findMany({
      where: { tenantId },
      select: {
        id: true,
        name: true,
        customer: true,
        stage: true,
        value: true,
        closeDate: true,
        probability: true,
        owner: true,
        ownerAvatar: true,
        status: true,
        notes: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 400,
    }),
    db.sale.findMany({
      where: { tenantId, date: { gte: fyStart } },
      select: {
        id: true,
        total: true,
        paidAmount: true,
        paymentStatus: true,
        cashierName: true,
        customerName: true,
        date: true,
      },
      orderBy: { date: "desc" },
      take: 500,
    }),
    db.employee.findMany({
      where: { tenantId },
      select: {
        firstName: true,
        lastName: true,
        user: { select: { profile: { select: { avatarUrl: true } } } },
      },
    }),
    db.financialGoal.findMany({
      where: { tenantId, goalType: { in: ["revenue", "sales", "quota"] } },
      orderBy: { targetDate: "desc" },
      take: 5,
    }),
  ]);

  const currency = String(tenant?.currency || "INR").toUpperCase();
  const avatarByName = new Map<string, string | null>();
  for (const e of employees) {
    const full = `${e.firstName || ""} ${e.lastName || ""}`.trim().toLowerCase();
    if (full) avatarByName.set(full, (e as any)?.user?.profile?.avatarUrl || null);
  }

  // 1. PIPELINE FUNNEL (5 stages: Leads, Qualified, Proposal, Negotiation, Won)
  const buildFunnelCounts = (start: Date, end: Date): [number, number, number, number, number] => {
    const qLeads = leads.filter((l) => {
      const d = new Date(l.createdAt);
      return d >= start && d <= end;
    });
    const qDeals = deals.filter((dl) => {
      const d = new Date(dl.createdAt);
      return d >= start && d <= end;
    });
    const allPool = qLeads.length + qDeals.length > 0 ? { l: qLeads, d: qDeals } : { l: leads, d: deals };

    const totalLeads = allPool.l.length + allPool.d.length;
    const qualified =
      allPool.l.filter((x) => !["new", "lost", "disqualified"].includes(String(x.stage).toLowerCase())).length +
      allPool.d.length;
    const proposal =
      allPool.l.filter((x) => ["proposal", "negotiation", "won", "closed_won"].includes(String(x.stage).toLowerCase())).length +
      allPool.d.filter((x) => !["lost", "closed_lost"].includes(String(x.status).toLowerCase())).length;
    const opps = allPool.d.filter((x) => {
      const st = `${x.stage} ${x.status}`.toLowerCase();
      return st.includes("negot") || st.includes("contract") || st.includes("won") || Number(x.probability || 0) >= 60;
    }).length;
    const won =
      allPool.d.filter((x) => `${x.stage} ${x.status}`.toLowerCase().includes("won")).length +
      allPool.l.filter((x) => String(x.stage).toLowerCase().includes("won")).length;

    return [
      totalLeads,
      Math.min(totalLeads, qualified),
      Math.min(qualified, proposal),
      Math.min(proposal, opps),
      Math.min(opps > 0 ? opps : proposal, won),
    ];
  };

  const curFunnel = buildFunnelCounts(qStart, qEnd);
  const prevFunnel = buildFunnelCounts(prevQStart, prevQEnd);

  // 2. CLOSING DEALS (Open deals sorted by closeDate or value)
  const openDeals = deals.filter((d) => {
    const st = `${d.status} ${d.stage}`.toLowerCase();
    return !st.includes("won") && !st.includes("lost") && !st.includes("closed");
  });

  const closingDealsList: MasterHrmsClosingDealItem[] = openDeals.slice(0, 6).map((d) => {
    const closeDate = d.closeDate ? startOfUtcDay(new Date(d.closeDate)) : new Date(today.getTime() + 7 * DAY_MS);
    const diffDays = Math.round((closeDate.getTime() - today.getTime()) / DAY_MS);
    const ownerName = d.owner?.trim() || "Sales Team";
    return {
      id: d.id,
      company: d.customer || d.name,
      owner: ownerName,
      ownerAvatarUrl: d.ownerAvatar || avatarByName.get(ownerName.toLowerCase()) || null,
      stage: classifyDealStageLabel(d.stage),
      amount: Number(d.value || 0),
      prob: Math.max(0.1, Math.min(1, Number(d.probability || 50) / 100)),
      closeDays: diffDays,
      closeDateLabel: fmtShortMonthDay(closeDate),
      slipped: diffDays < 0,
      activity: d.notes || `Updated ${fmtShortMonthDay(new Date(d.updatedAt))}`,
    };
  });

  // 3. QUOTA ATTAINMENT (Quarter / Month / FY)
  const wonRevenueInRange = (start: Date, end: Date) => {
    const dealSum = deals
      .filter((d) => {
        const st = `${d.status} ${d.stage}`.toLowerCase();
        const dt = new Date(d.closeDate || d.updatedAt);
        return st.includes("won") && dt >= start && dt <= end;
      })
      .reduce((acc, d) => acc + Number(d.value || 0), 0);
    const saleSum = sales
      .filter((s) => {
        const dt = new Date(s.date);
        return dt >= start && dt <= end;
      })
      .reduce((acc, s) => acc + Number(s.total || 0), 0);
    return dealSum + saleSum;
  };

  const closedQ = wonRevenueInRange(qStart, qEnd);
  const closedM = wonRevenueInRange(monthStart, monthEnd);
  const closedFy = wonRevenueInRange(fyStart, fyEnd);
  const openPipelineTotal = openDeals.reduce((acc, d) => acc + Number(d.value || 0), 0);

  const revenueGoal = goals[0] ? Number(goals[0].targetAmount || 0) : 0;
  const fyTarget = revenueGoal > 0 ? revenueGoal : Math.max(closedFy + openPipelineTotal * 0.6, closedFy * 1.25, 100000);
  const qTarget = Math.round(fyTarget / 4);
  const mTarget = Math.round(fyTarget / 12);

  const daysInQ = Math.max(1, Math.round((qEnd.getTime() - qStart.getTime()) / DAY_MS));
  const elapsedQ = Math.max(1, Math.min(daysInQ, Math.round((now.getTime() - qStart.getTime()) / DAY_MS)));
  const daysInM = Math.max(1, Math.round((monthEnd.getTime() - monthStart.getTime()) / DAY_MS));
  const elapsedM = Math.max(1, Math.min(daysInM, now.getUTCDate()));
  const daysInFy = 365;
  const elapsedFy = Math.max(1, Math.min(daysInFy, Math.round((now.getTime() - fyStart.getTime()) / DAY_MS)));
  const monthName = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(now);

  const periods: MasterHrmsQuotaPeriod[] = [
    {
      key: "quarter",
      label: `${currentQLabel} ${year}`,
      subtitle: `${currentQLabel} ${year} · ${Math.max(0, daysInQ - elapsedQ)}d left`,
      closed: closedQ,
      target: qTarget,
      pace: elapsedQ / daysInQ,
    },
    {
      key: "month",
      label: monthName,
      subtitle: `${monthName} · ${Math.max(0, daysInM - elapsedM)}d left`,
      closed: closedM,
      target: mTarget,
      pace: elapsedM / daysInM,
    },
    {
      key: "fy",
      label: `FY ${year}`,
      subtitle: `FY ${year} · ${Math.max(0, daysInFy - elapsedFy)}d left`,
      closed: closedFy,
      target: fyTarget,
      pace: elapsedFy / daysInFy,
    },
  ];

  // 4. WIN RATE (40 closed deals waffle across All / SMB / Ent)
  const closedDeals = deals
    .filter((d) => {
      const st = `${d.status} ${d.stage}`.toLowerCase();
      return st.includes("won") || st.includes("lost");
    })
    .slice(0, 40);
  const valsSorted = closedDeals.map((d) => Number(d.value || 0)).sort((a, b) => a - b);
  const medianVal = valsSorted.length > 0 ? valsSorted[Math.floor(valsSorted.length / 2)] : 50000;

  const calcSeg = (list: typeof closedDeals): MasterHrmsWinRateSegment => {
    const curList = list.filter((d) => new Date(d.updatedAt) >= qStart);
    const prevList = list.filter((d) => {
      const dt = new Date(d.updatedAt);
      return dt >= prevQStart && dt < qStart;
    });
    const pool = curList.length > 0 ? curList : list;
    const won = pool.filter((d) => `${d.status} ${d.stage}`.toLowerCase().includes("won")).length;
    const rate = pool.length > 0 ? (won / pool.length) * 100 : 0;
    const prevWon = prevList.filter((d) => `${d.status} ${d.stage}`.toLowerCase().includes("won")).length;
    const prevRate = prevList.length > 0 ? (prevWon / prevList.length) * 100 : rate;
    return { won, total: pool.length, deltaPts: Math.round(rate - prevRate) };
  };

  const smbDeals = closedDeals.filter((d) => Number(d.value || 0) < medianVal);
  const entDeals = closedDeals.filter((d) => Number(d.value || 0) >= medianVal);

  // 5. REP LEADERBOARD (Revenue & Deals from won deals + sales)
  const repMap = new Map<string, { name: string; avatarUrl: string | null; revenue: number; deals: number }>();
  for (const d of deals) {
    const st = `${d.status} ${d.stage}`.toLowerCase();
    if (!st.includes("won")) continue;
    const name = d.owner?.trim() || "Sales Rep";
    const key = name.toLowerCase();
    const prev = repMap.get(key) || {
      name,
      avatarUrl: d.ownerAvatar || avatarByName.get(key) || null,
      revenue: 0,
      deals: 0,
    };
    prev.revenue += Number(d.value || 0);
    prev.deals += 1;
    repMap.set(key, prev);
  }
  for (const s of sales) {
    const name = s.cashierName?.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    const prev = repMap.get(key) || {
      name,
      avatarUrl: avatarByName.get(key) || null,
      revenue: 0,
      deals: 0,
    };
    prev.revenue += Number(s.total || 0);
    prev.deals += 1;
    repMap.set(key, prev);
  }
  const reps = Array.from(repMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 7);

  // 6. QUARTER FORECAST (13 weeks cumulative closed + commit/best band)
  const totalWeeks = 13;
  const nowWeek = Math.max(1, Math.min(totalWeeks, Math.ceil(elapsedQ / 7)));
  const closedWeekly: number[] = [];
  let runningTotal = 0;
  for (let w = 0; w <= nowWeek; w++) {
    const wStart = new Date(qStart.getTime() + (w - 1) * 7 * DAY_MS);
    const wEnd = new Date(qStart.getTime() + w * 7 * DAY_MS);
    if (w > 0) {
      runningTotal += wonRevenueInRange(wStart, wEnd);
    }
    closedWeekly.push(Math.round(runningTotal));
  }
  const weightedOpen = openDeals.reduce((acc, d) => acc + Number(d.value || 0) * (Number(d.probability || 50) / 100), 0);
  const commitEnd = Math.round(runningTotal + weightedOpen);
  const bestEnd = Math.round(runningTotal + openPipelineTotal);
  const remainingWeeks = Math.max(1, totalWeeks - nowWeek);

  const commitSeries = Array.from({ length: totalWeeks + 1 }, (_, i) =>
    i <= nowWeek
      ? closedWeekly[i]
      : Math.round(runningTotal + (commitEnd - runningTotal) * ((i - nowWeek) / remainingWeeks) ** 1.1)
  );
  const bestSeries = Array.from({ length: totalWeeks + 1 }, (_, i) =>
    i <= nowWeek
      ? closedWeekly[i]
      : Math.round(runningTotal + (bestEnd - runningTotal) * ((i - nowWeek) / remainingWeeks) ** 1.05)
  );

  const mFmt = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
  const monthTicks = [0, 1, 2].map((offset) => ({
    week: Math.round(offset * 4.3),
    label: mFmt.format(new Date(Date.UTC(year, qIndex * 3 + offset, 1))),
  }));

  return {
    generatedAt: now.toISOString(),
    currency,
    pipelineFunnel: {
      stages: ["Leads", "Qualified", "Proposal", "Opps", "Won"],
      currentLabel: currentQLabel,
      prevLabel: prevQLabel,
      current: curFunnel,
      previous: prevFunnel,
      benchmarks: [0.35, 0.42, 0.45, 0.3],
    },
    closingDeals: {
      monthLabel: `Closing in ${monthName}`,
      deals: closingDealsList,
    },
    quotaAttainment: {
      periods,
    },
    winRate: {
      subtitle: `${closedDeals.length} closed · vs ${prevQLabel}`,
      segments: {
        All: calcSeg(closedDeals),
        SMB: calcSeg(smbDeals),
        Ent: calcSeg(entDeals),
      },
    },
    repLeaderboard: {
      subtitle: `${monthName} · Sales Team`,
      reps,
    },
    forecast: {
      quarterLabel: `${currentQLabel} Forecast`,
      nowWeek,
      totalWeeks,
      quota: qTarget,
      commitEnd,
      bestEnd,
      closed: closedWeekly,
      commit: commitSeries,
      best: bestSeries,
      monthTicks,
    },
  };
}

export async function getFinanceMasterHrmsWidgets(tenantId: string): Promise<FinanceMasterHrmsWidgetsPayload> {
  const db = rawPrisma || prisma;
  const now = new Date();
  const today = startOfUtcDay(now);
  const sixMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
  const thirtyFiveDaysAgo = new Date(today.getTime() - 34 * DAY_MS);

  const [tenant, sales, expenses, payrollRuns, billingInvoices, budgetPlans, financialGoals] = await Promise.all([
    db.tenant.findUnique({ where: { id: tenantId }, select: { name: true, currency: true } }),
    db.sale.findMany({
      where: { tenantId, date: { gte: sixMonthsAgo } },
      select: { id: true, total: true, paidAmount: true, paymentStatus: true, date: true },
      take: 800,
    }),
    db.expenseClaim.findMany({
      where: { tenantId, expenseDate: { gte: sixMonthsAgo } },
      include: {
        category: { select: { name: true } },
        employee: { select: { firstName: true, lastName: true } },
      },
      orderBy: { expenseDate: "desc" },
      take: 400,
    }),
    db.payrollRun.findMany({
      where: { tenantId },
      orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
      take: 6,
    }),
    db.billingInvoice.findMany({
      where: { tenantId },
      orderBy: { periodEnd: "desc" },
      take: 12,
    }),
    db.budgetPlan.findMany({
      where: { tenantId, status: "active" },
      orderBy: { updatedAt: "desc" },
      take: 10,
    }),
    db.financialGoal.findMany({
      where: { tenantId },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),
  ]);

  const currency = String(tenant?.currency || "INR").toUpperCase();
  const mShortFmt = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
  const mLongFmt = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" });

  // 1. CASH FLOW (Last 6 months: Inflow = collected sales; Outflow = expenses + payroll)
  const cashFlowMonths: MasterHrmsCashFlowMonth[] = [];
  for (let i = 5; i >= 0; i--) {
    const mStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const mEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i + 1, 0, 23, 59, 59));
    const ym = `${mStart.getUTCFullYear()}-${mStart.getUTCMonth() + 1}`;

    const inflow = sales
      .filter((s) => {
        const dt = new Date(s.date);
        return dt >= mStart && dt <= mEnd;
      })
      .reduce((acc, s) => acc + Number(s.paidAmount || s.total || 0), 0);

    const expOut = expenses
      .filter((e) => {
        const dt = new Date(e.expenseDate);
        return dt >= mStart && dt <= mEnd && String(e.status).toLowerCase() !== "rejected";
      })
      .reduce((acc, e) => acc + Number(e.amount || 0), 0);

    const payOut = payrollRuns
      .filter((p) => `${p.periodYear}-${p.periodMonth}` === ym)
      .reduce((acc, p) => acc + Number(p.totalNet ?? p.totalAmount ?? 0), 0);

    cashFlowMonths.push({
      m: mShortFmt.format(mStart),
      name: i === 0 ? `${mShortFmt.format(mStart)} to date` : mLongFmt.format(mStart),
      inflow: Math.round(inflow),
      outflow: Math.round(expOut + payOut),
    });
  }

  // 2. ACCOUNT BALANCE (Treasury net position + this month net delta)
  const totalInflow6m = cashFlowMonths.reduce((acc, m) => acc + m.inflow, 0);
  const totalOutflow6m = cashFlowMonths.reduce((acc, m) => acc + m.outflow, 0);
  const latestMonth = cashFlowMonths[cashFlowMonths.length - 1] || { inflow: 0, outflow: 0 };
  const monthDelta = latestMonth.inflow - latestMonth.outflow;
  const totalBudget = budgetPlans.reduce((acc, b) => acc + Number(b.budgetedAmount || 0), 0);
  const netBalance = totalInflow6m - totalOutflow6m;
  const displayBalance = netBalance !== 0 ? netBalance : Math.max(0, totalBudget - totalOutflow6m);

  // 3. SPENDING BREAKDOWN (Week 7d + Month 5w by Travel / Meals / Software / Office)
  const dayInitial = new Intl.DateTimeFormat("en-US", { weekday: "narrow", timeZone: "UTC" });
  const weekRows: MasterHrmsSpendingRow[] = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today.getTime() - (6 - i) * DAY_MS);
    const ymd = d.toISOString().slice(0, 10);
    const row: MasterHrmsSpendingRow = { d: dayInitial.format(d), travel: 0, meals: 0, software: 0, office: 0 };
    for (const e of expenses) {
      if (new Date(e.expenseDate).toISOString().slice(0, 10) !== ymd) continue;
      if (String(e.status).toLowerCase() === "rejected") continue;
      row[classifyExpenseBucket(e.category?.name || e.title)] += Math.round(Number(e.amount || 0));
    }
    return row;
  });

  const monthRows: MasterHrmsSpendingRow[] = Array.from({ length: 5 }, (_, w) => {
    const wStart = new Date(thirtyFiveDaysAgo.getTime() + w * 7 * DAY_MS);
    const wEnd = new Date(wStart.getTime() + 6 * DAY_MS + 86399000);
    const row: MasterHrmsSpendingRow = { d: `W${w + 1}`, travel: 0, meals: 0, software: 0, office: 0 };
    for (const e of expenses) {
      const dt = new Date(e.expenseDate);
      if (dt < wStart || dt > wEnd) continue;
      if (String(e.status).toLowerCase() === "rejected") continue;
      row[classifyExpenseBucket(e.category?.name || e.title)] += Math.round(Number(e.amount || 0));
    }
    return row;
  });

  const monthSpendTotal = monthRows.reduce((s, r) => s + r.travel + r.meals + r.software + r.office, 0);
  const monthBudget = totalBudget > 0 ? Math.round(totalBudget) : Math.max(monthSpendTotal * 1.4, 50000);
  const weekBudget = Math.max(Math.round(monthBudget / 4), 10000);

  // 4. UPCOMING BILLS (Pending expense reimbursements + unpaid billing invoices + draft payroll runs)
  const bills: MasterHrmsUpcomingBillItem[] = [];
  const pendingExpenses = expenses.filter((e) => ["pending", "approved"].includes(String(e.status).toLowerCase()));
  for (const e of pendingExpenses.slice(0, 3)) {
    const due = new Date(Math.max(today.getTime() + DAY_MS, new Date(e.expenseDate).getTime() + 7 * DAY_MS));
    const dayOffset = Math.max(1, Math.min(22, Math.round((due.getTime() - today.getTime()) / DAY_MS)));
    bills.push({
      id: e.id,
      kind: "expense",
      name: e.title,
      payee: `${e.employee.firstName} ${e.employee.lastName}`.trim() || e.merchant,
      day: dayOffset,
      date: fmtShortMonthDay(due),
      weekday: fmtWeekday(due),
      amount: Number(e.amount || 0),
      category: "expense",
    });
  }

  const unpaidInvoices = billingInvoices.filter((inv) => !["paid", "cancelled"].includes(String(inv.status).toLowerCase()));
  for (const inv of unpaidInvoices.slice(0, 2)) {
    const due = new Date(inv.periodEnd);
    const dayOffset = Math.max(1, Math.min(22, Math.round((due.getTime() - today.getTime()) / DAY_MS)));
    bills.push({
      id: inv.id,
      kind: "invoice",
      name: inv.invoiceNo || "Subscription Invoice",
      payee: "Workspace Billing",
      day: dayOffset,
      date: fmtShortMonthDay(due),
      weekday: fmtWeekday(due),
      amount: Number(inv.amount || 0),
      category: "utilities",
    });
  }

  const pendingRun = payrollRuns.find(
    (p) => !["paid", "completed"].includes(String(p.status).toLowerCase())
  );
  if (pendingRun && bills.length < 4) {
    const payDate = new Date(Date.UTC(pendingRun.periodYear, pendingRun.periodMonth, 0));
    const dayOffset = Math.max(2, Math.min(22, Math.round((payDate.getTime() - today.getTime()) / DAY_MS)));
    bills.push({
      id: pendingRun.id,
      kind: "payroll",
      name: "Payroll Batch",
      payee: `${pendingRun.employeeCount || 0} employees`,
      day: dayOffset,
      date: fmtShortMonthDay(payDate),
      weekday: fmtWeekday(payDate),
      amount: Number(pendingRun.totalNet ?? pendingRun.totalAmount ?? 0),
      category: "payroll",
    });
  }

  bills.sort((a, b) => a.day - b.day);

  // 5. SAVINGS / RESERVE GOAL (Real FinancialGoal or active BudgetPlan reserve)
  const primaryGoal = financialGoals[0] || null;
  const primaryBudget = budgetPlans[0] || null;
  const savedAmt = primaryGoal
    ? Number(primaryGoal.currentAmount || 0)
    : primaryBudget
      ? Math.max(0, Number(primaryBudget.budgetedAmount || 0) - Number(primaryBudget.spentAmount || 0))
      : Math.max(0, totalInflow6m);
  const goalAmt = primaryGoal
    ? Math.max(1, Number(primaryGoal.targetAmount || 100000))
    : primaryBudget
      ? Math.max(1, Number(primaryBudget.budgetedAmount || 100000))
      : Math.max(savedAmt * 1.35, 100000);
  const depositStep = Math.max(500, Math.round(goalAmt * 0.05 / 100) * 100);

  return {
    generatedAt: now.toISOString(),
    currency,
    accountBalance: {
      label: "Operating Treasury",
      cardLast4: tenantId.slice(-4).toUpperCase(),
      balance: displayBalance,
      monthDelta,
    },
    cashFlow: {
      subtitle: "Treasury · last 6 months",
      months: cashFlowMonths,
    },
    spending: {
      title: "Expense Spend",
      subtitle: `${tenant?.name || "Workspace"} · live claims`,
      week: weekRows,
      month: monthRows,
      budget: { week: weekBudget, month: monthBudget },
    },
    upcomingBills: {
      subtitle: "Next 3 weeks · live payables",
      spanDays: 22,
      bills: bills.slice(0, 4),
    },
    savingsGoal: {
      goalId: primaryGoal?.id || null,
      title: primaryGoal?.name || primaryBudget?.name || "Treasury Reserve",
      targetDateLabel: primaryGoal?.targetDate ? fmtShortMonthDay(new Date(primaryGoal.targetDate)) : "FY End",
      saved: Math.round(savedAmt),
      goal: Math.round(goalAmt),
      depositStep,
    },
  };
}
