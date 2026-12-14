'use client';

import { useState, useMemo, type FormEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { formatSystemAmount } from "@/lib/currency";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard, StatsOverviewGrid } from "@/components/ui/stat-card";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Truck,
  CarFront,
  Package,
  HardHat,
  Scale,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Lock,
  Gauge,
  Wrench,
  Route,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ClipboardCheck,
  Gavel,
  Landmark,
  Loader2,
  UserCheck,
  Navigation,
  Box,
  ArrowRight,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/system-states/empty-state";
import { ExcelIcon } from "@/components/ui/document-export-icons";

// ─── Domain Types Matching server/src/services/verticals/fleet-logistics-legal.service.ts ───

type DriverType = "staff" | "contractor";
type VehicleStatus = "active" | "maintenance" | "retired" | "out_of_service";
type GaragePriority = "low" | "medium" | "high" | "critical";
type GarageWorkOrderStatus = "open" | "in_progress" | "completed" | "cancelled";
type ShipmentStatus =
  | "booked"
  | "picked_up"
  | "in_transit"
  | "out_for_delivery"
  | "delivered";

interface SafeFleetDriver {
  id: string;
  driverCode: string;
  tenantId: string;
  employeeId: string;
  name: string;
  driverType: DriverType;
  phone: string | null;
  licenseNumberMasked: string;
  hasEncryptedLicense: true;
  licenseExpiresAt: string;
  createdAt: string;
  updatedAt: string;
}

interface FleetVehicle {
  id: string;
  tenantId: string;
  plateNumber: string;
  vehicleType: string;
  fuelType: string;
  makeModel: string | null;
  currentOdometer: number;
  insuranceExpiresAt: string;
  fitnessExpiresAt: string;
  status: VehicleStatus;
  createdAt: string;
  updatedAt: string;
}

interface FleetTripBooking {
  id: string;
  bookingCode: string;
  tenantId: string;
  driverId: string;
  driverName: string;
  vehicleId: string;
  plateNumber: string;
  customerName: string;
  origin: string;
  destination: string;
  tripDate: string;
  totalPrice: number;
  advancePaid: number;
  remainingPayment: number;
  status: "scheduled" | "in_progress" | "completed" | "cancelled";
  createdAt: string;
  updatedAt: string;
}

interface FleetLogbookEntry {
  id: string;
  tenantId: string;
  vehicleId: string;
  driverId: string;
  startOdometer: number;
  endOdometer: number;
  distanceKm: number;
  fuelCost: number;
  maintenanceCost: number;
  otherExpense: number;
  totalEntryCost: number;
  tripDate: string;
  notes: string | null;
  createdAt: string;
}

interface VehicleTcoReport {
  vehicleId: string;
  plateNumber: string;
  currentOdometer: number;
  logbookEntriesCount: number;
  totalDistanceKm: number;
  totalFuelCost: number;
  totalMaintenanceCost: number;
  totalOtherExpense: number;
  totalCost: number;
  costPerKm: number;
  garageWorkOrdersCount: number;
  garageEstimatedCost: number;
}

interface GarageWorkOrder {
  id: string;
  workOrderCode: string;
  tenantId: string;
  vehicleId: string;
  plateNumber: string;
  mechanicEmployeeId: string | null;
  description: string;
  estimatedCost: number;
  priority: GaragePriority;
  status: GarageWorkOrderStatus;
  createdAt: string;
  updatedAt: string;
}

interface ShipmentTrackingEvent {
  id: string;
  status: ShipmentStatus;
  location: string;
  note: string | null;
  timestamp: string;
}

interface LogisticsShipment {
  id: string;
  waybillNumber: string;
  tenantId: string;
  senderName: string;
  receiverName: string;
  originCity: string;
  destinationCity: string;
  actualWeightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  volumetricWeightKg: number;
  chargeableWeightKg: number;
  ratePerKg: number;
  freightCharge: number;
  status: ShipmentStatus;
  currentLocation: string;
  deliveredAt: string | null;
  events: ShipmentTrackingEvent[];
  createdAt: string;
  updatedAt: string;
}

interface ConstructionBoqItem {
  id: string;
  tenantId: string;
  siteId: string;
  description: string;
  unit: string;
  quantity: number;
  unitRate: number;
  lineTotal: number;
  createdAt: string;
}

interface ConstructionProgressLog {
  id: string;
  tenantId: string;
  siteId: string;
  percentComplete: number;
  safetyPassed: boolean;
  notes: string;
  inspectorEmployeeId: string | null;
  loggedAt: string;
}

interface ConstructionJobSiteWithDetails {
  id: string;
  siteCode: string;
  tenantId: string;
  name: string;
  siteManagerEmployeeId: string;
  location: string | null;
  contractBudget: number;
  startDate: string;
  totalBoqCost: number;
  remainingBudget: number;
  budgetUtilizationPercent: number;
  latestPercentComplete: number;
  lastSafetyPassed: boolean | null;
  status: "active" | "completed" | "on_hold";
  boqItems: ConstructionBoqItem[];
  progressLogs: ConstructionProgressLog[];
  createdAt: string;
  updatedAt: string;
}

interface LegalCase {
  id: string;
  caseNumber: string;
  tenantId: string;
  title: string;
  clientName: string;
  opposingParty: string;
  leadAttorneyEmployeeId: string;
  hourlyRate: number;
  initialTrustDeposit: number;
  trustBalance: number;
  totalBilledHours: number;
  totalBilledAmount: number;
  status: "open" | "closed";
  createdAt: string;
  updatedAt: string;
}

interface LegalTimeEntry {
  id: string;
  tenantId: string;
  caseId: string;
  caseNumber: string;
  attorneyEmployeeId: string;
  hours: number;
  hourlyRate: number;
  fee: number;
  description: string;
  deductedFromTrust: boolean;
  trustBalanceAfter: number;
  loggedAt: string;
}

interface FleetOpsLegalOverview {
  fleet: {
    totalDrivers: number;
    expiredLicenseDrivers: number;
    totalVehicles: number;
    nonCompliantVehicles: number;
    totalBookings: number;
    totalBookingRevenue: number;
    openWorkOrders: number;
  };
  logistics: {
    totalShipments: number;
    inTransitShipments: number;
    deliveredShipments: number;
    totalFreightRevenue: number;
  };
  construction: {
    totalSites: number;
    totalContractBudget: number;
    totalBoqAllocated: number;
    averageUtilizationPercent: number;
  };
  legal: {
    totalCases: number;
    openCases: number;
    totalTrustBalance: number;
    totalBilledAmount: number;
  };
}

interface ParsedApiError {
  status: number;
  code: string;
  message: string;
  details?: Record<string, any>;
}

// ─── Safe Helpers ────────────────────────────────────────────────────────────

const SHIPMENT_STATUS_STEPS: ReadonlyArray<{ value: ShipmentStatus; label: string }> = [
  { value: "booked", label: "Booked" },
  { value: "picked_up", label: "Picked Up" },
  { value: "in_transit", label: "In Transit" },
  { value: "out_for_delivery", label: "Out for Delivery" },
  { value: "delivered", label: "Delivered" },
];

const DEFAULT_OVERVIEW: FleetOpsLegalOverview = {
  fleet: {
    totalDrivers: 0,
    expiredLicenseDrivers: 0,
    totalVehicles: 0,
    nonCompliantVehicles: 0,
    totalBookings: 0,
    totalBookingRevenue: 0,
    openWorkOrders: 0,
  },
  logistics: {
    totalShipments: 0,
    inTransitShipments: 0,
    deliveredShipments: 0,
    totalFreightRevenue: 0,
  },
  construction: {
    totalSites: 0,
    totalContractBudget: 0,
    totalBoqAllocated: 0,
    averageUtilizationPercent: 0,
  },
  legal: {
    totalCases: 0,
    openCases: 0,
    totalTrustBalance: 0,
    totalBilledAmount: 0,
  },
};

function unwrapList<T>(res: any, key: string): T[] {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.[key])) return res[key];
  if (Array.isArray(res?.data?.[key])) return res.data[key];
  if (Array.isArray(res?.data)) return res.data;
  return [];
}

function parseApiError(err: unknown, fallback: string): ParsedApiError {
  if (err instanceof ApiError) {
    return {
      status: err.status,
      code: err.code || `HTTP_${err.status}`,
      message: err.message || fallback,
      details: err.details && typeof err.details === "object" ? err.details : undefined,
    };
  }
  if (err && typeof err === "object") {
    const anyErr = err as any;
    const status = Number(anyErr.status || anyErr.response?.status || 0);
    const code = String(anyErr.code || anyErr.response?.data?.code || "REQUEST_FAILED");
    const message = String(
      anyErr.message || anyErr.response?.data?.error || anyErr.error || fallback
    );
    const details = anyErr.details || anyErr.response?.data?.details;
    return {
      status,
      code,
      message,
      details: details && typeof details === "object" ? details : undefined,
    };
  }
  return { status: 0, code: "UNKNOWN_ERROR", message: fallback };
}

function formatMoney(value: number | string | null | undefined): string {
  const num = Number(value);
  return formatSystemAmount(Number.isFinite(num) ? num : 0);
}

function formatDate(iso?: string | null): string {
  if (!iso) return "--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return "--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function todayYmd(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getExpiryComplianceMeta(iso?: string | null): {
  label: string;
  variant: "success" | "warning" | "destructive";
  expired: boolean;
} {
  if (!iso) return { label: "Missing", variant: "destructive", expired: true };
  const expMs = Date.parse(iso);
  if (!Number.isFinite(expMs)) return { label: "Invalid", variant: "destructive", expired: true };
  const diffDays = Math.ceil((expMs - Date.now()) / (24 * 60 * 60 * 1000));
  if (diffDays < 0) {
    return { label: `Expired (${Math.abs(diffDays)}d ago)`, variant: "destructive", expired: true };
  }
  if (diffDays <= 30) {
    return { label: `Expiring (${diffDays}d)`, variant: "warning", expired: false };
  }
  return { label: "Compliant", variant: "success", expired: false };
}

function getShipmentStatusBadge(status: ShipmentStatus): {
  label: string;
  variant: "soft" | "info" | "warning" | "purple" | "success";
} {
  switch (status) {
    case "booked":
      return { label: "Booked", variant: "soft" };
    case "picked_up":
      return { label: "Picked Up", variant: "purple" };
    case "in_transit":
      return { label: "In Transit", variant: "info" };
    case "out_for_delivery":
      return { label: "Out for Delivery", variant: "warning" };
    case "delivered":
      return { label: "Delivered", variant: "success" };
  }
}

function getNextShipmentStatus(current: ShipmentStatus): ShipmentStatus {
  const idx = SHIPMENT_STATUS_STEPS.findIndex((s) => s.value === current);
  if (idx < 0 || idx >= SHIPMENT_STATUS_STEPS.length - 1) return current;
  return SHIPMENT_STATUS_STEPS[idx + 1].value;
}

function getPriorityVariant(
  priority: GaragePriority
): "secondary" | "info" | "warning" | "destructive" {
  switch (priority) {
    case "low":
      return "secondary";
    case "medium":
      return "info";
    case "high":
      return "warning";
    case "critical":
      return "destructive";
  }
}

export default function FleetOpsVerticalPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState("fleet");

  // ─── Fleet & Garage Modals State ───────────────────────────────────────────
  const [showDriverModal, setShowDriverModal] = useState(false);
  const [driverError, setDriverError] = useState<ParsedApiError | null>(null);
  const [drvEmployeeId, setDrvEmployeeId] = useState("");
  const [drvName, setDrvName] = useState("");
  const [drvLicenseNumber, setDrvLicenseNumber] = useState("");
  const [drvLicenseExpiresAt, setDrvLicenseExpiresAt] = useState(() => todayYmd(365));
  const [drvType, setDrvType] = useState<DriverType>("staff");
  const [drvPhone, setDrvPhone] = useState("");

  const [showVehicleModal, setShowVehicleModal] = useState(false);
  const [vehicleError, setVehicleError] = useState<ParsedApiError | null>(null);
  const [vehPlateNumber, setVehPlateNumber] = useState("");
  const [vehType, setVehType] = useState("Box Truck");
  const [vehFuelType, setVehFuelType] = useState("Diesel");
  const [vehMakeModel, setVehMakeModel] = useState("");
  const [vehOdometer, setVehOdometer] = useState("15000");
  const [vehInsuranceExp, setVehInsuranceExp] = useState(() => todayYmd(365));
  const [vehFitnessExp, setVehFitnessExp] = useState(() => todayYmd(365));

  const [showDispatchModal, setShowDispatchModal] = useState(false);
  const [dispatchError, setDispatchError] = useState<ParsedApiError | null>(null);
  const [dispDriverId, setDispDriverId] = useState("");
  const [dispVehicleId, setDispVehicleId] = useState("");
  const [dispCustomerName, setDispCustomerName] = useState("");
  const [dispOrigin, setDispOrigin] = useState("");
  const [dispDestination, setDispDestination] = useState("");
  const [dispTripDate, setDispTripDate] = useState(() => todayYmd(0));
  const [dispTotalPrice, setDispTotalPrice] = useState("850.00");
  const [dispAdvancePaid, setDispAdvancePaid] = useState("250.00");

  const [tcoVehicle, setTcoVehicle] = useState<FleetVehicle | null>(null);
  const [showLogbookModal, setShowLogbookModal] = useState(false);
  const [logbookError, setLogbookError] = useState<ParsedApiError | null>(null);
  const [logVehicleId, setLogVehicleId] = useState("");
  const [logDriverId, setLogDriverId] = useState("");
  const [logStartOdo, setLogStartOdo] = useState("");
  const [logEndOdo, setLogEndOdo] = useState("");
  const [logFuelCost, setLogFuelCost] = useState("120.00");
  const [logMaintCost, setLogMaintCost] = useState("0");
  const [logOtherExpense, setLogOtherExpense] = useState("0");
  const [logNotes, setLogNotes] = useState("");

  const [showWorkOrderModal, setShowWorkOrderModal] = useState(false);
  const [workOrderError, setWorkOrderError] = useState<ParsedApiError | null>(null);
  const [woVehicleId, setWoVehicleId] = useState("");
  const [woMechanicEmpId, setWoMechanicEmpId] = useState("");
  const [woDescription, setWoDescription] = useState("");
  const [woEstimatedCost, setWoEstimatedCost] = useState("450.00");
  const [woPriority, setWoPriority] = useState<GaragePriority>("medium");

  // ─── Logistics Modals State ────────────────────────────────────────────────
  const [showShipmentModal, setShowShipmentModal] = useState(false);
  const [shipmentError, setShipmentError] = useState<ParsedApiError | null>(null);
  const [shpSender, setShpSender] = useState("");
  const [shpReceiver, setShpReceiver] = useState("");
  const [shpOriginCity, setShpOriginCity] = useState("");
  const [shpDestCity, setShpDestCity] = useState("");
  const [shpActualWeight, setShpActualWeight] = useState("12");
  const [shpLength, setShpLength] = useState("60");
  const [shpWidth, setShpWidth] = useState("50");
  const [shpHeight, setShpHeight] = useState("40");
  const [shpRatePerKg, setShpRatePerKg] = useState("6.50");

  const [trackingShipment, setTrackingShipment] = useState<LogisticsShipment | null>(null);
  const [trackingError, setTrackingError] = useState<ParsedApiError | null>(null);
  const [trkStatus, setTrkStatus] = useState<ShipmentStatus>("picked_up");
  const [trkLocation, setTrkLocation] = useState("");
  const [trkNote, setTrkNote] = useState("");

  // ─── Construction Modals State ─────────────────────────────────────────────
  const [showSiteModal, setShowSiteModal] = useState(false);
  const [siteError, setSiteError] = useState<ParsedApiError | null>(null);
  const [siteName, setSiteName] = useState("");
  const [siteManagerEmpId, setSiteManagerEmpId] = useState("");
  const [siteLocation, setSiteLocation] = useState("");
  const [siteContractBudget, setSiteContractBudget] = useState("500000.00");
  const [siteStartDate, setSiteStartDate] = useState(() => todayYmd(0));

  const [showBoqModal, setShowBoqModal] = useState(false);
  const [boqError, setBoqError] = useState<ParsedApiError | null>(null);
  const [boqSiteId, setBoqSiteId] = useState("");
  const [boqDescription, setBoqDescription] = useState("");
  const [boqUnit, setBoqUnit] = useState("m3");
  const [boqQuantity, setBoqQuantity] = useState("120");
  const [boqUnitRate, setBoqUnitRate] = useState("145.00");

  const [showProgressModal, setShowProgressModal] = useState(false);
  const [progressError, setProgressError] = useState<ParsedApiError | null>(null);
  const [progSiteId, setProgSiteId] = useState("");
  const [progPercent, setProgPercent] = useState("25");
  const [progSafetyPassed, setProgSafetyPassed] = useState(true);
  const [progInspectorEmpId, setProgInspectorEmpId] = useState("");
  const [progNotes, setProgNotes] = useState("");

  // ─── Legal Modals State ────────────────────────────────────────────────────
  const [showCaseModal, setShowCaseModal] = useState(false);
  const [caseError, setCaseError] = useState<ParsedApiError | null>(null);
  const [caseTitle, setCaseTitle] = useState("");
  const [caseClientName, setCaseClientName] = useState("");
  const [caseOpposingParty, setCaseOpposingParty] = useState("");
  const [caseLeadAttorneyEmpId, setCaseLeadAttorneyEmpId] = useState("");
  const [caseHourlyRate, setCaseHourlyRate] = useState("350.00");
  const [caseInitialTrust, setCaseInitialTrust] = useState("5000.00");

  const [showTimeModal, setShowTimeModal] = useState(false);
  const [timeError, setTimeError] = useState<ParsedApiError | null>(null);
  const [timeCaseId, setTimeCaseId] = useState("");
  const [timeAttorneyEmpId, setTimeAttorneyEmpId] = useState("");
  const [timeHours, setTimeHours] = useState("2.5");
  const [timeDescription, setTimeDescription] = useState("");
  const [timeDeductFromTrust, setTimeDeductFromTrust] = useState(true);

  // ─── Queries (100% Live Backend Contracts) ─────────────────────────────────

  const overviewQuery = useQuery({
    queryKey: ["verticals-fleet-overview"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/fleet/overview");
      const raw = res?.data || res || {};
      return {
        fleet: { ...DEFAULT_OVERVIEW.fleet, ...(raw?.fleet || {}) },
        logistics: { ...DEFAULT_OVERVIEW.logistics, ...(raw?.logistics || {}) },
        construction: { ...DEFAULT_OVERVIEW.construction, ...(raw?.construction || {}) },
        legal: { ...DEFAULT_OVERVIEW.legal, ...(raw?.legal || {}) },
      } as FleetOpsLegalOverview;
    },
  });

  const driversQuery = useQuery({
    queryKey: ["verticals-fleet-drivers"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/fleet/drivers");
      return unwrapList<SafeFleetDriver>(res, "drivers");
    },
  });

  const vehiclesQuery = useQuery({
    queryKey: ["verticals-fleet-vehicles"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/fleet/vehicles");
      return unwrapList<FleetVehicle>(res, "vehicles");
    },
  });

  const bookingsQuery = useQuery({
    queryKey: ["verticals-fleet-bookings"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/fleet/bookings");
      return unwrapList<FleetTripBooking>(res, "bookings");
    },
  });

  const workOrdersQuery = useQuery({
    queryKey: ["verticals-fleet-work-orders"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/fleet/work-orders");
      return unwrapList<GarageWorkOrder>(res, "workOrders");
    },
  });

  const tcoReportQuery = useQuery({
    queryKey: ["verticals-fleet-tco", tcoVehicle?.id],
    enabled: Boolean(tcoVehicle?.id),
    queryFn: async () => {
      if (!tcoVehicle) return null;
      const res = await api.get<any>(`/verticals/operations/fleet/vehicles/${tcoVehicle.id}/tco`);
      return (res?.report || res?.data || res) as VehicleTcoReport;
    },
  });

  const vehicleLogbooksQuery = useQuery({
    queryKey: ["verticals-fleet-logbooks", tcoVehicle?.id],
    enabled: Boolean(tcoVehicle?.id),
    queryFn: async () => {
      if (!tcoVehicle) return [];
      const res = await api.get<any>("/verticals/operations/fleet/logbooks", {
        params: { vehicleId: tcoVehicle.id },
      });
      return unwrapList<FleetLogbookEntry>(res, "logbooks");
    },
  });

  const shipmentsQuery = useQuery({
    queryKey: ["verticals-logistics-shipments"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/logistics/shipments");
      return unwrapList<LogisticsShipment>(res, "shipments");
    },
  });

  const sitesQuery = useQuery({
    queryKey: ["verticals-construction-sites"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/construction/sites");
      return unwrapList<ConstructionJobSiteWithDetails>(res, "sites");
    },
  });

  const legalCasesQuery = useQuery({
    queryKey: ["verticals-legal-cases"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/legal/cases");
      return unwrapList<LegalCase>(res, "cases");
    },
  });

  const legalTimeEntriesQuery = useQuery({
    queryKey: ["verticals-legal-time-entries"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/legal/time-entries");
      return unwrapList<LegalTimeEntry>(res, "timeEntries");
    },
  });

  const overview = overviewQuery.data || DEFAULT_OVERVIEW;
  const drivers = driversQuery.data || [];
  const vehicles = vehiclesQuery.data || [];
  const bookings = bookingsQuery.data || [];
  const workOrders = workOrdersQuery.data || [];
  const shipments = shipmentsQuery.data || [];
  const sites = sitesQuery.data || [];
  const legalCases = legalCasesQuery.data || [];
  const legalTimeEntries = legalTimeEntriesQuery.data || [];

  const invalidateAll7D = () => {
    qc.invalidateQueries({ queryKey: ["verticals-fleet-overview"] });
    qc.invalidateQueries({ queryKey: ["verticals-fleet-drivers"] });
    qc.invalidateQueries({ queryKey: ["verticals-fleet-vehicles"] });
    qc.invalidateQueries({ queryKey: ["verticals-fleet-bookings"] });
    qc.invalidateQueries({ queryKey: ["verticals-fleet-work-orders"] });
    qc.invalidateQueries({ queryKey: ["verticals-fleet-tco"] });
    qc.invalidateQueries({ queryKey: ["verticals-fleet-logbooks"] });
    qc.invalidateQueries({ queryKey: ["verticals-logistics-shipments"] });
    qc.invalidateQueries({ queryKey: ["verticals-construction-sites"] });
    qc.invalidateQueries({ queryKey: ["verticals-legal-cases"] });
    qc.invalidateQueries({ queryKey: ["verticals-legal-time-entries"] });
  };

  // ─── Mutations ─────────────────────────────────────────────────────────────

  const registerDriverMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/fleet/drivers", {
        employeeId: drvEmployeeId.trim(),
        name: drvName.trim(),
        licenseNumber: drvLicenseNumber.trim(),
        licenseExpiresAt: drvLicenseExpiresAt,
        driverType: drvType,
        phone: drvPhone.trim() || null,
      });
      return (res?.driver || res?.data || res) as SafeFleetDriver;
    },
    onSuccess: (drv) => {
      setDriverError(null);
      setShowDriverModal(false);
      setDrvEmployeeId("");
      setDrvName("");
      setDrvLicenseNumber("");
      setDrvPhone("");
      toast.success(`Driver ${drv.driverCode} (${drv.name}) registered with encrypted license.`);
      invalidateAll7D();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to register fleet driver.");
      setDriverError(parsed);
      toast.error(parsed.message);
    },
  });

  const registerVehicleMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/fleet/vehicles", {
        plateNumber: vehPlateNumber.trim().toUpperCase(),
        vehicleType: vehType.trim(),
        fuelType: vehFuelType.trim(),
        makeModel: vehMakeModel.trim() || null,
        currentOdometer: vehOdometer.trim(),
        insuranceExpiresAt: vehInsuranceExp,
        fitnessExpiresAt: vehFitnessExp,
      });
      return (res?.vehicle || res?.data || res) as FleetVehicle;
    },
    onSuccess: (veh) => {
      setVehicleError(null);
      setShowVehicleModal(false);
      setVehPlateNumber("");
      setVehMakeModel("");
      toast.success(`Vehicle ${veh.plateNumber} added to fleet registry.`);
      invalidateAll7D();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to register fleet vehicle.");
      setVehicleError(parsed);
      toast.error(parsed.message);
    },
  });

  const createTripBookingMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/fleet/bookings", {
        driverId: dispDriverId,
        vehicleId: dispVehicleId,
        customerName: dispCustomerName.trim(),
        origin: dispOrigin.trim(),
        destination: dispDestination.trim(),
        tripDate: dispTripDate,
        totalPrice: dispTotalPrice.trim(),
        advancePaid: dispAdvancePaid.trim() || "0",
      });
      return (res?.booking || res?.data || res) as FleetTripBooking;
    },
    onSuccess: (bk) => {
      setDispatchError(null);
      setShowDispatchModal(false);
      setDispCustomerName("");
      setDispOrigin("");
      setDispDestination("");
      toast.success(`Dispatch booking ${bk.bookingCode} confirmed for ${bk.plateNumber}.`);
      invalidateAll7D();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Dispatch trip booking rejected.");
      setDispatchError(parsed);
      toast.error(parsed.message);
    },
  });

  const recordLogbookMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/fleet/logbooks", {
        vehicleId: logVehicleId,
        driverId: logDriverId,
        startOdometer: logStartOdo.trim(),
        endOdometer: logEndOdo.trim(),
        fuelCost: logFuelCost.trim() || "0",
        maintenanceCost: logMaintCost.trim() || "0",
        otherExpense: logOtherExpense.trim() || "0",
        notes: logNotes.trim() || null,
      });
      return (res?.logbook || res?.data || res) as FleetLogbookEntry;
    },
    onSuccess: (entry) => {
      setLogbookError(null);
      setShowLogbookModal(false);
      setLogNotes("");
      toast.success(
        `Odometer logged (+${entry.distanceKm} km, ${formatMoney(entry.totalEntryCost)} cost).`
      );
      invalidateAll7D();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to record odometer logbook entry.");
      setLogbookError(parsed);
      toast.error(parsed.message);
    },
  });

  const createWorkOrderMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/fleet/work-orders", {
        vehicleId: woVehicleId,
        mechanicEmployeeId: woMechanicEmpId.trim() || null,
        description: woDescription.trim(),
        estimatedCost: woEstimatedCost.trim(),
        priority: woPriority,
      });
      return (res?.workOrder || res?.data || res) as GarageWorkOrder;
    },
    onSuccess: (wo) => {
      setWorkOrderError(null);
      setShowWorkOrderModal(false);
      setWoDescription("");
      setWoMechanicEmpId("");
      toast.success(`Garage work order ${wo.workOrderCode} opened for ${wo.plateNumber}.`);
      invalidateAll7D();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to create garage work order.");
      setWorkOrderError(parsed);
      toast.error(parsed.message);
    },
  });

  const createShipmentMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/logistics/shipments", {
        senderName: shpSender.trim(),
        receiverName: shpReceiver.trim(),
        originCity: shpOriginCity.trim(),
        destinationCity: shpDestCity.trim(),
        actualWeightKg: shpActualWeight.trim(),
        lengthCm: shpLength.trim(),
        widthCm: shpWidth.trim(),
        heightCm: shpHeight.trim(),
        ratePerKg: shpRatePerKg.trim(),
      });
      return (res?.shipment || res?.data || res) as LogisticsShipment;
    },
    onSuccess: (shp) => {
      setShipmentError(null);
      setShowShipmentModal(false);
      setShpSender("");
      setShpReceiver("");
      setShpOriginCity("");
      setShpDestCity("");
      toast.success(
        `Waybill ${shp.waybillNumber} generated (${shp.chargeableWeightKg} kg chargeable, ${formatMoney(shp.freightCharge)}).`
      );
      invalidateAll7D();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to create shipment.");
      setShipmentError(parsed);
      toast.error(parsed.message);
    },
  });

  const appendTrackingEventMutation = useMutation({
    mutationFn: async () => {
      if (!trackingShipment) throw new Error("No shipment selected.");
      const res = await api.post<any>(
        `/verticals/operations/logistics/shipments/${trackingShipment.id}/events`,
        {
          status: trkStatus,
          location: trkLocation.trim(),
          note: trkNote.trim() || null,
        }
      );
      return (res?.shipment || res?.data || res) as LogisticsShipment;
    },
    onSuccess: (updated) => {
      setTrackingError(null);
      setTrackingShipment(updated);
      setTrkStatus(getNextShipmentStatus(updated.status));
      setTrkNote("");
      toast.success(`Tracking updated for ${updated.waybillNumber} -> ${updated.status}.`);
      invalidateAll7D();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to append tracking event.");
      setTrackingError(parsed);
      toast.error(parsed.message);
    },
  });

  const createSiteMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/construction/sites", {
        name: siteName.trim(),
        siteManagerEmployeeId: siteManagerEmpId.trim(),
        contractBudget: siteContractBudget.trim(),
        startDate: siteStartDate,
        location: siteLocation.trim() || null,
      });
      return (res?.site || res?.data || res) as ConstructionJobSiteWithDetails;
    },
    onSuccess: (site) => {
      setSiteError(null);
      setShowSiteModal(false);
      setSiteName("");
      setSiteLocation("");
      toast.success(`Job site ${site.siteCode} (${site.name}) initialized.`);
      invalidateAll7D();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to create construction job site.");
      setSiteError(parsed);
      toast.error(parsed.message);
    },
  });

  const addBoqItemMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/construction/boq", {
        siteId: boqSiteId,
        description: boqDescription.trim(),
        unit: boqUnit.trim(),
        quantity: boqQuantity.trim(),
        unitRate: boqUnitRate.trim(),
      });
      return res?.data || res || {};
    },
    onSuccess: (data) => {
      setBoqError(null);
      setShowBoqModal(false);
      setBoqDescription("");
      const summary = data?.siteSummary;
      if (summary?.isOverBudget) {
        toast.warning(
          `BOQ item added. Warning: Site utilization reached ${summary.budgetUtilizationPercent}% (over contract budget).`
        );
      } else {
        toast.success(
          `BOQ line item added (${summary ? `${summary.budgetUtilizationPercent}% budget utilized` : "updated"}).`
        );
      }
      invalidateAll7D();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to add BOQ line item.");
      setBoqError(parsed);
      toast.error(parsed.message);
    },
  });

  const logProgressMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/construction/progress", {
        siteId: progSiteId,
        percentComplete: progPercent.trim(),
        safetyPassed: progSafetyPassed,
        notes: progNotes.trim(),
        inspectorEmployeeId: progInspectorEmpId.trim() || null,
      });
      return res?.data || res || {};
    },
    onSuccess: (data) => {
      setProgressError(null);
      setShowProgressModal(false);
      setProgNotes("");
      toast.success(
        `Progress logged (${data?.progressLog?.percentComplete ?? progPercent}% complete, safety ${progSafetyPassed ? "passed" : "flagged"}).`
      );
      invalidateAll7D();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to log site progress.");
      setProgressError(parsed);
      toast.error(parsed.message);
    },
  });

  const openLegalCaseMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/legal/cases", {
        title: caseTitle.trim(),
        clientName: caseClientName.trim(),
        opposingParty: caseOpposingParty.trim(),
        leadAttorneyEmployeeId: caseLeadAttorneyEmpId.trim(),
        hourlyRate: caseHourlyRate.trim(),
        initialTrustDeposit: caseInitialTrust.trim() || "0",
      });
      return (res?.legalCase || res?.case || res?.data || res) as LegalCase;
    },
    onSuccess: (c) => {
      setCaseError(null);
      setShowCaseModal(false);
      setCaseTitle("");
      setCaseClientName("");
      setCaseOpposingParty("");
      toast.success(`Legal matter ${c.caseNumber} opened (${c.clientName} vs. ${c.opposingParty}).`);
      invalidateAll7D();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to open legal case.");
      setCaseError(parsed);
      toast.error(parsed.message);
    },
  });

  const logBillableTimeMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/legal/time-entries", {
        caseId: timeCaseId,
        attorneyEmployeeId: timeAttorneyEmpId.trim(),
        hours: timeHours.trim(),
        description: timeDescription.trim(),
        deductFromTrust: timeDeductFromTrust,
      });
      return res?.data || res || {};
    },
    onSuccess: (data) => {
      setTimeError(null);
      setShowTimeModal(false);
      setTimeDescription("");
      const fee = data?.timeEntry?.fee;
      const trustAfter = data?.timeEntry?.trustBalanceAfter;
      toast.success(
        `Logged ${formatMoney(fee)} billable time.${timeDeductFromTrust ? ` Trust balance remaining: ${formatMoney(trustAfter)}.` : ""}`
      );
      invalidateAll7D();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to log billable time.");
      setTimeError(parsed);
      toast.error(parsed.message);
    },
  });

  // ─── Derived UI Telemetry ──────────────────────────────────────────────────

  const complianceAlertsCount =
    overview.fleet.expiredLicenseDrivers + overview.fleet.nonCompliantVehicles;

  const selectedDispatchDriver = useMemo(
    () => drivers.find((d) => d.id === dispDriverId) || null,
    [drivers, dispDriverId]
  );

  const selectedDispatchVehicle = useMemo(
    () => vehicles.find((v) => v.id === dispVehicleId) || null,
    [vehicles, dispVehicleId]
  );

  const preDispatchViolations = useMemo(() => {
    const issues: string[] = [];
    const checkMs = Math.max(Date.now(), Date.parse(dispTripDate) || 0);
    if (selectedDispatchDriver && Date.parse(selectedDispatchDriver.licenseExpiresAt) < checkMs) {
      issues.push(
        `Driver ${selectedDispatchDriver.name} license expired on ${formatDate(selectedDispatchDriver.licenseExpiresAt)}`
      );
    }
    if (
      selectedDispatchVehicle &&
      Date.parse(selectedDispatchVehicle.insuranceExpiresAt) < checkMs
    ) {
      issues.push(
        `Vehicle ${selectedDispatchVehicle.plateNumber} insurance expired on ${formatDate(selectedDispatchVehicle.insuranceExpiresAt)}`
      );
    }
    if (
      selectedDispatchVehicle &&
      Date.parse(selectedDispatchVehicle.fitnessExpiresAt) < checkMs
    ) {
      issues.push(
        `Vehicle ${selectedDispatchVehicle.plateNumber} fitness certificate expired on ${formatDate(selectedDispatchVehicle.fitnessExpiresAt)}`
      );
    }
    return issues;
  }, [selectedDispatchDriver, selectedDispatchVehicle, dispTripDate]);

  const shipmentPreview = useMemo(() => {
    const actual = Number(shpActualWeight) || 0;
    const l = Number(shpLength) || 0;
    const w = Number(shpWidth) || 0;
    const h = Number(shpHeight) || 0;
    const rate = Number(shpRatePerKg) || 0;
    const vol = l > 0 && w > 0 && h > 0 ? Number(((l * w * h) / 5000).toFixed(3)) : 0;
    const chargeable = Math.max(actual, vol);
    const charge = Number((chargeable * rate).toFixed(2));
    return { actual, vol, chargeable, charge, governedBy: vol > actual ? "Volumetric" : "Actual" };
  }, [shpActualWeight, shpLength, shpWidth, shpHeight, shpRatePerKg]);

  const selectedTimeCase = useMemo(
    () => legalCases.find((c) => c.id === timeCaseId) || null,
    [legalCases, timeCaseId]
  );

  const estimatedTimeFee = useMemo(() => {
    if (!selectedTimeCase) return 0;
    const hrs = Number(timeHours) || 0;
    return Number((hrs * selectedTimeCase.hourlyRate).toFixed(2));
  }, [selectedTimeCase, timeHours]);

  const openDispatchModal = () => {
    setDispatchError(null);
    if (!dispDriverId && drivers.length > 0) setDispDriverId(drivers[0].id);
    if (!dispVehicleId && vehicles.length > 0) setDispVehicleId(vehicles[0].id);
    setShowDispatchModal(true);
  };

  const openLogbookModalFor = (vehicle?: FleetVehicle) => {
    setLogbookError(null);
    const targetVeh = vehicle || vehicles[0];
    if (targetVeh) {
      setLogVehicleId(targetVeh.id);
      setLogStartOdo(String(targetVeh.currentOdometer));
      setLogEndOdo(String(targetVeh.currentOdometer + 120));
    }
    if (!logDriverId && drivers.length > 0) setLogDriverId(drivers[0].id);
    setShowLogbookModal(true);
  };

  const openWorkOrderModalFor = (vehicle?: FleetVehicle) => {
    setWorkOrderError(null);
    if (vehicle) {
      setWoVehicleId(vehicle.id);
    } else if (!woVehicleId && vehicles.length > 0) {
      setWoVehicleId(vehicles[0].id);
    }
    setShowWorkOrderModal(true);
  };

  const openTrackingModalFor = (shp: LogisticsShipment) => {
    setTrackingError(null);
    setTrackingShipment(shp);
    setTrkStatus(getNextShipmentStatus(shp.status));
    setTrkLocation(shp.currentLocation || shp.originCity);
    setTrkNote("");
  };

  const openBoqModalFor = (site?: ConstructionJobSiteWithDetails) => {
    setBoqError(null);
    if (site) {
      setBoqSiteId(site.id);
    } else if (!boqSiteId && sites.length > 0) {
      setBoqSiteId(sites[0].id);
    }
    setShowBoqModal(true);
  };

  const openProgressModalFor = (site?: ConstructionJobSiteWithDetails) => {
    setProgressError(null);
    if (site) {
      setProgSiteId(site.id);
      setProgPercent(String(Math.min(100, site.latestPercentComplete + 10)));
    } else if (!progSiteId && sites.length > 0) {
      setProgSiteId(sites[0].id);
    }
    setShowProgressModal(true);
  };

  const openTimeModalFor = (legalCase?: LegalCase) => {
    setTimeError(null);
    if (legalCase) {
      setTimeCaseId(legalCase.id);
      setTimeAttorneyEmpId(legalCase.leadAttorneyEmployeeId);
    } else if (!timeCaseId && legalCases.length > 0) {
      setTimeCaseId(legalCases[0].id);
      setTimeAttorneyEmpId(legalCases[0].leadAttorneyEmployeeId);
    }
    setShowTimeModal(true);
  };

  const handleSubmit = (e: FormEvent, fn: () => void) => {
    e.preventDefault();
    fn();
  };

  const handleRefreshAll = () => {
    invalidateAll7D();
    toast.info("Refreshing Fleet, Logistics, Construction & Legal telemetry...");
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Fleet, Logistics, Construction & Legal Suite"
        description="Unified 7D operations console enforcing Fleet compliance lockouts & Decimal.js TCO/km, AWB volumetric freight tracking, Construction BOQ utilization, and Legal conflict-of-interest & client trust guards."
        icon={Truck}
        badge={
          <Badge variant="soft" className="text-[11px] font-mono">
            7D Industrial &amp; Legal
          </Badge>
        }
        actions={
          <>
            <Button type="button" size="sm" variant="outline" onClick={handleRefreshAll}>
              <RefreshCw className="size-3.5" /> Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setActiveTab("logistics");
                setShipmentError(null);
                setShowShipmentModal(true);
              }}
            >
              <Package className="size-3.5" /> New AWB Shipment
            </Button>
            <Button type="button" size="sm" variant="primary" onClick={openDispatchModal}>
              <Route className="size-3.5" /> Dispatch Trip (BK)
            </Button>
          </>
        }
      />

      {/* 4 KPI StatCards */}
      <StatsOverviewGrid columns={4}>
        <StatCard
          title="Fleet &amp; Compliance"
          value={`${overview.fleet.totalVehicles} Vehicles`}
          icon={Truck}
          variant={complianceAlertsCount > 0 ? "rose" : "primary"}
          isLoading={overviewQuery.isLoading}
          description={`${overview.fleet.totalDrivers} drivers | ${complianceAlertsCount} compliance lockout${complianceAlertsCount === 1 ? "" : "s"} | ${overview.fleet.openWorkOrders} open WOs`}
        />
        <StatCard
          title="Courier &amp; Freight"
          value={`${overview.logistics.totalShipments} Waybills`}
          icon={Package}
          variant="info"
          isLoading={overviewQuery.isLoading}
          description={`${overview.logistics.inTransitShipments} in transit | ${overview.logistics.deliveredShipments} delivered | ${formatMoney(overview.logistics.totalFreightRevenue)}`}
        />
        <StatCard
          title="Construction &amp; BOQ"
          value={`${overview.construction.totalSites} Job Sites`}
          icon={HardHat}
          variant="warning"
          isLoading={overviewQuery.isLoading}
          description={`${overview.construction.averageUtilizationPercent}% avg BOQ | ${formatMoney(overview.construction.totalBoqAllocated)} / ${formatMoney(overview.construction.totalContractBudget)}`}
        />
        <StatCard
          title="Legal Trust Retainers"
          value={formatMoney(overview.legal.totalTrustBalance)}
          icon={Scale}
          variant="purple"
          isLoading={overviewQuery.isLoading}
          description={`${overview.legal.openCases} open cases | ${formatMoney(overview.legal.totalBilledAmount)} billed`}
        />
      </StatsOverviewGrid>

      {/* Single-Row Horizontally Scrollable 4-Tab Workspace */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList
          aria-label="Fleet, logistics, construction, and legal operations"
          className="flex w-full justify-start flex-nowrap overflow-x-auto h-auto p-1 gap-1 snap-x snap-proximity"
        >
          <TabsTrigger
            value="fleet"
            className="shrink-0 snap-start gap-1.5 rounded-lg border-b-2 border-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Truck className="size-3.5" />
            <span>Fleet &amp; Garage</span>
            <Badge
              variant={complianceAlertsCount > 0 ? "destructive" : "soft"}
              className="text-[10px] px-1.5 py-0"
            >
              {vehicles.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="logistics"
            className="shrink-0 snap-start gap-1.5 rounded-lg border-b-2 border-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Package className="size-3.5" />
            <span>Courier &amp; Freight</span>
            <Badge variant="info" className="text-[10px] px-1.5 py-0">
              {shipments.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="construction"
            className="shrink-0 snap-start gap-1.5 rounded-lg border-b-2 border-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <HardHat className="size-3.5" />
            <span>Construction &amp; BOQ</span>
            <Badge variant="warning" className="text-[10px] px-1.5 py-0">
              {sites.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="legal"
            className="shrink-0 snap-start gap-1.5 rounded-lg border-b-2 border-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Scale className="size-3.5" />
            <span>Legal Cases &amp; Trust</span>
            <Badge variant="purple" className="text-[10px] px-1.5 py-0">
              {legalCases.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TAB 1: FLEET & GARAGE                                               */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="fleet" className="space-y-6">
          {complianceAlertsCount > 0 && (
            <Alert variant="ghost-danger" icon={<ShieldAlert className="size-4" />}>
              <AlertTitle>
                Active Compliance Dispatch Lockout Alert ({complianceAlertsCount} non-compliant
                record{complianceAlertsCount === 1 ? "" : "s"})
              </AlertTitle>
              <AlertDescription>
                {overview.fleet.expiredLicenseDrivers} driver license(s) and{" "}
                {overview.fleet.nonCompliantVehicles} vehicle insurance/fitness certificate(s) are
                expired. Any dispatch booking referencing expired credentials will be hard-blocked
                with HTTP 422 COMPLIANCE_EXPIRED.
              </AlertDescription>
            </Alert>
          )}

          {/* Fleet Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-foreground">
                Fleet Registry, Compliance Lockouts &amp; Garage Workshop
              </h2>
              <p className="text-xs text-muted-foreground">
                HRMS-bound drivers with Vault-encrypted licenses, monotonic odometer TCO/km
                analytics, and garage work orders.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setDriverError(null);
                  setShowDriverModal(true);
                }}
              >
                <UserCheck className="size-3.5" /> Register Driver
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setVehicleError(null);
                  setShowVehicleModal(true);
                }}
              >
                <CarFront className="size-3.5" /> Register Vehicle
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openLogbookModalFor()}
              >
                <Gauge className="size-3.5" /> Log Odometer
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openWorkOrderModalFor()}
              >
                <Wrench className="size-3.5" /> Garage Work Order
              </Button>
              <Button type="button" size="sm" variant="primary" onClick={openDispatchModal}>
                <Route className="size-3.5" /> Dispatch Trip
              </Button>
            </div>
          </div>

          {/* Drivers & Vehicles Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Drivers Table */}
            <Card>
              <CardHeader className="p-4 border-b border-border/70">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <UserCheck className="size-4 text-primary" />
                  HRMS-Bound Drivers ({drivers.length})
                </CardTitle>
                <CardDescription className="text-xs">
                  Driver license numbers are encrypted via AES-256-GCM Credential Vault.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4">
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby="fleet-drivers-caption"
                  className="overflow-x-auto max-h-[340px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <table className="w-full text-left border-collapse text-xs">
                    <caption id="fleet-drivers-caption" className="sr-only">
                      Registered fleet drivers with license compliance status
                    </caption>
                    <thead className="sticky top-0 z-10 bg-muted/95 border-b border-border/80">
                      <tr>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                          Driver
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                          HRMS ID
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                          Vault License
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                          License Compliance
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {driversQuery.isLoading ? (
                        <tr>
                          <td colSpan={4} className="p-6 text-center text-muted-foreground">
                            <Loader2 className="size-4 animate-spin mx-auto mb-1 text-primary" />
                            Loading drivers...
                          </td>
                        </tr>
                      ) : drivers.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="p-6 text-center text-muted-foreground"><EmptyState compact title="No drivers registered yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                        </tr>
                      ) : (
                        drivers.map((drv) => {
                          const comp = getExpiryComplianceMeta(drv.licenseExpiresAt);
                          return (
                            <tr key={drv.id} className="hover:bg-muted/40 transition-colors">
                              <th scope="row" className="p-3 whitespace-nowrap">
                                <div className="font-semibold text-foreground">{drv.name}</div>
                                <div className="text-[11px] font-mono text-muted-foreground">
                                  {drv.driverCode} ({drv.driverType})
                                </div>
                              </th>
                              <td className="p-3 font-mono whitespace-nowrap">
                                <Badge variant="soft" className="text-[10px] font-mono">
                                  {drv.employeeId}
                                </Badge>
                              </td>
                              <td className="p-3 whitespace-nowrap">
                                <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                                  <Lock className="size-3 text-primary" />
                                  {drv.licenseNumberMasked}
                                </span>
                              </td>
                              <td className="p-3 whitespace-nowrap">
                                <Badge variant={comp.variant} className="text-[10px]">
                                  {comp.label}
                                </Badge>
                                <div className="text-[10px] text-muted-foreground mt-0.5">
                                  Exp {formatDate(drv.licenseExpiresAt)}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            {/* Vehicles Table */}
            <Card>
              <CardHeader className="p-4 border-b border-border/70">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <CarFront className="size-4 text-primary" />
                  Fleet Vehicles &amp; TCO/km ({vehicles.length})
                </CardTitle>
                <CardDescription className="text-xs">
                  Insurance and fitness certificates gate dispatch; click TCO / km for Decimal.js
                  cost telemetry.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4">
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby="fleet-vehicles-caption"
                  className="overflow-x-auto max-h-[340px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <table className="w-full text-left border-collapse text-xs">
                    <caption id="fleet-vehicles-caption" className="sr-only">
                      Fleet vehicles with insurance, fitness expiry, odometer, and TCO actions
                    </caption>
                    <thead className="sticky top-0 z-10 bg-muted/95 border-b border-border/80">
                      <tr>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                          Plate / Model
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                          Odometer
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                          Insurance / Fitness
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap text-right">
                          Telemetry
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {vehiclesQuery.isLoading ? (
                        <tr>
                          <td colSpan={4} className="p-6 text-center text-muted-foreground">
                            <Loader2 className="size-4 animate-spin mx-auto mb-1 text-primary" />
                            Loading vehicles...
                          </td>
                        </tr>
                      ) : vehicles.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="p-6 text-center text-muted-foreground"><EmptyState compact title="No fleet vehicles registered yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                        </tr>
                      ) : (
                        vehicles.map((veh) => {
                          const ins = getExpiryComplianceMeta(veh.insuranceExpiresAt);
                          const fit = getExpiryComplianceMeta(veh.fitnessExpiresAt);
                          return (
                            <tr key={veh.id} className="hover:bg-muted/40 transition-colors">
                              <th scope="row" className="p-3 whitespace-nowrap">
                                <div className="font-mono font-bold text-foreground">
                                  {veh.plateNumber}
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                  {veh.makeModel || veh.vehicleType} ({veh.fuelType})
                                </div>
                              </th>
                              <td className="p-3 font-mono font-semibold tabular-nums whitespace-nowrap">
                                {veh.currentOdometer.toLocaleString()} km
                              </td>
                              <td className="p-3 whitespace-nowrap space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[10px] text-muted-foreground w-7">Ins:</span>
                                  <Badge variant={ins.variant} className="text-[10px] px-1.5 py-0">
                                    {ins.label}
                                  </Badge>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[10px] text-muted-foreground w-7">Fit:</span>
                                  <Badge variant={fit.variant} className="text-[10px] px-1.5 py-0">
                                    {fit.label}
                                  </Badge>
                                </div>
                              </td>
                              <td className="p-3 whitespace-nowrap text-right">
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="soft"
                                  onClick={() => setTcoVehicle(veh)}
                                >
                                  <Gauge className="size-3" /> TCO / km
                                </Button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Trip Bookings Table */}
          <Card>
            <CardHeader className="p-4 sm:p-5 border-b border-border/70">
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <Route className="size-4 text-primary" />
                Dispatched Trip Bookings (BK-YYYY-XXXX)
              </CardTitle>
              <CardDescription className="text-xs">
                Every booking passes hard compliance lockout validation on driver license, vehicle
                insurance, and fitness certificates before issuance.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4">
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="fleet-bookings-caption"
                className="overflow-x-auto max-h-[380px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-left border-collapse text-xs">
                  <caption id="fleet-bookings-caption" className="sr-only">
                    Fleet dispatch trip bookings ledger
                  </caption>
                  <thead className="sticky top-0 z-10 bg-muted/95 border-b border-border/80">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Booking Code
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Customer &amp; Route
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Driver / Vehicle
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Trip Date
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Pricing / Balance
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {bookings.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No trip bookings dispatched yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      bookings.map((bk) => (
                        <tr key={bk.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 font-mono font-bold text-foreground whitespace-nowrap">
                            {bk.bookingCode}
                          </th>
                          <td className="p-3">
                            <div className="font-semibold text-foreground">{bk.customerName}</div>
                            <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                              <span>{bk.origin}</span>
                              <ArrowRight className="size-3 shrink-0" />
                              <span>{bk.destination}</span>
                            </div>
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <div className="font-medium text-foreground">{bk.driverName}</div>
                            <div className="text-[11px] font-mono text-muted-foreground">
                              {bk.plateNumber}
                            </div>
                          </td>
                          <td className="p-3 whitespace-nowrap">{formatDate(bk.tripDate)}</td>
                          <td className="p-3 whitespace-nowrap tabular-nums">
                            <div className="font-bold text-foreground">
                              {formatMoney(bk.totalPrice)}
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              Adv {formatMoney(bk.advancePaid)} | Rem{" "}
                              {formatMoney(bk.remainingPayment)}
                            </div>
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <Badge variant="info" className="capitalize text-[11px]">
                              {bk.status.replace(/_/g, " ")}
                            </Badge>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Garage Work Orders Table */}
          <Card>
            <CardHeader className="p-4 sm:p-5 border-b border-border/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Wrench className="size-4 text-amber-600" />
                  Garage Workshop Work Orders ({workOrders.length})
                </CardTitle>
              </div>
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => openWorkOrderModalFor()}
              >
                <Plus className="size-3.5" /> New Work Order
              </Button>
            </CardHeader>
            <CardContent className="p-4">
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="garage-work-orders-caption"
                className="overflow-x-auto max-h-[340px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-left border-collapse text-xs">
                  <caption id="garage-work-orders-caption" className="sr-only">
                    Garage workshop maintenance work orders
                  </caption>
                  <thead className="sticky top-0 z-10 bg-muted/95 border-b border-border/80">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Work Order
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Vehicle
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Mechanic HRMS ID
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Description
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Est. Cost
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Priority / Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {workOrders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-muted-foreground"><EmptyState compact title="No garage work orders logged yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      workOrders.map((wo) => (
                        <tr key={wo.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 font-mono font-bold whitespace-nowrap">
                            {wo.workOrderCode}
                          </th>
                          <td className="p-3 font-mono whitespace-nowrap">{wo.plateNumber}</td>
                          <td className="p-3 font-mono whitespace-nowrap">
                            {wo.mechanicEmployeeId || "--"}
                          </td>
                          <td className="p-3 max-w-xs truncate" title={wo.description}>
                            {wo.description}
                          </td>
                          <td className="p-3 font-bold tabular-nums whitespace-nowrap">
                            {formatMoney(wo.estimatedCost)}
                          </td>
                          <td className="p-3 whitespace-nowrap flex items-center gap-1.5">
                            <Badge variant={getPriorityVariant(wo.priority)} className="capitalize text-[10px]">
                              {wo.priority}
                            </Badge>
                            <Badge variant="outline" className="capitalize text-[10px]">
                              {wo.status.replace(/_/g, " ")}
                            </Badge>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TAB 2: COURIER & FREIGHT                                            */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="logistics" className="space-y-6">
          <Card>
            <CardHeader className="p-4 sm:p-5 border-b border-border/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Package className="size-4 text-sky-600" />
                  Courier &amp; Freight Waybills (AWB-YYYY-XXXX)
                </CardTitle>
                <CardDescription className="text-xs">
                  Exact Decimal.js volumetric (L x W x H / 5000) vs actual chargeable weight
                  pricing and monotonic milestone tracking.
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => {
                  setShipmentError(null);
                  setShowShipmentModal(true);
                }}
              >
                <Plus className="size-3.5" /> Create Shipment
              </Button>
            </CardHeader>
            <CardContent className="p-4">
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="logistics-shipments-caption"
                className="overflow-x-auto max-h-[480px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-left border-collapse text-xs">
                  <caption id="logistics-shipments-caption" className="sr-only">
                    Courier and freight waybills with chargeable weight and tracking status
                  </caption>
                  <thead className="sticky top-0 z-10 bg-muted/95 border-b border-border/80">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Waybill (AWB)
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Sender / Receiver
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Corridor
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Actual vs Volumetric
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Chargeable &amp; Freight
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Status &amp; Location
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap text-right">
                        Tracking
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {shipmentsQuery.isLoading ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-muted-foreground">
                          <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
                          Loading waybills...
                        </td>
                      </tr>
                    ) : shipments.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No shipments booked yet" description="Click Create Shipment to generate an AWB waybill." className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      shipments.map((shp) => {
                        const badge = getShipmentStatusBadge(shp.status);
                        const volWins = shp.volumetricWeightKg > shp.actualWeightKg;
                        return (
                          <tr key={shp.id} className="hover:bg-muted/40 transition-colors">
                            <th scope="row" className="p-3 font-mono font-bold text-foreground whitespace-nowrap">
                              {shp.waybillNumber}
                              <div className="text-[10px] font-normal text-muted-foreground">
                                {shp.events.length} milestone{shp.events.length === 1 ? "" : "s"}
                              </div>
                            </th>
                            <td className="p-3">
                              <div className="font-semibold text-foreground">{shp.senderName}</div>
                              <div className="text-[11px] text-muted-foreground">
                                To: {shp.receiverName}
                              </div>
                            </td>
                            <td className="p-3 whitespace-nowrap">
                              <span className="font-medium">{shp.originCity}</span>
                              <ArrowRight className="inline size-3 mx-1 text-muted-foreground" />
                              <span className="font-medium">{shp.destinationCity}</span>
                            </td>
                            <td className="p-3 whitespace-nowrap tabular-nums">
                              <div>
                                Act: <strong>{shp.actualWeightKg} kg</strong> | Vol:{" "}
                                <strong>{shp.volumetricWeightKg} kg</strong>
                              </div>
                              <div className="text-[10px] text-muted-foreground">
                                {shp.lengthCm}x{shp.widthCm}x{shp.heightCm} cm
                              </div>
                            </td>
                            <td className="p-3 whitespace-nowrap tabular-nums">
                              <div className="font-bold text-foreground">
                                {formatMoney(shp.freightCharge)}
                              </div>
                              <div className="text-[10px] text-muted-foreground">
                                {shp.chargeableWeightKg} kg ({volWins ? "Vol" : "Act"}) @{" "}
                                {formatMoney(shp.ratePerKg)}/kg
                              </div>
                            </td>
                            <td className="p-3 whitespace-nowrap">
                              <Badge variant={badge.variant} className="text-[11px]">
                                {badge.label}
                              </Badge>
                              <div className="text-[10px] text-muted-foreground mt-0.5 flex items-center gap-1">
                                <MapPin className="size-2.5" />
                                {shp.currentLocation}
                              </div>
                            </td>
                            <td className="p-3 whitespace-nowrap text-right">
                              <Button
                                type="button"
                                size="xs"
                                variant={shp.status === "delivered" ? "outline" : "soft"}
                                onClick={() => openTrackingModalFor(shp)}
                              >
                                <Navigation className="size-3" />
                                {shp.status === "delivered" ? "View Timeline" : "Append Event"}
                              </Button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TAB 3: CONSTRUCTION & BOQ                                           */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="construction" className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-foreground">
                Construction Job Sites, BOQ Utilization &amp; Safety Logs
              </h2>
              <p className="text-xs text-muted-foreground">
                Track HRMS site managers, Decimal.js Bill of Quantities against contract budgets,
                and daily safety inspections.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openProgressModalFor()}
              >
                <ClipboardCheck className="size-3.5" /> Log Progress &amp; Safety
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openBoqModalFor()}
              >
                <ExcelIcon className="size-3.5" /> Add BOQ Line Item
              </Button>
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => {
                  setSiteError(null);
                  setShowSiteModal(true);
                }}
              >
                <Plus className="size-3.5" /> Create Job Site
              </Button>
            </div>
          </div>

          {sitesQuery.isLoading ? (
            <Card className="p-10 text-center text-xs text-muted-foreground">
              <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
              Loading construction job sites...
            </Card>
          ) : sites.length === 0 ? (
            <Card className="p-10 text-center space-y-2 border-dashed">
              <HardHat className="size-8 text-muted-foreground/60 mx-auto" />
              <p className="text-sm font-semibold">No construction job sites created</p>
              <p className="text-xs text-muted-foreground">
                Create a job site anchored to an HRMS site manager to track BOQ allocations and
                safety inspections.
              </p>
            </Card>
          ) : (
            <div className="space-y-5">
              {sites.map((site) => {
                const isOverBudget = site.budgetUtilizationPercent > 100;
                const clampedUtil = Math.min(100, Math.max(0, site.budgetUtilizationPercent));
                return (
                  <Card
                    key={site.id}
                    className={isOverBudget ? "border-rose-500/40" : undefined}
                  >
                    <CardHeader className="p-4 sm:p-5 border-b border-border/70">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="soft" className="font-mono text-[10px]">
                              {site.siteCode}
                            </Badge>
                            <CardTitle className="text-base font-bold">{site.name}</CardTitle>
                            <Badge
                              variant={site.status === "completed" ? "success" : "info"}
                              className="capitalize text-[10px]"
                            >
                              {site.status.replace(/_/g, " ")}
                            </Badge>
                            {site.lastSafetyPassed === true && (
                              <Badge variant="success" className="text-[10px] gap-1">
                                <ShieldCheck className="size-3" /> Safety Passed
                              </Badge>
                            )}
                            {site.lastSafetyPassed === false && (
                              <Badge variant="destructive" className="text-[10px] gap-1">
                                <ShieldAlert className="size-3" /> Safety Flagged
                              </Badge>
                            )}
                          </div>
                          <CardDescription className="text-xs">
                            Manager HRMS ID:{" "}
                            <span className="font-mono text-foreground">
                              {site.siteManagerEmployeeId}
                            </span>
                            {site.location ? ` | ${site.location}` : ""} | Start: {site.startDate}
                          </CardDescription>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => openBoqModalFor(site)}
                          >
                            <ExcelIcon className="size-3.5" /> Add BOQ
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="soft"
                            onClick={() => openProgressModalFor(site)}
                          >
                            <ClipboardCheck className="size-3" /> Log Progress
                          </Button>
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="p-4 sm:p-5 space-y-5">
                      {/* Contract Budget vs BOQ Utilization + Completion Bars */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-foreground">
                              Contract Budget vs BOQ Utilization
                            </span>
                            <span
                              className={`font-bold tabular-nums ${
                                isOverBudget
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-foreground"
                              }`}
                            >
                              {site.budgetUtilizationPercent}%
                            </span>
                          </div>
                          <Progress
                            value={clampedUtil}
                            aria-label={`${site.name} BOQ budget utilization`}
                            className={isOverBudget ? "bg-rose-500/20 [&>div]:bg-rose-600" : undefined}
                          />
                          <div className="flex flex-wrap items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                            <span>BOQ Allocated: {formatMoney(site.totalBoqCost)}</span>
                            <span>Budget: {formatMoney(site.contractBudget)}</span>
                            <span
                              className={
                                site.remainingBudget < 0
                                  ? "font-semibold text-rose-600 dark:text-rose-400"
                                  : "font-semibold text-emerald-600 dark:text-emerald-400"
                              }
                            >
                              Remaining: {formatMoney(site.remainingBudget)}
                            </span>
                          </div>
                        </div>

                        <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-foreground">
                              Site Execution Completion
                            </span>
                            <span className="font-bold tabular-nums text-primary">
                              {site.latestPercentComplete}%
                            </span>
                          </div>
                          <Progress
                            value={Math.min(100, Math.max(0, site.latestPercentComplete))}
                            aria-label={`${site.name} execution completion`}
                          />
                          <div className="text-[11px] text-muted-foreground">
                            {site.boqItems.length} BOQ item{site.boqItems.length === 1 ? "" : "s"} |{" "}
                            {site.progressLogs.length} daily progress log
                            {site.progressLogs.length === 1 ? "" : "s"}
                          </div>
                        </div>
                      </div>

                      {/* BOQ Items & Progress Logs side-by-side */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            Bill of Quantities ({site.boqItems.length})
                          </h3>
                          <div
                            tabIndex={0}
                            role="region"
                            aria-labelledby={`boq-caption-${site.id}`}
                            className="overflow-x-auto max-h-[220px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <table className="w-full text-left border-collapse text-xs">
                              <caption id={`boq-caption-${site.id}`} className="sr-only">
                                Bill of Quantities line items for {site.name}
                              </caption>
                              <thead className="sticky top-0 z-10 bg-muted/95 border-b border-border/80">
                                <tr>
                                  <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 font-semibold whitespace-nowrap">
                                    Item
                                  </th>
                                  <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 font-semibold whitespace-nowrap">
                                    Qty x Rate
                                  </th>
                                  <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 font-semibold whitespace-nowrap text-right">
                                    Line Total
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border/70">
                                {site.boqItems.length === 0 ? (
                                  <tr>
                                    <td colSpan={3} className="p-4 text-center text-muted-foreground"><EmptyState compact title="No BOQ items added yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                                  </tr>
                                ) : (
                                  site.boqItems.map((item) => (
                                    <tr key={item.id} className="hover:bg-muted/40 transition-colors">
                                      <th scope="row" className="p-2.5 font-medium text-foreground">
                                        {item.description}
                                      </th>
                                      <td className="p-2.5 tabular-nums whitespace-nowrap text-muted-foreground">
                                        {item.quantity} {item.unit} x {formatMoney(item.unitRate)}
                                      </td>
                                      <td className="p-2.5 font-bold tabular-nums text-right whitespace-nowrap">
                                        {formatMoney(item.lineTotal)}
                                      </td>
                                    </tr>
                                  ))
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            Daily Progress &amp; Safety Inspections ({site.progressLogs.length})
                          </h3>
                          <div
                            tabIndex={0}
                            role="region"
                            aria-labelledby={`prog-caption-${site.id}`}
                            className="overflow-x-auto max-h-[220px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <table className="w-full text-left border-collapse text-xs">
                              <caption id={`prog-caption-${site.id}`} className="sr-only">
                                Daily progress and safety logs for {site.name}
                              </caption>
                              <thead className="sticky top-0 z-10 bg-muted/95 border-b border-border/80">
                                <tr>
                                  <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 font-semibold whitespace-nowrap">
                                    Logged
                                  </th>
                                  <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 font-semibold whitespace-nowrap">
                                    Progress / Safety
                                  </th>
                                  <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 font-semibold whitespace-nowrap">
                                    Notes
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border/70">
                                {site.progressLogs.length === 0 ? (
                                  <tr>
                                    <td colSpan={3} className="p-4 text-center text-muted-foreground"><EmptyState compact title="No daily site logs recorded yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                                  </tr>
                                ) : (
                                  site.progressLogs.map((pl) => (
                                    <tr key={pl.id} className="hover:bg-muted/40 transition-colors">
                                      <th scope="row" className="p-2.5 font-normal whitespace-nowrap text-muted-foreground">
                                        {formatDateTime(pl.loggedAt)}
                                      </th>
                                      <td className="p-2.5 whitespace-nowrap">
                                        <span className="font-bold tabular-nums mr-1.5">
                                          {pl.percentComplete}%
                                        </span>
                                        <Badge
                                          variant={pl.safetyPassed ? "success" : "destructive"}
                                          className="text-[10px] px-1.5 py-0"
                                        >
                                          {pl.safetyPassed ? "Safe" : "Flagged"}
                                        </Badge>
                                      </td>
                                      <td className="p-2.5 text-foreground">{pl.notes}</td>
                                    </tr>
                                  ))
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TAB 4: LEGAL CASES & TRUST                                          */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="legal" className="space-y-6">
          {/* Matters Table */}
          <Card>
            <CardHeader className="p-4 sm:p-5 border-b border-border/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Gavel className="size-4 text-purple-600" />
                  Legal Matters &amp; Client Trust Retainers (CASE-YYYY-XXXX)
                </CardTitle>
                <CardDescription className="text-xs">
                  Automated party conflict-of-interest screen across active matters (HTTP 409
                  CONFLICT_OF_INTEREST) and Decimal.js client trust retainer balance guards (HTTP
                  422 INSUFFICIENT_TRUST_BALANCE).
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => openTimeModalFor()}
                >
                  <Clock className="size-3.5" /> Log Billable Time
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setCaseError(null);
                    setShowCaseModal(true);
                  }}
                >
                  <Plus className="size-3.5" /> Open Legal Case
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-4">
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="legal-cases-caption"
                className="overflow-x-auto max-h-[420px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-left border-collapse text-xs">
                  <caption id="legal-cases-caption" className="sr-only">
                    Legal case dockets with conflict-checked parties and client trust retainer balances
                  </caption>
                  <thead className="sticky top-0 z-10 bg-muted/95 border-b border-border/80">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Case Docket
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Matter &amp; Parties
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Lead Attorney
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Rate / Billed
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Trust Balance
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Status
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap text-right">
                        Billing Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {legalCasesQuery.isLoading ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-muted-foreground">
                          <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
                          Loading legal matters...
                        </td>
                      </tr>
                    ) : legalCases.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No legal matters opened yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      legalCases.map((lc) => (
                        <tr key={lc.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 font-mono font-bold text-foreground whitespace-nowrap">
                            {lc.caseNumber}
                          </th>
                          <td className="p-3">
                            <div className="font-semibold text-foreground">{lc.title}</div>
                            <div className="text-[11px] text-muted-foreground">
                              Client: <strong className="text-foreground">{lc.clientName}</strong>{" "}
                              vs. Opposing:{" "}
                              <strong className="text-foreground">{lc.opposingParty}</strong>
                            </div>
                          </td>
                          <td className="p-3 font-mono whitespace-nowrap">
                            <Badge variant="soft" className="text-[10px] font-mono">
                              {lc.leadAttorneyEmployeeId}
                            </Badge>
                          </td>
                          <td className="p-3 whitespace-nowrap tabular-nums">
                            <div className="font-semibold text-foreground">
                              {formatMoney(lc.hourlyRate)} / hr
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {lc.totalBilledHours} hrs ({formatMoney(lc.totalBilledAmount)})
                            </div>
                          </td>
                          <td className="p-3 whitespace-nowrap tabular-nums">
                            <div
                              className={`font-bold ${
                                lc.trustBalance <= 0
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-emerald-600 dark:text-emerald-400"
                              }`}
                            >
                              {formatMoney(lc.trustBalance)}
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              Init: {formatMoney(lc.initialTrustDeposit)}
                            </div>
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <Badge
                              variant={lc.status === "open" ? "purple" : "secondary"}
                              className="capitalize text-[11px]"
                            >
                              {lc.status}
                            </Badge>
                          </td>
                          <td className="p-3 whitespace-nowrap text-right">
                            <Button
                              type="button"
                              size="xs"
                              variant="soft"
                              onClick={() => openTimeModalFor(lc)}
                            >
                              <Clock className="size-3" /> Log Time
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Billable Time Ledger */}
          <Card>
            <CardHeader className="p-4 sm:p-5 border-b border-border/70">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Landmark className="size-4 text-purple-600" />
                Billable Time &amp; Trust Deduction Ledger ({legalTimeEntries.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="legal-time-entries-caption"
                className="overflow-x-auto max-h-[340px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-left border-collapse text-xs">
                  <caption id="legal-time-entries-caption" className="sr-only">
                    Legal billable time entries and client trust deductions
                  </caption>
                  <thead className="sticky top-0 z-10 bg-muted/95 border-b border-border/80">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Case Docket
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Attorney ID
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Work Description
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Hours x Rate = Fee
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Trust Settlement
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Logged
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {legalTimeEntries.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-muted-foreground"><EmptyState compact title="No billable time entries logged yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      legalTimeEntries.map((te) => (
                        <tr key={te.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 font-mono font-bold whitespace-nowrap">
                            {te.caseNumber}
                          </th>
                          <td className="p-3 font-mono whitespace-nowrap">
                            {te.attorneyEmployeeId}
                          </td>
                          <td className="p-3 text-foreground">{te.description}</td>
                          <td className="p-3 whitespace-nowrap tabular-nums">
                            <span className="font-bold text-foreground">{formatMoney(te.fee)}</span>
                            <span className="text-[11px] text-muted-foreground ml-1">
                              ({te.hours}h x {formatMoney(te.hourlyRate)})
                            </span>
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <Badge
                              variant={te.deductedFromTrust ? "success" : "secondary"}
                              className="text-[10px]"
                            >
                              {te.deductedFromTrust ? "Deducted from Trust" : "Direct Bill"}
                            </Badge>
                            <div className="text-[10px] text-muted-foreground tabular-nums mt-0.5">
                              Trust After: {formatMoney(te.trustBalanceAfter)}
                            </div>
                          </td>
                          <td className="p-3 whitespace-nowrap text-muted-foreground">
                            {formatDateTime(te.loggedAt)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* DIALOGS (All Radix DialogContent include overscroll-contain)          */}
      {/* ═════════════════════════════════════════════════════════════════════ */}

      {/* 1. Register Fleet Driver Dialog */}
      <Dialog open={showDriverModal} onOpenChange={setShowDriverModal}>
        <DialogContent className="sm:max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <UserCheck className="size-4 text-primary" /> Register Fleet Driver
            </DialogTitle>
            <DialogDescription>
              Bind driver profile to a Master HRMS employeeId. Driver license numbers are encrypted
              at rest via AES-256-GCM Credential Vault.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => registerDriverMutation.mutate())} className="space-y-4">
            {driverError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>{driverError.code}</AlertTitle>
                <AlertDescription>{driverError.message}</AlertDescription>
              </Alert>
            )}
            <Alert variant="ghost-info" icon={<Lock className="size-4" />}>
              <AlertTitle>Credential Vault License Protection</AlertTitle>
              <AlertDescription>
                Plaintext driver license numbers are never persisted or exposed in API listings.
              </AlertDescription>
            </Alert>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="drv-emp-id">HRMS Employee ID *</Label>
                <Input
                  id="drv-emp-id"
                  name="employeeId"
                  required
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="EMP-DRV-01"
                  value={drvEmployeeId}
                  onChange={(e) => setDrvEmployeeId(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="drv-name">Full Name *</Label>
                <Input
                  id="drv-name"
                  name="name"
                  required
                  autoComplete="name"
                  placeholder="Carlos Mendez"
                  value={drvName}
                  onChange={(e) => setDrvName(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="drv-license">Driver License # (Encrypted) *</Label>
                <Input
                  id="drv-license"
                  name="licenseNumber"
                  required
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="CDL-A-882910"
                  value={drvLicenseNumber}
                  onChange={(e) => setDrvLicenseNumber(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="drv-exp">License Expiry Date *</Label>
                <Input
                  id="drv-exp"
                  name="licenseExpiresAt"
                  type="date"
                  required
                  value={drvLicenseExpiresAt}
                  onChange={(e) => setDrvLicenseExpiresAt(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="drv-type">Employment Type</Label>
                <Select value={drvType} onValueChange={(v) => setDrvType(v as DriverType)}>
                  <SelectTrigger id="drv-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="staff">Staff</SelectItem>
                    <SelectItem value="contractor">Contractor</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="drv-phone">Phone</Label>
                <Input
                  id="drv-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  placeholder="+1-555-0149"
                  value={drvPhone}
                  onChange={(e) => setDrvPhone(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowDriverModal(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={registerDriverMutation.isPending}>
                {registerDriverMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Register Driver
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 2. Register Fleet Vehicle Dialog */}
      <Dialog open={showVehicleModal} onOpenChange={setShowVehicleModal}>
        <DialogContent className="sm:max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <CarFront className="size-4 text-primary" /> Register Fleet Vehicle
            </DialogTitle>
            <DialogDescription>
              Register a fleet asset with insurance and fitness expiry dates for compliance lockout
              enforcement.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => registerVehicleMutation.mutate())} className="space-y-4">
            {vehicleError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>{vehicleError.code}</AlertTitle>
                <AlertDescription>{vehicleError.message}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="veh-plate">Plate Number *</Label>
                <Input
                  id="veh-plate"
                  name="plateNumber"
                  required
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="TRK-9042"
                  value={vehPlateNumber}
                  onChange={(e) => setVehPlateNumber(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="veh-model">Make &amp; Model</Label>
                <Input
                  id="veh-model"
                  name="makeModel"
                  placeholder="Volvo FH16"
                  value={vehMakeModel}
                  onChange={(e) => setVehMakeModel(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="veh-type">Vehicle Type *</Label>
                <Input
                  id="veh-type"
                  name="vehicleType"
                  required
                  value={vehType}
                  onChange={(e) => setVehType(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="veh-fuel">Fuel Type *</Label>
                <Input
                  id="veh-fuel"
                  name="fuelType"
                  required
                  value={vehFuelType}
                  onChange={(e) => setVehFuelType(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="veh-odo">Odometer (km) *</Label>
                <Input
                  id="veh-odo"
                  name="currentOdometer"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={vehOdometer}
                  onChange={(e) => setVehOdometer(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="veh-ins-exp">Insurance Expiry *</Label>
                <Input
                  id="veh-ins-exp"
                  name="insuranceExpiresAt"
                  type="date"
                  required
                  value={vehInsuranceExp}
                  onChange={(e) => setVehInsuranceExp(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="veh-fit-exp">Fitness Expiry *</Label>
                <Input
                  id="veh-fit-exp"
                  name="fitnessExpiresAt"
                  type="date"
                  required
                  value={vehFitnessExp}
                  onChange={(e) => setVehFitnessExp(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowVehicleModal(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={registerVehicleMutation.isPending}>
                {registerVehicleMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Register Vehicle
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 3. Dispatch Trip Booking Dialog (Surfacing HTTP 422 COMPLIANCE_EXPIRED Lockout) */}
      <Dialog open={showDispatchModal} onOpenChange={setShowDispatchModal}>
        <DialogContent className="sm:max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Route className="size-4 text-primary" /> Dispatch Trip Booking (BK-YYYY-XXXX)
            </DialogTitle>
            <DialogDescription>
              Schedule a commercial dispatch. Expired driver licenses, vehicle insurance, or fitness
              certificates trigger hard HTTP 422 COMPLIANCE_EXPIRED lockouts.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => createTripBookingMutation.mutate())} className="space-y-4">
            {dispatchError && (
              <Alert variant="ghost-danger" icon={<ShieldAlert className="size-4" />}>
                <AlertTitle>
                  {dispatchError.code === "COMPLIANCE_EXPIRED" || dispatchError.status === 422
                    ? "DISPATCH LOCKED OUT — HTTP 422 COMPLIANCE_EXPIRED"
                    : `${dispatchError.code} (HTTP ${dispatchError.status || 400})`}
                </AlertTitle>
                <AlertDescription className="space-y-1.5">
                  <p>{dispatchError.message}</p>
                  {Array.isArray(dispatchError.details?.violations) &&
                    dispatchError.details.violations.length > 0 && (
                      <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                        {dispatchError.details.violations.map((v: any, idx: number) => (
                          <li key={idx}>
                            <strong className="uppercase">{String(v.document || "document")}:</strong>{" "}
                            {String(v.reason || "")}
                          </li>
                        ))}
                      </ul>
                    )}
                </AlertDescription>
              </Alert>
            )}

            {!dispatchError && preDispatchViolations.length > 0 && (
              <Alert variant="ghost-warning" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>Compliance Lockout Warning Detected</AlertTitle>
                <AlertDescription>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                    {preDispatchViolations.map((msg, i) => (
                      <li key={i}>{msg}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="disp-driver">Driver *</Label>
                <Select value={dispDriverId} onValueChange={setDispDriverId}>
                  <SelectTrigger id="disp-driver">
                    <SelectValue placeholder="Select driver" />
                  </SelectTrigger>
                  <SelectContent>
                    {drivers.map((d) => {
                      const comp = getExpiryComplianceMeta(d.licenseExpiresAt);
                      return (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name} ({d.driverCode} — {comp.label})
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="disp-vehicle">Vehicle *</Label>
                <Select value={dispVehicleId} onValueChange={setDispVehicleId}>
                  <SelectTrigger id="disp-vehicle">
                    <SelectValue placeholder="Select vehicle" />
                  </SelectTrigger>
                  <SelectContent>
                    {vehicles.map((v) => {
                      const nonComp =
                        getExpiryComplianceMeta(v.insuranceExpiresAt).expired ||
                        getExpiryComplianceMeta(v.fitnessExpiresAt).expired;
                      return (
                        <SelectItem key={v.id} value={v.id}>
                          {v.plateNumber} — {v.vehicleType} ({nonComp ? "Expired Docs" : "Compliant"})
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="disp-customer">Customer Name *</Label>
                <Input
                  id="disp-customer"
                  name="customerName"
                  required
                  placeholder="Acme Manufacturing"
                  value={dispCustomerName}
                  onChange={(e) => setDispCustomerName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="disp-date">Trip Date *</Label>
                <Input
                  id="disp-date"
                  name="tripDate"
                  type="date"
                  required
                  value={dispTripDate}
                  onChange={(e) => setDispTripDate(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="disp-origin">Origin *</Label>
                <Input
                  id="disp-origin"
                  name="origin"
                  required
                  placeholder="Chicago Hub"
                  value={dispOrigin}
                  onChange={(e) => setDispOrigin(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="disp-dest">Destination *</Label>
                <Input
                  id="disp-dest"
                  name="destination"
                  required
                  placeholder="Detroit Plant"
                  value={dispDestination}
                  onChange={(e) => setDispDestination(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="disp-price">Total Price *</Label>
                <Input
                  id="disp-price"
                  name="totalPrice"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={dispTotalPrice}
                  onChange={(e) => setDispTotalPrice(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="disp-advance">Advance Paid</Label>
                <Input
                  id="disp-advance"
                  name="advancePaid"
                  type="number"
                  step="0.01"
                  min="0"
                  value={dispAdvancePaid}
                  onChange={(e) => setDispAdvancePaid(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowDispatchModal(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={createTripBookingMutation.isPending || !dispDriverId || !dispVehicleId}
              >
                {createTripBookingMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Dispatch Trip
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 4. Vehicle Odometer Logbook & TCO per KM Modal */}
      <Dialog open={Boolean(tcoVehicle)} onOpenChange={(open) => !open && setTcoVehicle(null)}>
        <DialogContent className="sm:max-w-2xl overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Gauge className="size-4 text-primary" />
              Odometer Logbook &amp; TCO per KM — {tcoVehicle?.plateNumber}
            </DialogTitle>
            <DialogDescription>
              Exact Decimal.js operating cost per kilometer across fuel, maintenance, and other
              expenses.
            </DialogDescription>
          </DialogHeader>

          {tcoReportQuery.isLoading ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
              Calculating Decimal.js TCO report...
            </div>
          ) : tcoReportQuery.data ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-primary/25 bg-primary/5 p-3">
                  <div className="text-[10px] uppercase font-semibold text-muted-foreground">
                    TCO per KM
                  </div>
                  <div className="text-lg font-black tabular-nums text-primary">
                    {formatMoney(tcoReportQuery.data.costPerKm)}/km
                  </div>
                </div>
                <div className="rounded-xl border border-border/80 bg-muted/20 p-3">
                  <div className="text-[10px] uppercase font-semibold text-muted-foreground">
                    Total Distance
                  </div>
                  <div className="text-lg font-bold tabular-nums">
                    {tcoReportQuery.data.totalDistanceKm.toLocaleString()} km
                  </div>
                </div>
                <div className="rounded-xl border border-border/80 bg-muted/20 p-3">
                  <div className="text-[10px] uppercase font-semibold text-muted-foreground">
                    Total Operating Cost
                  </div>
                  <div className="text-lg font-bold tabular-nums">
                    {formatMoney(tcoReportQuery.data.totalCost)}
                  </div>
                </div>
                <div className="rounded-xl border border-border/80 bg-muted/20 p-3">
                  <div className="text-[10px] uppercase font-semibold text-muted-foreground">
                    Garage Est. ({tcoReportQuery.data.garageWorkOrdersCount} WOs)
                  </div>
                  <div className="text-lg font-bold tabular-nums">
                    {formatMoney(tcoReportQuery.data.garageEstimatedCost)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs rounded-lg border border-border/70 p-3 bg-muted/10 tabular-nums">
                <div>
                  Fuel: <strong>{formatMoney(tcoReportQuery.data.totalFuelCost)}</strong>
                </div>
                <div>
                  Maintenance:{" "}
                  <strong>{formatMoney(tcoReportQuery.data.totalMaintenanceCost)}</strong>
                </div>
                <div>
                  Other: <strong>{formatMoney(tcoReportQuery.data.totalOtherExpense)}</strong>
                </div>
              </div>

              <div
                tabIndex={0}
                role="region"
                aria-labelledby="tco-logbooks-caption"
                className="overflow-x-auto max-h-[240px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-left border-collapse text-xs">
                  <caption id="tco-logbooks-caption" className="sr-only">
                    Odometer logbook entries for {tcoVehicle?.plateNumber}
                  </caption>
                  <thead className="sticky top-0 z-10 bg-muted/95 border-b border-border/80">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 font-semibold whitespace-nowrap">
                        Date
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 font-semibold whitespace-nowrap">
                        Odometer Range
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 font-semibold whitespace-nowrap">
                        Distance
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 font-semibold whitespace-nowrap text-right">
                        Entry Cost
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {(vehicleLogbooksQuery.data || []).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="p-5 text-center text-muted-foreground"><EmptyState compact title="No logbook entries recorded for this vehicle yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      (vehicleLogbooksQuery.data || []).map((entry) => (
                        <tr key={entry.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-2.5 font-normal whitespace-nowrap">
                            {formatDate(entry.tripDate)}
                          </th>
                          <td className="p-2.5 font-mono whitespace-nowrap">
                            {entry.startOdometer} -&gt; {entry.endOdometer} km
                          </td>
                          <td className="p-2.5 font-semibold tabular-nums whitespace-nowrap">
                            {entry.distanceKm} km
                          </td>
                          <td className="p-2.5 font-bold tabular-nums text-right whitespace-nowrap">
                            {formatMoney(entry.totalEntryCost)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const v = tcoVehicle;
                setTcoVehicle(null);
                if (v) openLogbookModalFor(v);
              }}
            >
              <Plus className="size-3.5" /> Record Odometer Entry
            </Button>
            <Button type="button" variant="primary" onClick={() => setTcoVehicle(null)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 5. Record Odometer Logbook Entry Dialog */}
      <Dialog open={showLogbookModal} onOpenChange={setShowLogbookModal}>
        <DialogContent className="sm:max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Gauge className="size-4 text-primary" /> Record Odometer Logbook Entry
            </DialogTitle>
            <DialogDescription>
              Strict monotonic odometer enforcement prevents regressive readings (HTTP 400
              INVALID_ODOMETER).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => recordLogbookMutation.mutate())} className="space-y-4">
            {logbookError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>{logbookError.code}</AlertTitle>
                <AlertDescription>{logbookError.message}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="log-vehicle">Vehicle *</Label>
                <Select
                  value={logVehicleId}
                  onValueChange={(id) => {
                    setLogVehicleId(id);
                    const found = vehicles.find((v) => v.id === id);
                    if (found) {
                      setLogStartOdo(String(found.currentOdometer));
                      setLogEndOdo(String(found.currentOdometer + 100));
                    }
                  }}
                >
                  <SelectTrigger id="log-vehicle">
                    <SelectValue placeholder="Select vehicle" />
                  </SelectTrigger>
                  <SelectContent>
                    {vehicles.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.plateNumber} ({v.currentOdometer} km)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="log-driver">Driver *</Label>
                <Select value={logDriverId} onValueChange={setLogDriverId}>
                  <SelectTrigger id="log-driver">
                    <SelectValue placeholder="Select driver" />
                  </SelectTrigger>
                  <SelectContent>
                    {drivers.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name} ({d.driverCode})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="log-start">Start Odometer (km) *</Label>
                <Input
                  id="log-start"
                  name="startOdometer"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={logStartOdo}
                  onChange={(e) => setLogStartOdo(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="log-end">End Odometer (km) *</Label>
                <Input
                  id="log-end"
                  name="endOdometer"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={logEndOdo}
                  onChange={(e) => setLogEndOdo(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="log-fuel">Fuel Cost</Label>
                <Input
                  id="log-fuel"
                  name="fuelCost"
                  type="number"
                  step="0.01"
                  min="0"
                  value={logFuelCost}
                  onChange={(e) => setLogFuelCost(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="log-maint">Maint. Cost</Label>
                <Input
                  id="log-maint"
                  name="maintenanceCost"
                  type="number"
                  step="0.01"
                  min="0"
                  value={logMaintCost}
                  onChange={(e) => setLogMaintCost(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="log-other">Other Exp.</Label>
                <Input
                  id="log-other"
                  name="otherExpense"
                  type="number"
                  step="0.01"
                  min="0"
                  value={logOtherExpense}
                  onChange={(e) => setLogOtherExpense(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="log-notes">Notes</Label>
              <Input
                id="log-notes"
                name="notes"
                placeholder="Highway corridor fuel stop & toll receipts"
                value={logNotes}
                onChange={(e) => setLogNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowLogbookModal(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={recordLogbookMutation.isPending || !logVehicleId || !logDriverId}
              >
                {recordLogbookMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Save Logbook Entry
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 6. Create Garage Work Order Dialog */}
      <Dialog open={showWorkOrderModal} onOpenChange={setShowWorkOrderModal}>
        <DialogContent className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Wrench className="size-4 text-amber-600" /> Create Garage Work Order
            </DialogTitle>
            <DialogDescription>
              Assign a workshop service order to a fleet vehicle and HRMS mechanic.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => createWorkOrderMutation.mutate())} className="space-y-4">
            {workOrderError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>{workOrderError.code}</AlertTitle>
                <AlertDescription>{workOrderError.message}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="wo-vehicle">Vehicle *</Label>
              <Select value={woVehicleId} onValueChange={setWoVehicleId}>
                <SelectTrigger id="wo-vehicle">
                  <SelectValue placeholder="Select vehicle" />
                </SelectTrigger>
                <SelectContent>
                  {vehicles.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.plateNumber} — {v.makeModel || v.vehicleType}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wo-desc">Service Description *</Label>
              <Textarea
                id="wo-desc"
                name="description"
                required
                rows={3}
                placeholder="Brake pad replacement & transmission fluid service"
                value={woDescription}
                onChange={(e) => setWoDescription(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="wo-cost">Est. Cost *</Label>
                <Input
                  id="wo-cost"
                  name="estimatedCost"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={woEstimatedCost}
                  onChange={(e) => setWoEstimatedCost(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wo-priority">Priority</Label>
                <Select
                  value={woPriority}
                  onValueChange={(v) => setWoPriority(v as GaragePriority)}
                >
                  <SelectTrigger id="wo-priority">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="critical">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wo-mech">Mechanic ID</Label>
                <Input
                  id="wo-mech"
                  name="mechanicEmployeeId"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="EMP-M01"
                  value={woMechanicEmpId}
                  onChange={(e) => setWoMechanicEmpId(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowWorkOrderModal(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={createWorkOrderMutation.isPending || !woVehicleId}
              >
                {createWorkOrderMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Create Work Order
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 7. Create Courier/Freight Shipment Dialog */}
      <Dialog open={showShipmentModal} onOpenChange={setShowShipmentModal}>
        <DialogContent className="sm:max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Box className="size-4 text-sky-600" /> Create Freight Shipment (AWB)
            </DialogTitle>
            <DialogDescription>
              Calculates chargeable weight as max(actual, L x W x H / 5000) via Decimal.js and
              generates a sequential AWB-YYYY-XXXX waybill.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => createShipmentMutation.mutate())} className="space-y-4">
            {shipmentError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>{shipmentError.code}</AlertTitle>
                <AlertDescription>{shipmentError.message}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="shp-sender">Sender Name *</Label>
                <Input
                  id="shp-sender"
                  name="senderName"
                  required
                  placeholder="Apex Electronics"
                  value={shpSender}
                  onChange={(e) => setShpSender(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="shp-receiver">Receiver Name *</Label>
                <Input
                  id="shp-receiver"
                  name="receiverName"
                  required
                  placeholder="Nordic Retail Warehouse"
                  value={shpReceiver}
                  onChange={(e) => setShpReceiver(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="shp-origin">Origin City *</Label>
                <Input
                  id="shp-origin"
                  name="originCity"
                  required
                  placeholder="Newark"
                  value={shpOriginCity}
                  onChange={(e) => setShpOriginCity(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="shp-dest">Destination City *</Label>
                <Input
                  id="shp-dest"
                  name="destinationCity"
                  required
                  placeholder="Austin"
                  value={shpDestCity}
                  onChange={(e) => setShpDestCity(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="shp-wt">Actual (kg) *</Label>
                <Input
                  id="shp-wt"
                  name="actualWeightKg"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={shpActualWeight}
                  onChange={(e) => setShpActualWeight(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="shp-l">L (cm) *</Label>
                <Input
                  id="shp-l"
                  name="lengthCm"
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={shpLength}
                  onChange={(e) => setShpLength(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="shp-w">W (cm) *</Label>
                <Input
                  id="shp-w"
                  name="widthCm"
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={shpWidth}
                  onChange={(e) => setShpWidth(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="shp-h">H (cm) *</Label>
                <Input
                  id="shp-h"
                  name="heightCm"
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={shpHeight}
                  onChange={(e) => setShpHeight(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="shp-rate">Rate / kg *</Label>
                <Input
                  id="shp-rate"
                  name="ratePerKg"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={shpRatePerKg}
                  onChange={(e) => setShpRatePerKg(e.target.value)}
                />
              </div>
            </div>

            <div className="rounded-lg border border-sky-500/25 bg-sky-500/5 p-3 text-xs flex flex-wrap items-center justify-between gap-2 tabular-nums">
              <div>
                Volumetric: <strong>{shipmentPreview.vol} kg</strong> | Chargeable:{" "}
                <strong className="text-sky-600 dark:text-sky-400">
                  {shipmentPreview.chargeable} kg ({shipmentPreview.governedBy})
                </strong>
              </div>
              <div className="font-bold text-foreground">
                Est. Freight: {formatMoney(shipmentPreview.charge)}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowShipmentModal(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={createShipmentMutation.isPending}>
                {createShipmentMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Generate AWB
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 8. Append Shipment Tracking Event Dialog */}
      <Dialog
        open={Boolean(trackingShipment)}
        onOpenChange={(open) => !open && setTrackingShipment(null)}
      >
        <DialogContent className="sm:max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Navigation className="size-4 text-sky-600" />
              Shipment Tracking — {trackingShipment?.waybillNumber}
            </DialogTitle>
            <DialogDescription>
              Append monotonic tracking milestones (booked -&gt; picked_up -&gt; in_transit -&gt;
              out_for_delivery -&gt; delivered).
            </DialogDescription>
          </DialogHeader>

          {trackingShipment && (
            <div className="space-y-4">
              {/* Existing Timeline */}
              <div className="rounded-lg border border-border/80 bg-muted/20 p-3 space-y-2 max-h-44 overflow-y-auto">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Milestone History ({trackingShipment.events.length})
                </p>
                {trackingShipment.events.map((ev) => {
                  const meta = getShipmentStatusBadge(ev.status);
                  return (
                    <div
                      key={ev.id}
                      className="flex items-start justify-between gap-2 text-xs border-b border-border/50 last:border-b-0 pb-1.5 last:pb-0"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <Badge variant={meta.variant} className="text-[10px] px-1.5 py-0">
                            {meta.label}
                          </Badge>
                          <span className="font-semibold text-foreground">{ev.location}</span>
                        </div>
                        {ev.note && <p className="text-[11px] text-muted-foreground">{ev.note}</p>}
                      </div>
                      <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                        {formatDateTime(ev.timestamp)}
                      </span>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={(e) => handleSubmit(e, () => appendTrackingEventMutation.mutate())}
                className="space-y-3"
              >
                {trackingError && (
                  <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                    <AlertTitle>
                      {trackingError.status === 409
                        ? `Invalid Milestone Regression (${trackingError.code})`
                        : trackingError.code}
                    </AlertTitle>
                    <AlertDescription>{trackingError.message}</AlertDescription>
                  </Alert>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="trk-status">Next Milestone Status *</Label>
                    <Select
                      value={trkStatus}
                      onValueChange={(v) => setTrkStatus(v as ShipmentStatus)}
                    >
                      <SelectTrigger id="trk-status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SHIPMENT_STATUS_STEPS.map((step) => (
                          <SelectItem key={step.value} value={step.value}>
                            {step.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="trk-loc">Hub / Scan Location *</Label>
                    <Input
                      id="trk-loc"
                      name="location"
                      required
                      placeholder="Memphis Sort Facility"
                      value={trkLocation}
                      onChange={(e) => setTrkLocation(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="trk-note">Scan Note</Label>
                  <Input
                    id="trk-note"
                    name="note"
                    placeholder="Departed air cargo terminal"
                    value={trkNote}
                    onChange={(e) => setTrkNote(e.target.value)}
                  />
                </div>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setTrackingShipment(null)}
                  >
                    Close
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={appendTrackingEventMutation.isPending}
                  >
                    {appendTrackingEventMutation.isPending && (
                      <Loader2 className="size-3.5 animate-spin" />
                    )}
                    Append Milestone
                  </Button>
                </DialogFooter>
              </form>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* 9. Create Construction Job Site Dialog */}
      <Dialog open={showSiteModal} onOpenChange={setShowSiteModal}>
        <DialogContent className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <HardHat className="size-4 text-amber-600" /> Create Construction Job Site
            </DialogTitle>
            <DialogDescription>
              Initialize a job site anchored to an HRMS site manager with a contract budget ceiling.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => createSiteMutation.mutate())} className="space-y-4">
            {siteError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>{siteError.code}</AlertTitle>
                <AlertDescription>{siteError.message}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="site-name">Job Site Name *</Label>
              <Input
                id="site-name"
                name="name"
                required
                placeholder="Metro East Data Center Phase 2"
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="site-mgr">HRMS Site Manager ID *</Label>
                <Input
                  id="site-mgr"
                  name="siteManagerEmployeeId"
                  required
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="EMP-ENG-07"
                  value={siteManagerEmpId}
                  onChange={(e) => setSiteManagerEmpId(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="site-start">Start Date *</Label>
                <Input
                  id="site-start"
                  name="startDate"
                  type="date"
                  required
                  value={siteStartDate}
                  onChange={(e) => setSiteStartDate(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="site-budget">Contract Budget *</Label>
                <Input
                  id="site-budget"
                  name="contractBudget"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={siteContractBudget}
                  onChange={(e) => setSiteContractBudget(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="site-loc">Location</Label>
                <Input
                  id="site-loc"
                  name="location"
                  placeholder="Sector 14 Industrial Park"
                  value={siteLocation}
                  onChange={(e) => setSiteLocation(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowSiteModal(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={createSiteMutation.isPending}>
                {createSiteMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Create Job Site
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 10. Add BOQ Line Item Dialog */}
      <Dialog open={showBoqModal} onOpenChange={setShowBoqModal}>
        <DialogContent className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <ExcelIcon className="size-4" /> Add BOQ Line Item
            </DialogTitle>
            <DialogDescription>
              Add a Bill of Quantities line item; recalculates Decimal.js site budget utilization.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => addBoqItemMutation.mutate())} className="space-y-4">
            {boqError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>{boqError.code}</AlertTitle>
                <AlertDescription>{boqError.message}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="boq-site">Job Site *</Label>
              <Select value={boqSiteId} onValueChange={setBoqSiteId}>
                <SelectTrigger id="boq-site">
                  <SelectValue placeholder="Select job site" />
                </SelectTrigger>
                <SelectContent>
                  {sites.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.siteCode} — {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="boq-desc">Material / Work Description *</Label>
              <Input
                id="boq-desc"
                name="description"
                required
                placeholder="Reinforced M35 Structural Concrete"
                value={boqDescription}
                onChange={(e) => setBoqDescription(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="boq-unit">Unit *</Label>
                <Input
                  id="boq-unit"
                  name="unit"
                  required
                  placeholder="m3"
                  value={boqUnit}
                  onChange={(e) => setBoqUnit(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="boq-qty">Quantity *</Label>
                <Input
                  id="boq-qty"
                  name="quantity"
                  type="number"
                  step="0.001"
                  min="0.001"
                  required
                  value={boqQuantity}
                  onChange={(e) => setBoqQuantity(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="boq-rate">Unit Rate *</Label>
                <Input
                  id="boq-rate"
                  name="unitRate"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={boqUnitRate}
                  onChange={(e) => setBoqUnitRate(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowBoqModal(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={addBoqItemMutation.isPending || !boqSiteId}
              >
                {addBoqItemMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Add BOQ Item
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 11. Log Daily Site Progress & Safety Inspection Dialog */}
      <Dialog open={showProgressModal} onOpenChange={setShowProgressModal}>
        <DialogContent className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <ClipboardCheck className="size-4 text-amber-600" /> Log Daily Progress &amp; Safety
            </DialogTitle>
            <DialogDescription>
              Record daily completion percentage and site safety compliance status.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => logProgressMutation.mutate())} className="space-y-4">
            {progressError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>{progressError.code}</AlertTitle>
                <AlertDescription>{progressError.message}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="prog-site">Job Site *</Label>
              <Select value={progSiteId} onValueChange={setProgSiteId}>
                <SelectTrigger id="prog-site">
                  <SelectValue placeholder="Select job site" />
                </SelectTrigger>
                <SelectContent>
                  {sites.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.siteCode} — {s.name} ({s.latestPercentComplete}%)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="prog-pct">Percent Complete (0-100) *</Label>
                <Input
                  id="prog-pct"
                  name="percentComplete"
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  required
                  value={progPercent}
                  onChange={(e) => setProgPercent(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prog-insp">Inspector HRMS ID</Label>
                <Input
                  id="prog-insp"
                  name="inspectorEmployeeId"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="EMP-SAFE-02"
                  value={progInspectorEmpId}
                  onChange={(e) => setProgInspectorEmpId(e.target.value)}
                />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border/80 bg-muted/20 p-3">
              <div>
                <Label htmlFor="prog-safety-switch" className="text-xs font-semibold cursor-pointer">
                  Safety Inspection Passed
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Toggle off if PPE, scaffolding, or hazard audit issues were flagged.
                </p>
              </div>
              <Switch
                id="prog-safety-switch"
                checked={progSafetyPassed}
                onCheckedChange={setProgSafetyPassed}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prog-notes">Daily Site Report Notes *</Label>
              <Textarea
                id="prog-notes"
                name="notes"
                required
                rows={3}
                placeholder="Foundation pour completed on Grid B; zero safety incidents."
                value={progNotes}
                onChange={(e) => setProgNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowProgressModal(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={logProgressMutation.isPending || !progSiteId}
              >
                {logProgressMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Save Daily Log
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 12. Open Legal Case Dialog (Surfacing HTTP 409 CONFLICT_OF_INTEREST Guard) */}
      <Dialog open={showCaseModal} onOpenChange={setShowCaseModal}>
        <DialogContent className="sm:max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Gavel className="size-4 text-purple-600" /> Open Legal Case (Conflict-Checked)
            </DialogTitle>
            <DialogDescription>
              Screens Client vs. Opposing Party against all open tenant matters. Ethical conflicts
              are blocked with HTTP 409 CONFLICT_OF_INTEREST.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => openLegalCaseMutation.mutate())} className="space-y-4">
            {caseError && (
              <Alert variant="ghost-danger" icon={<ShieldAlert className="size-4" />}>
                <AlertTitle>
                  {caseError.code === "CONFLICT_OF_INTEREST" || caseError.status === 409
                    ? "ETHICAL WALL BLOCK — HTTP 409 CONFLICT_OF_INTEREST"
                    : `${caseError.code} (HTTP ${caseError.status || 400})`}
                </AlertTitle>
                <AlertDescription className="space-y-1">
                  <p>{caseError.message}</p>
                  {caseError.details?.conflictingCaseNumber && (
                    <p className="font-mono text-[11px]">
                      Conflicting Matter: {String(caseError.details.conflictingCaseNumber)} (
                      {String(caseError.details.conflictingClient || "")} vs.{" "}
                      {String(caseError.details.conflictingOpposingParty || "")})
                    </p>
                  )}
                </AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="case-title">Matter Title *</Label>
              <Input
                id="case-title"
                name="title"
                required
                placeholder="Commercial Supply Breach Arbitration"
                value={caseTitle}
                onChange={(e) => setCaseTitle(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="case-client">Client Party *</Label>
                <Input
                  id="case-client"
                  name="clientName"
                  required
                  placeholder="Vertex Robotics Inc."
                  value={caseClientName}
                  onChange={(e) => setCaseClientName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="case-opposing">Opposing Party *</Label>
                <Input
                  id="case-opposing"
                  name="opposingParty"
                  required
                  placeholder="Helios Components LLC"
                  value={caseOpposingParty}
                  onChange={(e) => setCaseOpposingParty(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="case-attorney">Lead Attorney HRMS ID *</Label>
                <Input
                  id="case-attorney"
                  name="leadAttorneyEmployeeId"
                  required
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="EMP-LAW-01"
                  value={caseLeadAttorneyEmpId}
                  onChange={(e) => setCaseLeadAttorneyEmpId(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="case-rate">Hourly Rate *</Label>
                <Input
                  id="case-rate"
                  name="hourlyRate"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={caseHourlyRate}
                  onChange={(e) => setCaseHourlyRate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="case-trust">Initial Trust Retainer</Label>
                <Input
                  id="case-trust"
                  name="initialTrustDeposit"
                  type="number"
                  step="0.01"
                  min="0"
                  value={caseInitialTrust}
                  onChange={(e) => setCaseInitialTrust(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowCaseModal(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={openLegalCaseMutation.isPending}>
                {openLegalCaseMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Run Conflict Check &amp; Open Case
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 13. Log Billable Time Dialog (Deduct from Client Trust + HTTP 422 INSUFFICIENT_TRUST_BALANCE) */}
      <Dialog open={showTimeModal} onOpenChange={setShowTimeModal}>
        <DialogContent className="sm:max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Clock className="size-4 text-purple-600" /> Log Legal Billable Time
            </DialogTitle>
            <DialogDescription>
              Compute exact Decimal.js legal fees and optionally deduct from client trust retainer
              (guards HTTP 422 INSUFFICIENT_TRUST_BALANCE).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => logBillableTimeMutation.mutate())} className="space-y-4">
            {timeError && (
              <Alert variant="ghost-danger" icon={<ShieldAlert className="size-4" />}>
                <AlertTitle>
                  {timeError.code === "INSUFFICIENT_TRUST_BALANCE" || timeError.status === 422
                    ? "TRUST RETAINER GUARD — HTTP 422 INSUFFICIENT_TRUST_BALANCE"
                    : `${timeError.code} (HTTP ${timeError.status || 400})`}
                </AlertTitle>
                <AlertDescription>{timeError.message}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="time-case">Legal Matter *</Label>
              <Select value={timeCaseId} onValueChange={setTimeCaseId}>
                <SelectTrigger id="time-case">
                  <SelectValue placeholder="Select case docket" />
                </SelectTrigger>
                <SelectContent>
                  {legalCases.map((lc) => (
                    <SelectItem key={lc.id} value={lc.id}>
                      {lc.caseNumber} — {lc.title} (Trust: {formatMoney(lc.trustBalance)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="time-attorney">Attorney HRMS ID *</Label>
                <Input
                  id="time-attorney"
                  name="attorneyEmployeeId"
                  required
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="EMP-LAW-01"
                  value={timeAttorneyEmpId}
                  onChange={(e) => setTimeAttorneyEmpId(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="time-hours">Billable Hours *</Label>
                <Input
                  id="time-hours"
                  name="hours"
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={timeHours}
                  onChange={(e) => setTimeHours(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="time-desc">Billable Activity Description *</Label>
              <Textarea
                id="time-desc"
                name="description"
                required
                rows={3}
                placeholder="Drafting summary judgment motion and reviewing exhibit schedule"
                value={timeDescription}
                onChange={(e) => setTimeDescription(e.target.value)}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border/80 bg-muted/20 p-3">
              <div>
                <Label htmlFor="time-trust-switch" className="text-xs font-semibold cursor-pointer">
                  Deduct from Client Trust Retainer
                </Label>
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  {selectedTimeCase
                    ? `Est. Fee: ${formatMoney(estimatedTimeFee)} | Available Trust: ${formatMoney(selectedTimeCase.trustBalance)}`
                    : "Select a matter to preview trust deduction"}
                </p>
              </div>
              <Switch
                id="time-trust-switch"
                checked={timeDeductFromTrust}
                onCheckedChange={setTimeDeductFromTrust}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowTimeModal(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={logBillableTimeMutation.isPending || !timeCaseId}
              >
                {logBillableTimeMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Log Billable Time
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
