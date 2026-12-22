"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { PayrollTabLoader } from "../../_shared/use-payroll-tab";

const BankAccountsView = dynamic(() => import("../../bank-accounts/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Corporate Bank Accounts..." />,
});
const TopUpView = dynamic(() => import("../../bank-accounts/top-up/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Top-Up Transfers..." />,
});
const RoutingView = dynamic(() => import("../../disbursements/routing/page"), {
  ssr: false,
  loading: () => <PayrollTabLoader label="Loading Smart Payout Routing..." />,
});

export default function BankingRoutingTab() {
  const [sub, setSub] = useState<"accounts" | "top-up" | "routing">("accounts");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={sub === "accounts" ? "default" : "outline"} onClick={() => setSub("accounts")}>
          Corporate Bank Accounts
        </Button>
        <Button size="sm" variant={sub === "top-up" ? "default" : "outline"} onClick={() => setSub("top-up")}>
          Treasury Top-Up
        </Button>
        <Button size="sm" variant={sub === "routing" ? "default" : "outline"} onClick={() => setSub("routing")}>
          Smart Payout Routing
        </Button>
      </div>
      {sub === "accounts" && <BankAccountsView />}
      {sub === "top-up" && <TopUpView />}
      {sub === "routing" && <RoutingView />}
    </div>
  );
}
