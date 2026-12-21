'use client';

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { usePermissions } from "@/lib/permissions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ArrowRightLeft,
  Building2,
  FileText,
  FolderTree,
  Package,
  Plus,
  Receipt,
  ShoppingCart,
  Store,
  Truck,
  Users,
} from "lucide-react";
import { toast } from "sonner";

/**
 * Global Store Switcher (persists `masterhrms_active_store_id` for `X-Store-Id` header)
 * + 9-Action RBAC "Add New" Quick-Create Menu for the WorkspaceShell Topbar.
 */
export function RetailHeaderTools() {
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();

  const [activeStoreId, setActiveStoreId] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    return localStorage.getItem("masterhrms_active_store_id") || "";
  });

  const { data: storesData } = useQuery<any>({
    queryKey: ["header-my-stores"],
    queryFn: async () => {
      try {
        return await api.get("/stores/mine");
      } catch {
        return { stores: [], isGlobalStoreAccess: true };
      }
    },
    staleTime: 60000,
  });

  const stores: any[] = storesData?.stores || [];
  const isGlobal = Boolean(storesData?.isGlobalStoreAccess);
  const currentStore = stores.find((s) => s.id === activeStoreId);

  function selectStore(storeId: string, label: string) {
    setActiveStoreId(storeId);
    if (typeof window !== "undefined") {
      if (storeId) localStorage.setItem("masterhrms_active_store_id", storeId);
      else localStorage.removeItem("masterhrms_active_store_id");
    }
    qc.invalidateQueries({ queryKey: ["pos-products-catalog"] });
    qc.invalidateQueries({ queryKey: ["pos-sales"] });
    qc.invalidateQueries({ queryKey: ["pos-orders-list"] });
    qc.invalidateQueries({ queryKey: ["pos-dashboard-metrics-v2"] });
    qc.invalidateQueries({ queryKey: ["manage-stock-products"] });
    qc.invalidateQueries({ queryKey: ["batches-list"] });
    toast.success(`Store scope switched to ${label}`);
  }

  const addNewActions = [
    { label: "New POS Sale", href: "/pos", icon: ShoppingCart, perm: "pos.sales.create" },
    { label: "New Product", href: "/products", icon: Package, perm: "inventory.products.create" },
    { label: "New Customer", href: "/customers", icon: Users, perm: "crm.customers.create" },
    { label: "New Quotation", href: "/sales-quotes", icon: FileText, perm: "crm.quotations.create" },
    { label: "New Purchase Order", href: "/purchase-orders", icon: Truck, perm: "procurement.purchase_orders.create" },
    { label: "New Stock Transfer", href: "/transfers", icon: ArrowRightLeft, perm: "inventory.stock.edit" },
    { label: "New Expense", href: "/income-expense", icon: Receipt, perm: "finance.expenses.create" },
    { label: "New Supplier", href: "/suppliers", icon: Building2, perm: "procurement.vendors.create" },
    { label: "New Category", href: "/categories", icon: FolderTree, perm: "inventory.products.create" },
  ].filter((a) => !a.perm || hasPermission(a.perm));

  return (
    <div className="hidden lg:flex items-center gap-1.5 shrink-0">
      {/* Global Store Switcher */}
      {stores.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="inline-flex items-center gap-1.5 h-8.5 px-2.5 rounded-xl border border-border/70 bg-card hover:bg-muted/60 text-xs font-semibold text-foreground shadow-2xs cursor-pointer transition-colors"
              title="Switch active retail store scope"
            >
              <Store className="size-3.5 text-primary shrink-0" />
              <span className="max-w-[110px] truncate">
                {currentStore ? currentStore.name : isGlobal ? "All Stores" : stores[0]?.name || "Store"}
              </span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 p-1.5 rounded-xl">
            <DropdownMenuLabel className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-2 py-1">
              Active Store Scope
            </DropdownMenuLabel>
            {isGlobal && (
              <DropdownMenuItem
                onClick={() => selectStore("", "All Stores")}
                className={`text-xs rounded-lg cursor-pointer ${!activeStoreId ? "font-bold text-primary bg-primary/5" : ""}`}
              >
                All Stores (Global)
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            {stores.map((st) => (
              <DropdownMenuItem
                key={st.id}
                onClick={() => selectStore(st.id, st.name)}
                className={`text-xs rounded-lg cursor-pointer flex items-center justify-between ${
                  activeStoreId === st.id ? "font-bold text-primary bg-primary/5" : ""
                }`}
              >
                <span className="truncate">{st.name}</span>
                <span className="font-mono text-[10px] text-muted-foreground">{st.code}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {/* 9-Action RBAC Add New Popover */}
      {addNewActions.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="inline-flex items-center gap-1 h-8.5 px-2.5 rounded-xl border border-border/70 bg-card hover:bg-muted/60 text-xs font-semibold text-foreground shadow-2xs cursor-pointer transition-colors"
              title="Quick Create (Add New)"
            >
              <Plus className="size-3.5 text-primary" />
              <span className="hidden xl:inline">Add New</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 p-1.5 rounded-xl">
            <DropdownMenuLabel className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-2 py-1">
              Quick Create
            </DropdownMenuLabel>
            {addNewActions.map((act) => (
              <DropdownMenuItem key={act.label} asChild>
                <Link href={act.href} className="flex items-center gap-2 text-xs rounded-lg py-1.5 cursor-pointer">
                  <act.icon className="size-3.5 text-primary" />
                  <span>{act.label}</span>
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
