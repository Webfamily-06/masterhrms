'use client';
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@/src/lib/router-compat";
import { api, unwrapArray } from "@/lib/api";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Zap, Loader2, Sparkles, ArrowUpRight, CheckCircle2 } from "lucide-react";

interface QuickHireDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branches?: any[];
  departments?: any[];
  onCreated?: (employee: any) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "-" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

function generateDefaultPassword(): string {
  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  return `Welcome@${randomDigits}`;
}

export function QuickHireDrawer({
  open,
  onOpenChange,
  branches: propBranches,
  departments: propDepartments,
  onCreated,
}: QuickHireDrawerProps) {
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [joinedAt, setJoinedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [departmentId, setDepartmentId] = useState("none");
  const [designationId, setDesignationId] = useState("none");
  const [branchId, setBranchId] = useState("none");
  const [monthlyCtc, setMonthlyCtc] = useState("");
  const [createLoginAccount, setCreateLoginAccount] = useState(true);
  const [password, setPassword] = useState("");
  const [autoProvisionDay1, setAutoProvisionDay1] = useState(true);

  const { data: fetchedBranches = [] } = useQuery<any[]>({
    queryKey: ["quick-hire-branches"],
    enabled: open && (!propBranches || propBranches.length === 0),
    queryFn: async () => {
      const res = await api.get("/hr/organization/branches");
      return unwrapArray(res);
    },
  });

  const { data: fetchedDepartments = [] } = useQuery<any[]>({
    queryKey: ["quick-hire-departments"],
    enabled: open && (!propDepartments || propDepartments.length === 0),
    queryFn: async () => {
      const res = await api.get("/hr/organization/departments");
      return unwrapArray(res);
    },
  });

  const { data: designations = [] } = useQuery<any[]>({
    queryKey: ["quick-hire-designations"],
    enabled: open,
    queryFn: async () => {
      const res = await api.get("/hr/organization/designations");
      return unwrapArray(res);
    },
  });

  const branches = propBranches && propBranches.length > 0 ? propBranches : fetchedBranches;
  const departments = propDepartments && propDepartments.length > 0 ? propDepartments : fetchedDepartments;

  const filteredDesignations = useMemo(() => {
    if (departmentId === "none") return designations;
    const deptMatches = designations.filter(
      (d: any) => !d.departmentId || d.departmentId === departmentId
    );
    return deptMatches.length > 0 ? deptMatches : designations;
  }, [designations, departmentId]);

  const resetForm = () => {
    setFullName("");
    setEmail("");
    setJoinedAt(new Date().toISOString().slice(0, 10));
    setDepartmentId("none");
    setDesignationId("none");
    setBranchId("none");
    setMonthlyCtc("");
    setCreateLoginAccount(true);
    setPassword("");
    setAutoProvisionDay1(true);
  };

  const quickHireMutation = useMutation({
    mutationFn: async () => {
      const trimmedName = fullName.trim();
      const trimmedEmail = email.trim().toLowerCase();
      if (trimmedName.length < 2) {
        throw new Error("Full Name must be at least 2 characters.");
      }
      if (!EMAIL_REGEX.test(trimmedEmail)) {
        throw new Error("Please enter a valid work email address.");
      }
      if (!joinedAt) {
        throw new Error("Date of Joining is required.");
      }
      const numericSalary = monthlyCtc.trim() ? Number(monthlyCtc) : undefined;
      if (numericSalary !== undefined && (Number.isNaN(numericSalary) || numericSalary < 0)) {
        throw new Error("Monthly CTC / Salary must be a valid non-negative number.");
      }
      if (
        createLoginAccount &&
        password.trim().length > 0 &&
        !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/.test(password.trim())
      ) {
        throw new Error(
          "Initial password must be 8–128 characters with uppercase, lowercase, number, and special character (or leave blank to auto-generate)."
        );
      }

      const { firstName, lastName } = splitFullName(trimmedName);
      const selectedDesig = designations.find((d: any) => d.id === designationId);
      const effectivePassword = createLoginAccount
        ? password.trim() || generateDefaultPassword()
        : undefined;

      const payload: Record<string, any> = {
        firstName,
        lastName,
        email: trimmedEmail,
        joinedAt,
        departmentId: departmentId !== "none" ? departmentId : undefined,
        designationId: designationId !== "none" ? designationId : undefined,
        position: selectedDesig?.name || undefined,
        branchId: branchId !== "none" ? branchId : undefined,
        salary: numericSalary,
        employmentType: "full_time",
        status: "active",
        createLoginAccount,
        password: effectivePassword,
        autoProvisionDay1,
      };

      const res: any = await api.post("/api/hr/employees", payload);
      return res?.data ?? res;
    },
    onSuccess: (created) => {
      const code = created?.employeeCode ? ` (${created.employeeCode})` : "";
      toast.success(
        autoProvisionDay1
          ? `Employee${code} hired! Default shift, pro-rated leave balances & onboarding checklist queued.`
          : `Employee${code} hired successfully!`
      );
      queryClient.invalidateQueries({ queryKey: ["employees"] });
      queryClient.invalidateQueries({ queryKey: ["hr-employees"] });
      queryClient.invalidateQueries({ queryKey: ["hr-employees-list"] });
      queryClient.invalidateQueries({ queryKey: ["paydesk-people-summary-metrics"] });
      onCreated?.(created);
      resetForm();
      onOpenChange(false);
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.error || err?.message || "Failed to hire employee.";
      toast.error(msg);
    },
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto flex flex-col">
        <SheetHeader className="pb-4 border-b border-border/70">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Zap className="h-4 w-4" />
            </span>
            <div>
              <SheetTitle className="text-lg font-bold">Quick Hire Employee</SheetTitle>
              <SheetDescription className="text-xs">
                6 essential fields to hire in seconds — KYC documents can be self-uploaded during onboarding.
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <form
          className="flex-1 py-5 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            quickHireMutation.mutate();
          }}
        >
          {/* Field 1: Full Name */}
          <div className="space-y-1.5">
            <Label htmlFor="qh-full-name" className="text-xs font-semibold">
              1. Full Name <span className="text-rose-500">*</span>
            </Label>
            <Input
              id="qh-full-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Aarav Sharma"
              required
              className="min-h-11 text-base sm:text-sm"
            />
          </div>

          {/* Field 2: Work Email */}
          <div className="space-y-1.5">
            <Label htmlFor="qh-email" className="text-xs font-semibold">
              2. Work Email <span className="text-rose-500">*</span>
            </Label>
            <Input
              id="qh-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g. aarav.sharma@company.com"
              required
              className="min-h-11 text-base sm:text-sm"
            />
          </div>

          {/* Field 3: Date of Joining */}
          <div className="space-y-1.5">
            <Label htmlFor="qh-doj" className="text-xs font-semibold">
              3. Date of Joining <span className="text-rose-500">*</span>
            </Label>
            <DatePickerInput
              id="qh-doj"
              value={joinedAt}
              onChange={(e) => setJoinedAt(e.target.value)}
              required
              className="min-h-11 text-base sm:text-sm"
            />
          </div>

          {/* Field 4: Department & Designation */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">4. Department</Label>
              <Select
                value={departmentId}
                onValueChange={(val) => {
                  setDepartmentId(val);
                  setDesignationId("none");
                }}
              >
                <SelectTrigger className="min-h-11 text-base sm:text-sm">
                  <SelectValue placeholder="Select department" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {departments.map((dept: any) => (
                    <SelectItem key={dept.id} value={dept.id}>
                      {dept.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Designation</Label>
              <Select value={designationId} onValueChange={setDesignationId}>
                <SelectTrigger className="min-h-11 text-base sm:text-sm">
                  <SelectValue placeholder="Select designation" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {filteredDesignations.map((des: any) => (
                    <SelectItem key={des.id} value={des.id}>
                      {des.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Field 5: Branch / Location */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">5. Branch / Location</Label>
            <Select value={branchId} onValueChange={setBranchId}>
              <SelectTrigger className="min-h-11 text-base sm:text-sm">
                <SelectValue placeholder="Select branch or work location" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Default Branch</SelectItem>
                {branches.map((b: any) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name}{b.code ? ` (${b.code})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Field 6: Monthly CTC / Salary */}
          <div className="space-y-1.5">
            <Label htmlFor="qh-salary" className="text-xs font-semibold">
              6. Monthly CTC / Salary
            </Label>
            <Input
              id="qh-salary"
              type="number"
              min="0"
              step="100"
              value={monthlyCtc}
              onChange={(e) => setMonthlyCtc(e.target.value)}
              placeholder="e.g. 65000"
              className="min-h-11 text-base sm:text-sm"
            />
          </div>

          {/* Day-1 Provisioning Checkboxes */}
          <div className="rounded-xl border border-border/80 bg-muted/30 p-3.5 space-y-3">
            <div className="flex items-start gap-2.5">
              <Checkbox
                id="qh-create-login"
                checked={createLoginAccount}
                onCheckedChange={(c) => setCreateLoginAccount(Boolean(c))}
                className="mt-0.5"
              />
              <div className="space-y-1 flex-1">
                <Label htmlFor="qh-create-login" className="text-xs font-semibold cursor-pointer">
                  Create Login Account
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Provision ESS portal login automatically for this employee.
                </p>
                {createLoginAccount && (
                  <div className="pt-1.5 flex items-center gap-2">
                    <Input
                      type="text"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Leave blank to auto-generate strong password"
                      className="h-9 text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9 shrink-0 text-xs gap-1"
                      onClick={() => setPassword(generateDefaultPassword())}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Suggest
                    </Button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-start gap-2.5 pt-2 border-t border-border/60">
              <Checkbox
                id="qh-auto-provision"
                checked={autoProvisionDay1}
                onCheckedChange={(c) => setAutoProvisionDay1(Boolean(c))}
                className="mt-0.5"
              />
              <div className="space-y-0.5">
                <Label htmlFor="qh-auto-provision" className="text-xs font-semibold cursor-pointer">
                  Auto-assign default Shift, Leave Balances &amp; Onboarding Checklist
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Seeds tenant default shift, pro-rated annual leave accruals, and active onboarding checklist post-hire.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
            <span>Need bank, statutory, or custom fields now?</span>
            <Link
              to="/hr/employees/new"
              className="inline-flex items-center gap-1 text-primary font-medium hover:underline"
              onClick={() => onOpenChange(false)}
            >
              Open Full Form <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <SheetFooter className="pt-4 border-t border-border/70 gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={quickHireMutation.isPending}
              className="min-h-11"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={quickHireMutation.isPending}
              className="min-h-11 gap-1.5 font-semibold"
            >
              {quickHireMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Hiring...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Hire Employee
                </>
              )}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
