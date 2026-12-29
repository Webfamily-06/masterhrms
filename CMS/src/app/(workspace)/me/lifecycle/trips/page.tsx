"use client";
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrapArray } from "@/lib/api";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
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
import { Plane, Plus, Receipt, MapPin, Calendar, RefreshCw } from "lucide-react";

function formatDate(val?: string | null) {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

export default function MeTripsPage() {
  const queryClient = useQueryClient();
  const todayIso = new Date().toISOString().slice(0, 10);

  const [tripModalOpen, setTripModalOpen] = useState(false);
  const [tripForm, setTripForm] = useState({
    purpose: "",
    destination: "",
    fromDate: todayIso,
    toDate: todayIso,
    estimatedBudget: "",
    notes: "",
  });

  const [expenseTrip, setExpenseTrip] = useState<any | null>(null);
  const [expenseForm, setExpenseForm] = useState({
    category: "Travel & Flights",
    amount: "",
    expenseDate: todayIso,
    description: "",
  });

  const { data: trips = [], isLoading, isFetching, refetch } = useQuery<any[]>({
    queryKey: ["me-lifecycle-trips"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/me/lifecycle/trips");
      return unwrapArray<any>(res);
    },
  });

  const createTripMutation = useMutation({
    mutationFn: async () =>
      api.post("/api/v1/me/lifecycle/trips", {
        purpose: tripForm.purpose.trim(),
        destination: tripForm.destination.trim(),
        fromDate: tripForm.fromDate,
        toDate: tripForm.toDate,
        estimatedBudget: tripForm.estimatedBudget ? Number(tripForm.estimatedBudget) : undefined,
        notes: tripForm.notes.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success("Business trip request submitted");
      setTripModalOpen(false);
      setTripForm({
        purpose: "",
        destination: "",
        fromDate: todayIso,
        toDate: todayIso,
        estimatedBudget: "",
        notes: "",
      });
      queryClient.invalidateQueries({ queryKey: ["me-lifecycle-trips"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to request trip");
    },
  });

  // M-P1-15: Working Trip Expense submission inside ESS
  const addExpenseMutation = useMutation({
    mutationFn: async () => {
      if (!expenseTrip) throw new Error("No trip selected");
      return api.post(`/api/me/lifecycle/trips/${expenseTrip.id}/expenses`, {
        category: expenseForm.category,
        amount: Number(expenseForm.amount),
        expenseDate: expenseForm.expenseDate,
        description: expenseForm.description.trim() || expenseForm.category,
      });
    },
    onSuccess: (created: any) => {
      toast.success("Trip expense added");
      setExpenseForm({
        category: "Travel & Flights",
        amount: "",
        expenseDate: todayIso,
        description: "",
      });
      const addedItem = created?.data ?? created;
      setExpenseTrip((prev: any) =>
        prev ? { ...prev, expenses: [...(prev.expenses || []), addedItem] } : null
      );
      queryClient.invalidateQueries({ queryKey: ["me-lifecycle-trips"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to add trip expense");
    },
  });

  const totalExpenses = trips.reduce(
    (sum: number, t: any) =>
      sum +
      (Array.isArray(t.expenses)
        ? t.expenses.reduce((s: number, e: any) => s + Number(e.amount || 0), 0)
        : 0),
    0
  );

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="My Business Trips & Expenses"
        description="Submit official business travel requests and log itemized trip expenses for reimbursement."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="h-9 text-xs gap-1.5"
            >
              <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button size="sm" onClick={() => setTripModalOpen(true)} className="h-9 text-xs gap-1.5">
              <Plus className="size-3.5" />
              Request Trip
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Total Trips</p>
              <p className="text-2xl font-bold mt-0.5">{trips.length}</p>
            </div>
            <Plane className="size-6 text-primary/70" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Total Logged Expenses</p>
              <p className="text-2xl font-bold mt-0.5">₹{totalExpenses.toLocaleString("en-IN")}</p>
            </div>
            <Receipt className="size-6 text-emerald-600/80" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Pending Approval</p>
              <p className="text-2xl font-bold mt-0.5 text-amber-600">
                {trips.filter((t: any) => String(t.status || "").toLowerCase() === "pending").length}
              </p>
            </div>
            <Calendar className="size-6 text-amber-500/80" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">My Travel History ({trips.length})</CardTitle>
          <CardDescription className="text-xs">
            Click &quot;Expenses&quot; on any trip to view logged receipts or add a new itemized expense.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading your business trips...
            </div>
          ) : trips.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No business trips requested yet. Click &quot;Request Trip&quot; to log upcoming travel.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Purpose</TableHead>
                    <TableHead>Destination</TableHead>
                    <TableHead>Travel Dates</TableHead>
                    <TableHead>Expenses</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {trips.map((t: any) => {
                    const tripExpenses = Array.isArray(t.expenses) ? t.expenses : [];
                    const tripTotal = tripExpenses.reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
                    return (
                      <TableRow key={t.id}>
                        <TableCell className="font-semibold text-sm">{t.purpose}</TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1 text-xs">
                            <MapPin className="size-3.5 text-primary/70" />
                            {t.destination}
                          </span>
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          {formatDate(t.fromDate)} – {formatDate(t.toDate)}
                        </TableCell>
                        <TableCell className="text-xs">
                          <span className="font-semibold">₹{tripTotal.toLocaleString("en-IN")}</span>
                          <span className="text-muted-foreground ml-1">
                            ({tripExpenses.length} item{tripExpenses.length === 1 ? "" : "s"})
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="capitalize text-xs">
                            {String(t.status || "pending").replace(/_/g, " ")}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setExpenseTrip(t)}
                            className="h-8 text-xs gap-1.5"
                          >
                            <Receipt className="size-3.5" />
                            Expenses ({tripExpenses.length})
                          </Button>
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

      {/* Request Business Trip Modal */}
      <Dialog open={tripModalOpen} onOpenChange={setTripModalOpen}>
        <DialogContent className="sm:max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle>Request Business Trip</DialogTitle>
            <DialogDescription>Submit travel dates, destination, and business purpose for approval.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Trip Purpose *</Label>
              <Input
                value={tripForm.purpose}
                onChange={(e) => setTripForm({ ...tripForm, purpose: e.target.value })}
                placeholder="e.g. Client Workshop, Regional Summit"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Destination *</Label>
              <Input
                value={tripForm.destination}
                onChange={(e) => setTripForm({ ...tripForm, destination: e.target.value })}
                placeholder="e.g. Bengaluru, Mumbai"
                className="h-9 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">From Date *</Label>
                <DatePickerInput
                  value={tripForm.fromDate}
                  onChange={(e) => setTripForm({ ...tripForm, fromDate: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">To Date *</Label>
                <DatePickerInput
                  value={tripForm.toDate}
                  onChange={(e) => setTripForm({ ...tripForm, toDate: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Estimated Budget (INR, Optional)</Label>
              <Input
                type="number"
                min={0}
                value={tripForm.estimatedBudget}
                onChange={(e) => setTripForm({ ...tripForm, estimatedBudget: e.target.value })}
                placeholder="e.g. 25000"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Notes (Optional)</Label>
              <Textarea
                rows={2}
                value={tripForm.notes}
                onChange={(e) => setTripForm({ ...tripForm, notes: e.target.value })}
                placeholder="Additional travel preferences or itinerary notes..."
                className="text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setTripModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!tripForm.purpose.trim() || !tripForm.destination.trim() || createTripMutation.isPending}
              onClick={() => createTripMutation.mutate()}
            >
              {createTripMutation.isPending ? "Submitting..." : "Submit Trip Request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View & Add Trip Expenses Dialog */}
      <Dialog open={Boolean(expenseTrip)} onOpenChange={(o) => !o && setExpenseTrip(null)}>
        <DialogContent className="sm:max-w-xl rounded-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="size-4 text-primary" />
              Trip Expenses — {expenseTrip?.purpose}
            </DialogTitle>
            <DialogDescription>
              {expenseTrip?.destination} ({formatDate(expenseTrip?.fromDate)} – {formatDate(expenseTrip?.toDate)})
            </DialogDescription>
          </DialogHeader>

          {expenseTrip && (
            <div className="space-y-4 py-1">
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {Array.isArray(expenseTrip.expenses) && expenseTrip.expenses.length > 0 ? (
                  expenseTrip.expenses.map((exp: any, idx: number) => (
                    <div
                      key={exp.id || idx}
                      className="flex items-center justify-between rounded-lg border border-border/70 p-2.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-foreground">{exp.category || "Expense"}</p>
                        <p className="text-muted-foreground">
                          {exp.description || "—"} · {formatDate(exp.expenseDate || exp.createdAt)}
                        </p>
                      </div>
                      <span className="font-bold tabular-nums text-foreground">
                        ₹{Number(exp.amount || 0).toLocaleString("en-IN")}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-muted-foreground text-center py-4 bg-muted/30 rounded-lg">
                    No itemized expenses logged for this trip yet.
                  </p>
                )}
              </div>

              <div className="border-t border-border/60 pt-3 space-y-3">
                <p className="text-xs font-semibold text-foreground">Add Trip Expense</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Category</Label>
                    <Select
                      value={expenseForm.category}
                      onValueChange={(v) => setExpenseForm({ ...expenseForm, category: v })}
                    >
                      <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Travel & Flights">Travel &amp; Flights</SelectItem>
                        <SelectItem value="Hotel & Lodging">Hotel &amp; Lodging</SelectItem>
                        <SelectItem value="Meals & Per Diem">Meals &amp; Per Diem</SelectItem>
                        <SelectItem value="Local Transport">Local Transport</SelectItem>
                        <SelectItem value="Client Entertainment">Client Entertainment</SelectItem>
                        <SelectItem value="Other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Amount (INR) *</Label>
                    <Input
                      type="number"
                      min={1}
                      value={expenseForm.amount}
                      onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                      placeholder="e.g. 1500"
                      className="h-9 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Expense Date</Label>
                    <DatePickerInput
                      value={expenseForm.expenseDate}
                      onChange={(e) => setExpenseForm({ ...expenseForm, expenseDate: e.target.value })}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Description</Label>
                    <Input
                      value={expenseForm.description}
                      onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                      placeholder="e.g. Airport cab receipt"
                      className="h-9 text-xs"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    disabled={!expenseForm.amount || Number(expenseForm.amount) <= 0 || addExpenseMutation.isPending}
                    onClick={() => addExpenseMutation.mutate()}
                    className="h-8 text-xs gap-1"
                  >
                    <Plus className="size-3.5" />
                    {addExpenseMutation.isPending ? "Adding..." : "Add Expense"}
                  </Button>
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setExpenseTrip(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
