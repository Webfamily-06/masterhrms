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
  Hotel,
  BedDouble,
  Building2,
  Sparkles,
  Laptop,
  Plus,
  RefreshCw,
  ShieldCheck,
  Lock,
  TicketPercent,
  CheckCircle2,
  AlertTriangle,
  KeyRound,
  LogIn,
  LogOut,
  ClipboardCheck,
  Home,
  FileSignature,
  Wallet,
  Wrench,
  CalendarClock,
  Gift,
  CreditCard,
  Users,
  Clock,
  MapPin,
  Loader2,
  Search,
  Layers,
} from "lucide-react";
import { toast } from "sonner";

// ─── Domain Types Matching server/src/services/verticals/hospitality-property.service.ts ───

type HotelRoomStatus = "available" | "occupied" | "dirty" | "out_of_order";
type HotelCouponDiscountType = "percentage" | "fixed";
type HotelReservationStatus = "confirmed" | "checked_in" | "checked_out" | "cancelled";
type PropertyUnitStatus = "vacant" | "leased" | "maintenance";
type PropertyLeaseStatus = "active" | "terminated" | "expired";
type MaintenancePriority = "low" | "medium" | "high" | "urgent";
type MaintenanceTicketStatus = "open" | "in_progress" | "resolved";
type SpaAppointmentStatus = "scheduled" | "completed" | "cancelled";
type SpaGiftCardStatus = "active" | "redeemed" | "expired";
type CoworkingDeskType = "hot_desk" | "dedicated_desk" | "meeting_room" | "private_office";

interface HotelRoom {
  id: string;
  tenantId: string;
  roomNumber: string;
  roomType: string;
  nightlyRate: number;
  maxGuests: number;
  taxRatePercent: number;
  status: HotelRoomStatus;
  floor: string | null;
  amenities: string[];
  lastInspectedAt: string | null;
  lastInspectedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

interface HotelCoupon {
  id: string;
  tenantId: string;
  code: string;
  discountType: HotelCouponDiscountType;
  value: number;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

interface SafeHotelReservation {
  id: string;
  bookingCode: string;
  tenantId: string;
  roomId: string;
  roomNumber: string;
  roomType: string;
  guestName: string;
  guestEmail: string;
  guestIdMasked: string | null;
  hasGuestId: boolean;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  guestsCount: number;
  nightlyRate: number;
  roomSubtotal: number;
  facilityAddonCost: number;
  couponCode: string | null;
  discountAmount: number;
  taxableSubtotal: number;
  taxRatePercent: number;
  taxAmount: number;
  totalAmount: number;
  status: HotelReservationStatus;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface PropertyUnit {
  id: string;
  tenantId: string;
  propertyName: string;
  unitCode: string;
  unitType: string;
  bedrooms: number;
  areaSqft: number | null;
  monthlyRent: number;
  address: string | null;
  status: PropertyUnitStatus;
  createdAt: string;
  updatedAt: string;
}

interface PropertyLease {
  id: string;
  leaseCode: string;
  tenantId: string;
  unitId: string;
  propertyName: string;
  unitCode: string;
  tenantName: string;
  tenantEmail: string | null;
  monthlyRent: number;
  securityDeposit: number;
  startDate: string;
  endDate: string;
  totalRentPaid: number;
  status: PropertyLeaseStatus;
  createdAt: string;
  updatedAt: string;
}

interface RentPayment {
  id: string;
  receiptCode: string;
  tenantId: string;
  leaseId: string;
  unitId: string;
  amount: number;
  periodMonth: string;
  paymentMethod: string;
  reference: string | null;
  paidAt: string;
}

interface PropertyMaintenanceTicket {
  id: string;
  ticketCode: string;
  tenantId: string;
  unitId: string;
  leaseId: string | null;
  title: string;
  description: string;
  priority: MaintenancePriority;
  assignedEmployeeId: string | null;
  status: MaintenanceTicketStatus;
  createdAt: string;
  updatedAt: string;
}

interface SpaAppointment {
  id: string;
  tenantId: string;
  therapistEmployeeId: string;
  clientName: string;
  clientEmail: string | null;
  serviceName: string;
  startIso: string;
  endIso: string;
  durationMinutes: number;
  price: number;
  status: SpaAppointmentStatus;
  createdAt: string;
  updatedAt: string;
}

interface SpaGiftCardRedemption {
  id: string;
  amount: number;
  balanceAfter: number;
  appointmentId: string | null;
  note: string | null;
  redeemedAt: string;
}

interface SpaGiftCard {
  id: string;
  tenantId: string;
  code: string;
  recipientName: string;
  recipientEmail: string | null;
  initialBalance: number;
  remainingBalance: number;
  expiresAt: string;
  status: SpaGiftCardStatus;
  redemptions: SpaGiftCardRedemption[];
  createdAt: string;
  updatedAt: string;
}

interface CoworkingDesk {
  id: string;
  tenantId: string;
  deskCode: string;
  name: string;
  zone: string;
  deskType: CoworkingDeskType;
  capacity: number;
  hourlyCredits: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

interface CoworkingReservation {
  id: string;
  tenantId: string;
  deskId: string;
  deskCode: string;
  deskName: string;
  memberName: string;
  memberEmail: string | null;
  dateYmd: string;
  startTime: string;
  endTime: string;
  creditsRequired: number;
  status: "confirmed" | "cancelled";
  createdAt: string;
}

interface HospitalityPropertyOverview {
  hotel: {
    totalRooms: number;
    availableRooms: number;
    occupiedRooms: number;
    dirtyRooms: number;
    outOfOrderRooms: number;
    totalReservations: number;
    activeReservations: number;
    totalRevenue: number;
    activeCoupons: number;
  };
  property: {
    totalUnits: number;
    leasedUnits: number;
    vacantUnits: number;
    activeLeases: number;
    totalRentCollected: number;
    openMaintenanceTickets: number;
  };
  spa: {
    totalAppointments: number;
    scheduledAppointments: number;
    totalGiftCards: number;
    activeGiftCards: number;
    outstandingGiftCardBalance: number;
  };
  coworking: {
    totalDesks: number;
    totalReservations: number;
    totalCreditsBooked: number;
  };
}

interface ParsedApiError {
  status: number;
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

// ─── Safe Helpers ────────────────────────────────────────────────────────────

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

function currentMonthYm(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function getRoomStatusMeta(status: HotelRoomStatus): {
  label: string;
  badgeVariant: "success" | "info" | "warning" | "destructive";
  cardBorder: string;
  dotColor: string;
} {
  switch (status) {
    case "available":
      return {
        label: "Available",
        badgeVariant: "success",
        cardBorder: "border-emerald-500/30 bg-emerald-500/[0.03]",
        dotColor: "bg-emerald-500",
      };
    case "occupied":
      return {
        label: "Occupied",
        badgeVariant: "info",
        cardBorder: "border-sky-500/30 bg-sky-500/[0.03]",
        dotColor: "bg-sky-500",
      };
    case "dirty":
      return {
        label: "Dirty (Housekeeping)",
        badgeVariant: "warning",
        cardBorder: "border-amber-500/40 bg-amber-500/[0.05]",
        dotColor: "bg-amber-500",
      };
    case "out_of_order":
      return {
        label: "Out of Order",
        badgeVariant: "destructive",
        cardBorder: "border-rose-500/30 bg-rose-500/[0.04]",
        dotColor: "bg-rose-500",
      };
  }
}

function getReservationStatusBadge(status: HotelReservationStatus): {
  label: string;
  variant: "soft" | "info" | "success" | "secondary";
} {
  switch (status) {
    case "confirmed":
      return { label: "Confirmed", variant: "soft" };
    case "checked_in":
      return { label: "Checked In", variant: "info" };
    case "checked_out":
      return { label: "Checked Out", variant: "success" };
    case "cancelled":
      return { label: "Cancelled", variant: "secondary" };
  }
}

function getDeskTypeLabel(type: CoworkingDeskType): string {
  switch (type) {
    case "hot_desk":
      return "Hot Desk";
    case "dedicated_desk":
      return "Dedicated Desk";
    case "meeting_room":
      return "Meeting Room";
    case "private_office":
      return "Private Office";
  }
}

function getMaintenancePriorityVariant(
  priority: MaintenancePriority
): "secondary" | "info" | "warning" | "destructive" {
  switch (priority) {
    case "low":
      return "secondary";
    case "medium":
      return "info";
    case "high":
      return "warning";
    case "urgent":
      return "destructive";
  }
}

const DEFAULT_OVERVIEW: HospitalityPropertyOverview = {
  hotel: {
    totalRooms: 0,
    availableRooms: 0,
    occupiedRooms: 0,
    dirtyRooms: 0,
    outOfOrderRooms: 0,
    totalReservations: 0,
    activeReservations: 0,
    totalRevenue: 0,
    activeCoupons: 0,
  },
  property: {
    totalUnits: 0,
    leasedUnits: 0,
    vacantUnits: 0,
    activeLeases: 0,
    totalRentCollected: 0,
    openMaintenanceTickets: 0,
  },
  spa: {
    totalAppointments: 0,
    scheduledAppointments: 0,
    totalGiftCards: 0,
    activeGiftCards: 0,
    outstandingGiftCardBalance: 0,
  },
  coworking: {
    totalDesks: 0,
    totalReservations: 0,
    totalCreditsBooked: 0,
  },
};

export default function HospitalityVerticalPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState("hotel");

  // ─── Hotel Filters & Modal State ───────────────────────────────────────────
  const [roomStatusFilter, setRoomStatusFilter] = useState<"all" | HotelRoomStatus>("all");
  const [roomSearch, setRoomSearch] = useState("");
  const [lastHousekeepingNotice, setLastHousekeepingNotice] = useState<string | null>(null);

  const [showRegisterRoomModal, setShowRegisterRoomModal] = useState(false);
  const [roomFormError, setRoomFormError] = useState<ParsedApiError | null>(null);
  const [roomNumber, setRoomNumber] = useState("");
  const [roomType, setRoomType] = useState("Deluxe Suite");
  const [nightlyRate, setNightlyRate] = useState("180.00");
  const [maxGuests, setMaxGuests] = useState("2");
  const [taxRatePercent, setTaxRatePercent] = useState("12");
  const [roomFloor, setRoomFloor] = useState("3");
  const [roomAmenitiesText, setRoomAmenitiesText] = useState("Wi-Fi, Balcony, King Bed");
  const [roomInitialStatus, setRoomInitialStatus] = useState<HotelRoomStatus>("available");

  const [showCreateCouponModal, setShowCreateCouponModal] = useState(false);
  const [couponFormError, setCouponFormError] = useState<ParsedApiError | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [couponDiscountType, setCouponDiscountType] =
    useState<HotelCouponDiscountType>("percentage");
  const [couponValue, setCouponValue] = useState("15");
  const [couponMaxUses, setCouponMaxUses] = useState("50");
  const [couponExpiresAt, setCouponExpiresAt] = useState(() => todayYmd(90));

  const [showBookRoomModal, setShowBookRoomModal] = useState(false);
  const [bookFormError, setBookFormError] = useState<ParsedApiError | null>(null);
  const [bookRoomId, setBookRoomId] = useState("");
  const [bookGuestName, setBookGuestName] = useState("");
  const [bookGuestEmail, setBookGuestEmail] = useState("");
  const [bookGuestIdNumber, setBookGuestIdNumber] = useState("");
  const [bookCheckInDate, setBookCheckInDate] = useState(() => todayYmd(0));
  const [bookCheckOutDate, setBookCheckOutDate] = useState(() => todayYmd(2));
  const [bookGuestsCount, setBookGuestsCount] = useState("1");
  const [bookFacilityAddonCost, setBookFacilityAddonCost] = useState("0");
  const [bookCouponCode, setBookCouponCode] = useState("");

  // ─── Property & Leases Modal State ─────────────────────────────────────────
  const [showRegisterUnitModal, setShowRegisterUnitModal] = useState(false);
  const [unitFormError, setUnitFormError] = useState<ParsedApiError | null>(null);
  const [unitPropertyName, setUnitPropertyName] = useState("");
  const [unitCode, setUnitCode] = useState("");
  const [unitType, setUnitType] = useState("residential");
  const [unitBedrooms, setUnitBedrooms] = useState("2");
  const [unitAreaSqft, setUnitAreaSqft] = useState("1150");
  const [unitMonthlyRent, setUnitMonthlyRent] = useState("2200.00");
  const [unitAddress, setUnitAddress] = useState("");

  const [showCreateLeaseModal, setShowCreateLeaseModal] = useState(false);
  const [leaseFormError, setLeaseFormError] = useState<ParsedApiError | null>(null);
  const [leaseUnitId, setLeaseUnitId] = useState("");
  const [leaseTenantName, setLeaseTenantName] = useState("");
  const [leaseTenantEmail, setLeaseTenantEmail] = useState("");
  const [leaseMonthlyRent, setLeaseMonthlyRent] = useState("2200.00");
  const [leaseSecurityDeposit, setLeaseSecurityDeposit] = useState("4400.00");
  const [leaseStartDate, setLeaseStartDate] = useState(() => todayYmd(0));
  const [leaseEndDate, setLeaseEndDate] = useState(() => todayYmd(365));

  const [showRentPaymentModal, setShowRentPaymentModal] = useState(false);
  const [rentFormError, setRentFormError] = useState<ParsedApiError | null>(null);
  const [rentLeaseId, setRentLeaseId] = useState("");
  const [rentAmount, setRentAmount] = useState("");
  const [rentPeriodMonth, setRentPeriodMonth] = useState(() => currentMonthYm());
  const [rentPaymentMethod, setRentPaymentMethod] = useState("bank_transfer");
  const [rentReference, setRentReference] = useState("");

  const [showMaintenanceModal, setShowMaintenanceModal] = useState(false);
  const [maintFormError, setMaintFormError] = useState<ParsedApiError | null>(null);
  const [maintUnitId, setMaintUnitId] = useState("");
  const [maintTitle, setMaintTitle] = useState("");
  const [maintDescription, setMaintDescription] = useState("");
  const [maintPriority, setMaintPriority] = useState<MaintenancePriority>("medium");
  const [maintAssignedEmpId, setMaintAssignedEmpId] = useState("");

  // ─── Beauty Spa & Gift Cards Modal State ───────────────────────────────────
  const [showBookSpaModal, setShowBookSpaModal] = useState(false);
  const [spaFormError, setSpaFormError] = useState<ParsedApiError | null>(null);
  const [spaTherapistId, setSpaTherapistId] = useState("");
  const [spaClientName, setSpaClientName] = useState("");
  const [spaClientEmail, setSpaClientEmail] = useState("");
  const [spaServiceName, setSpaServiceName] = useState("Aromatherapy Deep Tissue Massage");
  const [spaStartLocal, setSpaStartLocal] = useState(() => `${todayYmd(0)}T10:00`);
  const [spaDurationMinutes, setSpaDurationMinutes] = useState("60");
  const [spaPrice, setSpaPrice] = useState("95.00");

  const [showIssueGiftCardModal, setShowIssueGiftCardModal] = useState(false);
  const [issueGcError, setIssueGcError] = useState<ParsedApiError | null>(null);
  const [gcRecipientName, setGcRecipientName] = useState("");
  const [gcRecipientEmail, setGcRecipientEmail] = useState("");
  const [gcInitialBalance, setGcInitialBalance] = useState("150.00");
  const [gcExpiresAt, setGcExpiresAt] = useState(() => todayYmd(180));
  const [gcCustomCode, setGcCustomCode] = useState("");

  const [showRedeemGiftCardModal, setShowRedeemGiftCardModal] = useState(false);
  const [redeemGcError, setRedeemGcError] = useState<ParsedApiError | null>(null);
  const [redeemGcSuccess, setRedeemGcSuccess] = useState<{
    code: string;
    redeemedAmount: number;
    remainingBalance: number;
  } | null>(null);
  const [redeemCode, setRedeemCode] = useState("");
  const [redeemAmount, setRedeemAmount] = useState("50.00");
  const [redeemAppointmentId, setRedeemAppointmentId] = useState("");
  const [redeemNote, setRedeemNote] = useState("");

  // ─── Coworking Modal State ─────────────────────────────────────────────────
  const [showRegisterDeskModal, setShowRegisterDeskModal] = useState(false);
  const [deskFormError, setDeskFormError] = useState<ParsedApiError | null>(null);
  const [deskCode, setDeskCode] = useState("");
  const [deskName, setDeskName] = useState("");
  const [deskZone, setDeskZone] = useState("Main Floor");
  const [deskType, setDeskType] = useState<CoworkingDeskType>("hot_desk");
  const [deskCapacity, setDeskCapacity] = useState("1");
  const [deskHourlyCredits, setDeskHourlyCredits] = useState("2");

  const [showReserveDeskModal, setShowReserveDeskModal] = useState(false);
  const [reserveDeskError, setReserveDeskError] = useState<ParsedApiError | null>(null);
  const [reserveDeskId, setReserveDeskId] = useState("");
  const [reserveMemberName, setReserveMemberName] = useState("");
  const [reserveMemberEmail, setReserveMemberEmail] = useState("");
  const [reserveDateYmd, setReserveDateYmd] = useState(() => todayYmd(0));
  const [reserveStartTime, setReserveStartTime] = useState("09:00");
  const [reserveEndTime, setReserveEndTime] = useState("11:00");
  const [reserveCreditsRequired, setReserveCreditsRequired] = useState("4");

  // ─── Queries (100% Live Backend Contracts) ─────────────────────────────────
  const overviewQuery = useQuery({
    queryKey: ["verticals-hospitality-overview"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/hospitality/overview");
      const raw = res?.data || res || {};
      return {
        hotel: { ...DEFAULT_OVERVIEW.hotel, ...(raw?.hotel || {}) },
        property: { ...DEFAULT_OVERVIEW.property, ...(raw?.property || {}) },
        spa: { ...DEFAULT_OVERVIEW.spa, ...(raw?.spa || {}) },
        coworking: { ...DEFAULT_OVERVIEW.coworking, ...(raw?.coworking || {}) },
      } as HospitalityPropertyOverview;
    },
  });

  const roomsQuery = useQuery({
    queryKey: ["verticals-hospitality-rooms"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/hospitality/rooms");
      return unwrapList<HotelRoom>(res, "rooms");
    },
  });

  const couponsQuery = useQuery({
    queryKey: ["verticals-hospitality-coupons"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/hospitality/coupons");
      return unwrapList<HotelCoupon>(res, "coupons");
    },
  });

  const reservationsQuery = useQuery({
    queryKey: ["verticals-hospitality-reservations"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/hospitality/reservations");
      return unwrapList<SafeHotelReservation>(res, "reservations");
    },
  });

  const unitsQuery = useQuery({
    queryKey: ["verticals-property-units"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/property/units");
      return unwrapList<PropertyUnit>(res, "units");
    },
  });

  const leasesQuery = useQuery({
    queryKey: ["verticals-property-leases"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/property/leases");
      return unwrapList<PropertyLease>(res, "leases");
    },
  });

  const rentPaymentsQuery = useQuery({
    queryKey: ["verticals-property-rent-payments"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/property/rent-payments");
      return unwrapList<RentPayment>(res, "payments");
    },
  });

  const ticketsQuery = useQuery({
    queryKey: ["verticals-property-tickets"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/property/maintenance-tickets");
      return unwrapList<PropertyMaintenanceTicket>(res, "tickets");
    },
  });

  const spaAppointmentsQuery = useQuery({
    queryKey: ["verticals-spa-appointments"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/spa/appointments");
      return unwrapList<SpaAppointment>(res, "appointments");
    },
  });

  const giftCardsQuery = useQuery({
    queryKey: ["verticals-spa-gift-cards"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/spa/gift-cards");
      return unwrapList<SpaGiftCard>(res, "giftCards");
    },
  });

  const desksQuery = useQuery({
    queryKey: ["verticals-coworking-desks"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/coworking/desks");
      return unwrapList<CoworkingDesk>(res, "desks");
    },
  });

  const deskReservationsQuery = useQuery({
    queryKey: ["verticals-coworking-reservations"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/operations/coworking/reservations");
      return unwrapList<CoworkingReservation>(res, "reservations");
    },
  });

  const overview = overviewQuery.data || DEFAULT_OVERVIEW;
  const rooms = roomsQuery.data || [];
  const coupons = couponsQuery.data || [];
  const reservations = reservationsQuery.data || [];
  const units = unitsQuery.data || [];
  const leases = leasesQuery.data || [];
  const rentPayments = rentPaymentsQuery.data || [];
  const tickets = ticketsQuery.data || [];
  const spaAppointments = spaAppointmentsQuery.data || [];
  const giftCards = giftCardsQuery.data || [];
  const desks = desksQuery.data || [];
  const deskReservations = deskReservationsQuery.data || [];

  const invalidateAll7C = () => {
    qc.invalidateQueries({ queryKey: ["verticals-hospitality-overview"] });
    qc.invalidateQueries({ queryKey: ["verticals-hospitality-rooms"] });
    qc.invalidateQueries({ queryKey: ["verticals-hospitality-coupons"] });
    qc.invalidateQueries({ queryKey: ["verticals-hospitality-reservations"] });
    qc.invalidateQueries({ queryKey: ["verticals-property-units"] });
    qc.invalidateQueries({ queryKey: ["verticals-property-leases"] });
    qc.invalidateQueries({ queryKey: ["verticals-property-rent-payments"] });
    qc.invalidateQueries({ queryKey: ["verticals-property-tickets"] });
    qc.invalidateQueries({ queryKey: ["verticals-spa-appointments"] });
    qc.invalidateQueries({ queryKey: ["verticals-spa-gift-cards"] });
    qc.invalidateQueries({ queryKey: ["verticals-coworking-desks"] });
    qc.invalidateQueries({ queryKey: ["verticals-coworking-reservations"] });
  };

  // ─── Mutations ─────────────────────────────────────────────────────────────

  const registerRoomMutation = useMutation({
    mutationFn: async () => {
      const amenities = roomAmenitiesText
        .split(",")
        .map((a) => a.trim())
        .filter(Boolean);
      const res = await api.post<any>("/verticals/operations/hospitality/rooms", {
        roomNumber: roomNumber.trim(),
        roomType: roomType.trim(),
        nightlyRate: nightlyRate.trim(),
        maxGuests: Number(maxGuests),
        taxRatePercent: taxRatePercent.trim() || "0",
        status: roomInitialStatus,
        floor: roomFloor.trim() || null,
        amenities,
      });
      return (res?.room || res?.data || res) as HotelRoom;
    },
    onSuccess: (room) => {
      setRoomFormError(null);
      setShowRegisterRoomModal(false);
      setRoomNumber("");
      toast.success(`Hotel room ${room.roomNumber} registered.`);
      invalidateAll7C();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to register hotel room.");
      setRoomFormError(parsed);
      toast.error(parsed.message);
    },
  });

  const createCouponMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/hospitality/coupons", {
        code: couponCode.trim().toUpperCase(),
        discountType: couponDiscountType,
        value: couponValue.trim(),
        maxUses: Number(couponMaxUses),
        expiresAt: couponExpiresAt,
        active: true,
      });
      return (res?.coupon || res?.data || res) as HotelCoupon;
    },
    onSuccess: (coupon) => {
      setCouponFormError(null);
      setShowCreateCouponModal(false);
      setCouponCode("");
      toast.success(`Coupon ${coupon.code} created.`);
      invalidateAll7C();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to create hotel coupon.");
      setCouponFormError(parsed);
      toast.error(parsed.message);
    },
  });

  const bookRoomMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/hospitality/reservations", {
        roomId: bookRoomId,
        guestName: bookGuestName.trim(),
        guestEmail: bookGuestEmail.trim(),
        guestIdNumber: bookGuestIdNumber.trim() || null,
        checkInDate: bookCheckInDate,
        checkOutDate: bookCheckOutDate,
        guestsCount: Number(bookGuestsCount) || 1,
        facilityAddonCost: bookFacilityAddonCost.trim() || "0",
        couponCode: bookCouponCode.trim() || null,
      });
      return (res?.reservation || res?.data || res) as SafeHotelReservation;
    },
    onSuccess: (resv) => {
      setBookFormError(null);
      setShowBookRoomModal(false);
      setBookGuestName("");
      setBookGuestEmail("");
      setBookGuestIdNumber("");
      setBookCouponCode("");
      setBookFacilityAddonCost("0");
      toast.success(
        `Reservation ${resv.bookingCode} confirmed for Room ${resv.roomNumber} (${formatMoney(resv.totalAmount)}).`
      );
      invalidateAll7C();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to create hotel reservation.");
      setBookFormError(parsed);
      toast.error(parsed.message);
    },
  });

  const checkInMutation = useMutation({
    mutationFn: async (reservationId: string) => {
      const res = await api.post<any>(
        `/verticals/operations/hospitality/reservations/${reservationId}/check-in`
      );
      return res?.data || res || {};
    },
    onSuccess: (data) => {
      const code = data?.reservation?.bookingCode || "Reservation";
      const roomNum = data?.room?.roomNumber || "";
      setLastHousekeepingNotice(
        `${code} checked in. Room ${roomNum} status transitioned from Available to Occupied.`
      );
      toast.success(`${code} checked in; Room ${roomNum} is now Occupied.`);
      invalidateAll7C();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to check in guest.");
      toast.error(parsed.message);
    },
  });

  const checkOutMutation = useMutation({
    mutationFn: async (reservationId: string) => {
      const res = await api.post<any>(
        `/verticals/operations/hospitality/reservations/${reservationId}/check-out`
      );
      return res?.data || res || {};
    },
    onSuccess: (data) => {
      const code = data?.reservation?.bookingCode || "Reservation";
      const roomNum = data?.room?.roomNumber || "";
      setLastHousekeepingNotice(
        `${code} checked out. Room ${roomNum} automatically transitioned to Dirty for housekeeping inspection.`
      );
      toast.warning(`Checked out ${code}. Room ${roomNum} auto-marked Dirty for housekeeping.`);
      invalidateAll7C();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to check out guest.");
      toast.error(parsed.message);
    },
  });

  const inspectRoomMutation = useMutation({
    mutationFn: async (roomId: string) => {
      const res = await api.post<any>(
        `/verticals/operations/hospitality/rooms/${roomId}/inspect`,
        {}
      );
      return (res?.room || res?.data || res) as HotelRoom;
    },
    onSuccess: (room) => {
      setLastHousekeepingNotice(
        `Room ${room.roomNumber} passed housekeeping inspection and is now Available for check-in.`
      );
      toast.success(`Room ${room.roomNumber} marked Inspected and Available.`);
      invalidateAll7C();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to mark room inspected.");
      toast.error(parsed.message);
    },
  });

  const registerUnitMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/property/units", {
        propertyName: unitPropertyName.trim(),
        unitCode: unitCode.trim(),
        unitType: unitType.trim() || "residential",
        bedrooms: Number(unitBedrooms) || 0,
        areaSqft: unitAreaSqft.trim() ? Number(unitAreaSqft) : null,
        monthlyRent: unitMonthlyRent.trim(),
        address: unitAddress.trim() || null,
      });
      return (res?.unit || res?.data || res) as PropertyUnit;
    },
    onSuccess: (unit) => {
      setUnitFormError(null);
      setShowRegisterUnitModal(false);
      setUnitPropertyName("");
      setUnitCode("");
      setUnitAddress("");
      toast.success(`Property unit ${unit.propertyName} / ${unit.unitCode} registered.`);
      invalidateAll7C();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to register property unit.");
      setUnitFormError(parsed);
      toast.error(parsed.message);
    },
  });

  const createLeaseMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/property/leases", {
        unitId: leaseUnitId,
        tenantName: leaseTenantName.trim(),
        tenantEmail: leaseTenantEmail.trim() || null,
        monthlyRent: leaseMonthlyRent.trim(),
        securityDeposit: leaseSecurityDeposit.trim(),
        startDate: leaseStartDate,
        endDate: leaseEndDate,
      });
      return (res?.lease || res?.data || res) as PropertyLease;
    },
    onSuccess: (lease) => {
      setLeaseFormError(null);
      setShowCreateLeaseModal(false);
      setLeaseTenantName("");
      setLeaseTenantEmail("");
      toast.success(`Lease ${lease.leaseCode} activated for unit ${lease.unitCode}.`);
      invalidateAll7C();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to create property lease.");
      setLeaseFormError(parsed);
      toast.error(parsed.message);
    },
  });

  const recordRentMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/property/rent-payments", {
        leaseId: rentLeaseId,
        amount: rentAmount.trim(),
        periodMonth: rentPeriodMonth.trim(),
        paymentMethod: rentPaymentMethod,
        reference: rentReference.trim() || null,
      });
      return res?.data || res || {};
    },
    onSuccess: (data) => {
      setRentFormError(null);
      setShowRentPaymentModal(false);
      setRentReference("");
      toast.success(`Rent receipt ${data?.payment?.receiptCode || ""} recorded.`);
      invalidateAll7C();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to record rent payment.");
      setRentFormError(parsed);
      toast.error(parsed.message);
    },
  });

  const createMaintenanceMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/property/maintenance-tickets", {
        unitId: maintUnitId,
        title: maintTitle.trim(),
        description: maintDescription.trim(),
        priority: maintPriority,
        assignedEmployeeId: maintAssignedEmpId.trim() || null,
      });
      return (res?.ticket || res?.data || res) as PropertyMaintenanceTicket;
    },
    onSuccess: (ticket) => {
      setMaintFormError(null);
      setShowMaintenanceModal(false);
      setMaintTitle("");
      setMaintDescription("");
      setMaintAssignedEmpId("");
      toast.success(`Maintenance ticket ${ticket.ticketCode} opened.`);
      invalidateAll7C();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to create maintenance ticket.");
      setMaintFormError(parsed);
      toast.error(parsed.message);
    },
  });

  const bookSpaMutation = useMutation({
    mutationFn: async () => {
      const parsedDate = new Date(spaStartLocal);
      const startIso = Number.isNaN(parsedDate.getTime())
        ? spaStartLocal
        : parsedDate.toISOString();
      const res = await api.post<any>("/verticals/operations/spa/appointments", {
        therapistEmployeeId: spaTherapistId.trim(),
        clientName: spaClientName.trim(),
        clientEmail: spaClientEmail.trim() || null,
        serviceName: spaServiceName.trim(),
        startIso,
        durationMinutes: Number(spaDurationMinutes),
        price: spaPrice.trim(),
      });
      return (res?.appointment || res?.data || res) as SpaAppointment;
    },
    onSuccess: (appt) => {
      setSpaFormError(null);
      setShowBookSpaModal(false);
      setSpaClientName("");
      setSpaClientEmail("");
      toast.success(`Spa appointment booked with therapist ${appt.therapistEmployeeId}.`);
      invalidateAll7C();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to book spa appointment.");
      setSpaFormError(parsed);
      toast.error(parsed.message);
    },
  });

  const issueGiftCardMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/spa/gift-cards", {
        recipientName: gcRecipientName.trim(),
        recipientEmail: gcRecipientEmail.trim() || null,
        initialBalance: gcInitialBalance.trim(),
        expiresAt: gcExpiresAt,
        code: gcCustomCode.trim() ? gcCustomCode.trim().toUpperCase() : null,
      });
      return (res?.giftCard || res?.data || res) as SpaGiftCard;
    },
    onSuccess: (card) => {
      setIssueGcError(null);
      setShowIssueGiftCardModal(false);
      setGcRecipientName("");
      setGcRecipientEmail("");
      setGcCustomCode("");
      toast.success(`Gift Card ${card.code} issued (${formatMoney(card.initialBalance)}).`);
      invalidateAll7C();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to issue spa gift card.");
      setIssueGcError(parsed);
      toast.error(parsed.message);
    },
  });

  const redeemGiftCardMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/spa/gift-cards/redeem", {
        code: redeemCode.trim().toUpperCase(),
        amount: redeemAmount.trim(),
        appointmentId: redeemAppointmentId.trim() || null,
        note: redeemNote.trim() || null,
      });
      const raw = res?.data || res || {};
      return {
        code: raw?.giftCard?.code || redeemCode.trim().toUpperCase(),
        redeemedAmount: Number(raw?.redeemedAmount ?? redeemAmount),
        remainingBalance: Number(raw?.remainingBalance ?? raw?.giftCard?.remainingBalance ?? 0),
      };
    },
    onSuccess: (result) => {
      setRedeemGcError(null);
      setRedeemGcSuccess(result);
      setRedeemNote("");
      toast.success(
        `Redeemed ${formatMoney(result.redeemedAmount)} from ${result.code}. Remaining balance: ${formatMoney(result.remainingBalance)}.`
      );
      invalidateAll7C();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to redeem gift card.");
      setRedeemGcSuccess(null);
      setRedeemGcError(parsed);
      toast.error(parsed.message);
    },
  });

  const registerDeskMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/coworking/desks", {
        deskCode: deskCode.trim().toUpperCase(),
        name: deskName.trim(),
        zone: deskZone.trim() || "Main Floor",
        deskType,
        capacity: Number(deskCapacity) || 1,
        hourlyCredits: deskHourlyCredits.trim() || "1",
      });
      return (res?.desk || res?.data || res) as CoworkingDesk;
    },
    onSuccess: (desk) => {
      setDeskFormError(null);
      setShowRegisterDeskModal(false);
      setDeskCode("");
      setDeskName("");
      toast.success(`Coworking space ${desk.deskCode} (${desk.name}) registered.`);
      invalidateAll7C();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to register coworking desk.");
      setDeskFormError(parsed);
      toast.error(parsed.message);
    },
  });

  const reserveDeskMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<any>("/verticals/operations/coworking/reservations", {
        deskId: reserveDeskId,
        memberName: reserveMemberName.trim(),
        memberEmail: reserveMemberEmail.trim() || null,
        dateYmd: reserveDateYmd,
        startTime: reserveStartTime,
        endTime: reserveEndTime,
        creditsRequired: reserveCreditsRequired.trim() || "0",
      });
      return (res?.reservation || res?.data || res) as CoworkingReservation;
    },
    onSuccess: (resv) => {
      setReserveDeskError(null);
      setShowReserveDeskModal(false);
      setReserveMemberName("");
      setReserveMemberEmail("");
      toast.success(
        `Reserved ${resv.deskCode} on ${resv.dateYmd} (${resv.startTime} - ${resv.endTime}).`
      );
      invalidateAll7C();
    },
    onError: (err) => {
      const parsed = parseApiError(err, "Failed to reserve coworking desk slot.");
      setReserveDeskError(parsed);
      toast.error(parsed.message);
    },
  });

  // ─── Derived State ─────────────────────────────────────────────────────────

  const filteredRooms = useMemo(() => {
    return rooms.filter((r) => {
      if (roomStatusFilter !== "all" && r.status !== roomStatusFilter) return false;
      if (roomSearch.trim()) {
        const q = roomSearch.trim().toLowerCase();
        return (
          r.roomNumber.toLowerCase().includes(q) ||
          r.roomType.toLowerCase().includes(q) ||
          (r.floor || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [rooms, roomStatusFilter, roomSearch]);

  const selectedBookRoom = useMemo(
    () => rooms.find((r) => r.id === bookRoomId) || null,
    [rooms, bookRoomId]
  );

  const unitById = useMemo(() => {
    const map = new Map<string, PropertyUnit>();
    units.forEach((u) => map.set(u.id, u));
    return map;
  }, [units]);

  const leaseById = useMemo(() => {
    const map = new Map<string, PropertyLease>();
    leases.forEach((l) => map.set(l.id, l));
    return map;
  }, [leases]);

  const openBookRoomModalFor = (room?: HotelRoom) => {
    setBookFormError(null);
    if (room) {
      setBookRoomId(room.id);
    } else if (!bookRoomId && rooms.length > 0) {
      const firstBookable = rooms.find((r) => r.status !== "out_of_order") || rooms[0];
      setBookRoomId(firstBookable.id);
    }
    setShowBookRoomModal(true);
  };

  const openCreateLeaseModalFor = (unit?: PropertyUnit) => {
    setLeaseFormError(null);
    if (unit) {
      setLeaseUnitId(unit.id);
      setLeaseMonthlyRent(String(unit.monthlyRent));
      setLeaseSecurityDeposit(String(unit.monthlyRent * 2));
    } else if (!leaseUnitId && units.length > 0) {
      setLeaseUnitId(units[0].id);
      setLeaseMonthlyRent(String(units[0].monthlyRent));
    }
    setShowCreateLeaseModal(true);
  };

  const openRentPaymentModalFor = (lease?: PropertyLease) => {
    setRentFormError(null);
    if (lease) {
      setRentLeaseId(lease.id);
      setRentAmount(String(lease.monthlyRent));
    } else if (!rentLeaseId && leases.length > 0) {
      setRentLeaseId(leases[0].id);
      setRentAmount(String(leases[0].monthlyRent));
    }
    setShowRentPaymentModal(true);
  };

  const openRedeemGiftCardFor = (card?: SpaGiftCard) => {
    setRedeemGcError(null);
    setRedeemGcSuccess(null);
    if (card) {
      setRedeemCode(card.code);
      setRedeemAmount(String(Math.min(card.remainingBalance, 50) || card.remainingBalance));
    }
    setShowRedeemGiftCardModal(true);
  };

  const openReserveDeskFor = (desk?: CoworkingDesk) => {
    setReserveDeskError(null);
    if (desk) {
      setReserveDeskId(desk.id);
      setReserveCreditsRequired(String(desk.hourlyCredits * 2));
    } else if (!reserveDeskId && desks.length > 0) {
      setReserveDeskId(desks[0].id);
      setReserveCreditsRequired(String(desks[0].hourlyCredits * 2));
    }
    setShowReserveDeskModal(true);
  };

  const handleSubmit = (e: FormEvent, fn: () => void) => {
    e.preventDefault();
    fn();
  };

  const handleRefreshAll = () => {
    invalidateAll7C();
    toast.info("Refreshing Hospitality, Property, Spa & Coworking data...");
  };

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Hospitality, Property & Wellness Suite"
        description="Unified 7C operations console for Hotel PMS & housekeeping transitions, Property leasing with overlap guards, HRMS-bound Beauty Spa & Gift Card ledgers, and Coworking slot management."
        icon={Hotel}
        badge={
          <Badge variant="soft" className="text-[11px] font-mono">
            7C Operations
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
                setRoomFormError(null);
                setShowRegisterRoomModal(true);
              }}
            >
              <Plus className="size-3.5" /> Register Room
            </Button>
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={() => openBookRoomModalFor()}
            >
              <KeyRound className="size-3.5" /> Book Room
            </Button>
          </>
        }
      />

      {/* 4 KPI StatCards */}
      <StatsOverviewGrid columns={4}>
        <StatCard
          title="Hotel Rooms Available"
          value={`${overview.hotel.availableRooms} / ${overview.hotel.totalRooms}`}
          icon={BedDouble}
          variant="primary"
          isLoading={overviewQuery.isLoading}
          description={`${overview.hotel.occupiedRooms} occupied, ${overview.hotel.dirtyRooms} dirty | ${formatMoney(overview.hotel.totalRevenue)} rev`}
        />
        <StatCard
          title="Active Property Leases"
          value={overview.property.activeLeases}
          icon={Building2}
          variant="success"
          isLoading={overviewQuery.isLoading}
          description={`${overview.property.leasedUnits}/${overview.property.totalUnits} leased | ${formatMoney(overview.property.totalRentCollected)} rent`}
        />
        <StatCard
          title="Spa Gift Card Float"
          value={formatMoney(overview.spa.outstandingGiftCardBalance)}
          icon={Sparkles}
          variant="purple"
          isLoading={overviewQuery.isLoading}
          description={`${overview.spa.activeGiftCards} active cards | ${overview.spa.scheduledAppointments} scheduled appts`}
        />
        <StatCard
          title="Coworking Inventory"
          value={`${overview.coworking.totalDesks} Spaces`}
          icon={Laptop}
          variant="info"
          isLoading={overviewQuery.isLoading}
          description={`${overview.coworking.totalReservations} bookings | ${overview.coworking.totalCreditsBooked} credits`}
        />
      </StatsOverviewGrid>

      {/* Single-Row Horizontally Scrollable 4-Tab Workspace */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList
          aria-label="Hospitality, property, wellness, and coworking modules"
          className="flex w-full justify-start flex-nowrap overflow-x-auto h-auto p-1 gap-1 snap-x snap-proximity"
        >
          <TabsTrigger
            value="hotel"
            className="shrink-0 snap-start gap-1.5 rounded-lg border-b-2 border-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <BedDouble className="size-3.5" />
            <span>Hotel Rooms &amp; Housekeeping</span>
            <Badge variant="soft" className="text-[10px] px-1.5 py-0">
              {rooms.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="property"
            className="shrink-0 snap-start gap-1.5 rounded-lg border-b-2 border-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Building2 className="size-3.5" />
            <span>Property &amp; Leases</span>
            <Badge variant="success" className="text-[10px] px-1.5 py-0">
              {leases.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="spa"
            className="shrink-0 snap-start gap-1.5 rounded-lg border-b-2 border-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Sparkles className="size-3.5" />
            <span>Beauty Spa &amp; Gift Cards</span>
            <Badge variant="purple" className="text-[10px] px-1.5 py-0">
              {giftCards.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="coworking"
            className="shrink-0 snap-start gap-1.5 rounded-lg border-b-2 border-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Laptop className="size-3.5" />
            <span>Coworking Spaces</span>
            <Badge variant="info" className="text-[10px] px-1.5 py-0">
              {desks.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TAB 1: HOTEL ROOMS & HOUSEKEEPING                                   */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="hotel" className="space-y-6">
          {lastHousekeepingNotice && (
            <Alert
              variant="ghost-info"
              icon={<ClipboardCheck className="size-4" />}
              onDismiss={() => setLastHousekeepingNotice(null)}
            >
              <AlertTitle>Housekeeping State Updated</AlertTitle>
              <AlertDescription>{lastHousekeepingNotice}</AlertDescription>
            </Alert>
          )}

          {/* Physical Room Board */}
          <Card>
            <CardHeader className="p-4 sm:p-5 border-b border-border/70">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    <BedDouble className="size-4 text-primary" />
                    Physical Room &amp; Housekeeping Board
                  </CardTitle>
                  <CardDescription className="text-xs mt-0.5">
                    Real-time room readiness with half-open stay overbooking protection and automatic
                    dirty-room turnover on check-out.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setCouponFormError(null);
                      setShowCreateCouponModal(true);
                    }}
                  >
                    <TicketPercent className="size-3.5" /> Create Coupon
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setRoomFormError(null);
                      setShowRegisterRoomModal(true);
                    }}
                  >
                    <Plus className="size-3.5" /> Register Room
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() => openBookRoomModalFor()}
                  >
                    <KeyRound className="size-3.5" /> Book Room
                  </Button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter rooms by housekeeping status">
                  {(
                    [
                      { key: "all", label: `All (${rooms.length})` },
                      { key: "available", label: `Available (${overview.hotel.availableRooms})` },
                      { key: "occupied", label: `Occupied (${overview.hotel.occupiedRooms})` },
                      { key: "dirty", label: `Dirty (${overview.hotel.dirtyRooms})` },
                      {
                        key: "out_of_order",
                        label: `Out of Order (${overview.hotel.outOfOrderRooms})`,
                      },
                    ] as const
                  ).map((item) => (
                    <Button
                      key={item.key}
                      type="button"
                      size="xs"
                      variant={roomStatusFilter === item.key ? "primary" : "outline"}
                      onClick={() => setRoomStatusFilter(item.key)}
                    >
                      {item.label}
                    </Button>
                  ))}
                </div>

                <div className="relative w-full sm:w-60">
                  <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    type="search"
                    aria-label="Filter hotel rooms"
                    placeholder="Search room #, type, floor..."
                    value={roomSearch}
                    onChange={(e) => setRoomSearch(e.target.value)}
                    className="pl-8 h-8 text-xs"
                  />
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-4 sm:p-5">
              {roomsQuery.isLoading ? (
                <div className="py-10 text-center text-xs text-muted-foreground">
                  <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
                  Loading hotel room inventory...
                </div>
              ) : filteredRooms.length === 0 ? (
                <div className="py-10 text-center space-y-2 border border-dashed border-border rounded-xl">
                  <BedDouble className="size-8 text-muted-foreground/60 mx-auto" />
                  <p className="text-sm font-semibold text-foreground">No hotel rooms match this view</p>
                  <p className="text-xs text-muted-foreground">
                    Register a physical room to begin accepting overbooking-protected reservations.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="soft"
                    onClick={() => {
                      setRoomFormError(null);
                      setShowRegisterRoomModal(true);
                    }}
                  >
                    <Plus className="size-3.5" /> Register First Room
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredRooms.map((room) => {
                    const meta = getRoomStatusMeta(room.status);
                    return (
                      <Card key={room.id} className={`flex flex-col justify-between ${meta.cardBorder}`}>
                        <CardHeader className="p-4 pb-2 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className={`size-2 rounded-full ${meta.dotColor}`} aria-hidden="true" />
                                <CardTitle className="text-base font-bold">
                                  Room {room.roomNumber}
                                </CardTitle>
                              </div>
                              <CardDescription className="text-xs mt-0.5">
                                {room.roomType}
                                {room.floor ? ` | Floor ${room.floor}` : ""}
                              </CardDescription>
                            </div>
                            <Badge variant={meta.badgeVariant} className="text-[11px] shrink-0">
                              {meta.label}
                            </Badge>
                          </div>
                        </CardHeader>

                        <CardContent className="p-4 pt-2 space-y-3 text-xs">
                          <div className="grid grid-cols-3 gap-2 rounded-lg bg-background/80 border border-border/60 p-2.5">
                            <div>
                              <span className="text-[10px] uppercase text-muted-foreground block">
                                Rate / Night
                              </span>
                              <span className="font-bold tabular-nums text-foreground">
                                {formatMoney(room.nightlyRate)}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] uppercase text-muted-foreground block">
                                Max Guests
                              </span>
                              <span className="font-semibold text-foreground">{room.maxGuests}</span>
                            </div>
                            <div>
                              <span className="text-[10px] uppercase text-muted-foreground block">
                                Tax Rate
                              </span>
                              <span className="font-semibold tabular-nums text-foreground">
                                {room.taxRatePercent}%
                              </span>
                            </div>
                          </div>

                          {room.amenities.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {room.amenities.map((amenity) => (
                                <Badge key={amenity} variant="outline" className="text-[10px] px-1.5 py-0">
                                  {amenity}
                                </Badge>
                              ))}
                            </div>
                          )}

                          <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                            <ClipboardCheck className="size-3 shrink-0" />
                            Last inspected: {formatDateTime(room.lastInspectedAt)}
                          </p>
                        </CardContent>

                        <CardFooter className="p-4 pt-0 flex items-center gap-2">
                          {room.status === "dirty" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="success"
                              className="w-full"
                              disabled={inspectRoomMutation.isPending}
                              onClick={() => inspectRoomMutation.mutate(room.id)}
                            >
                              {inspectRoomMutation.isPending ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="size-3.5" />
                              )}
                              Mark Inspected
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant={room.status === "out_of_order" ? "outline" : "soft"}
                              className="w-full"
                              disabled={room.status === "out_of_order"}
                              onClick={() => openBookRoomModalFor(room)}
                            >
                              <KeyRound className="size-3.5" />
                              {room.status === "out_of_order" ? "Out of Order" : "Book Room"}
                            </Button>
                          )}
                        </CardFooter>
                      </Card>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Promotional Coupons Strip */}
          <Card>
            <CardHeader className="p-4 sm:p-5 border-b border-border/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <TicketPercent className="size-4 text-primary" />
                  Promotional Coupons ({coupons.length})
                </CardTitle>
                <CardDescription className="text-xs">
                  Decimal.js exact percentage or fixed discounts validated for expiry and max usage
                  at booking time.
                </CardDescription>
              </div>
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => {
                  setCouponFormError(null);
                  setShowCreateCouponModal(true);
                }}
              >
                <Plus className="size-3.5" /> New Coupon
              </Button>
            </CardHeader>
            <CardContent className="p-4">
              {coupons.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No promotional coupons created yet. Add a coupon to offer stay discounts during
                  reservation checkout.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {coupons.map((c) => {
                    const isExpired = Date.parse(c.expiresAt) < Date.now();
                    const isExhausted = c.usedCount >= c.maxUses;
                    return (
                      <div
                        key={c.id}
                        className="rounded-lg border border-border/80 bg-muted/20 p-3 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-foreground">{c.code}</span>
                          <Badge
                            variant={
                              isExpired
                                ? "destructive"
                                : isExhausted
                                ? "warning"
                                : c.active
                                ? "success"
                                : "secondary"
                            }
                            className="text-[10px] px-1.5 py-0"
                          >
                            {isExpired
                              ? "Expired"
                              : isExhausted
                              ? "Exhausted"
                              : c.active
                              ? "Active"
                              : "Inactive"}
                          </Badge>
                        </div>
                        <p className="font-semibold text-primary">
                          {c.discountType === "percentage"
                            ? `${c.value}% off`
                            : `${formatMoney(c.value)} flat off`}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Uses: {c.usedCount} / {c.maxUses} | Exp: {formatDate(c.expiresAt)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Reservations Table */}
          <Card>
            <CardHeader className="p-4 sm:p-5 border-b border-border/70">
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <KeyRound className="size-4 text-primary" />
                Front-Desk Reservations &amp; Check-In / Check-Out Ledger
              </CardTitle>
              <CardDescription className="text-xs">
                Guest IDs are encrypted via AES-256-GCM Credential Vault (only masked previews
                rendered). Checking out a guest automatically marks the room Dirty for housekeeping.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4">
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="hotel-reservations-caption"
                className="overflow-x-auto max-h-[460px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-left border-collapse text-xs">
                  <caption id="hotel-reservations-caption" className="sr-only">
                    Hotel reservations ledger with check-in and check-out actions
                  </caption>
                  <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur-xs border-b border-border/80">
                    <tr>
                      <th
                        scope="col"
                        className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap"
                      >
                        Booking Code
                      </th>
                      <th
                        scope="col"
                        className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap"
                      >
                        Guest &amp; Vault ID
                      </th>
                      <th
                        scope="col"
                        className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap"
                      >
                        Room
                      </th>
                      <th
                        scope="col"
                        className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap"
                      >
                        Stay Window
                      </th>
                      <th
                        scope="col"
                        className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap"
                      >
                        Folio Breakdown
                      </th>
                      <th
                        scope="col"
                        className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap"
                      >
                        Status
                      </th>
                      <th
                        scope="col"
                        className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap text-right"
                      >
                        Front-Desk Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {reservationsQuery.isLoading ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-muted-foreground">
                          <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
                          Loading reservations...
                        </td>
                      </tr>
                    ) : reservations.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-muted-foreground">
                          No reservations recorded yet. Click Book Room to create a folio.
                        </td>
                      </tr>
                    ) : (
                      reservations.map((r) => {
                        const badge = getReservationStatusBadge(r.status);
                        return (
                          <tr key={r.id} className="hover:bg-muted/40 transition-colors">
                            <th scope="row" className="p-3 font-mono font-bold text-foreground whitespace-nowrap">
                              {r.bookingCode}
                            </th>
                            <td className="p-3">
                              <div className="font-semibold text-foreground">{r.guestName}</div>
                              <div className="text-[11px] text-muted-foreground">{r.guestEmail}</div>
                              {r.hasGuestId && (
                                <Badge variant="soft" className="mt-1 text-[10px] gap-1 px-1.5 py-0">
                                  <Lock className="size-2.5" />
                                  Vault ID: {r.guestIdMasked || "Encrypted"}
                                </Badge>
                              )}
                            </td>
                            <td className="p-3 whitespace-nowrap">
                              <div className="font-semibold text-foreground">Room {r.roomNumber}</div>
                              <div className="text-[11px] text-muted-foreground">
                                {r.roomType} ({r.guestsCount} guest{r.guestsCount > 1 ? "s" : ""})
                              </div>
                            </td>
                            <td className="p-3 whitespace-nowrap">
                              <div className="font-medium text-foreground">
                                {r.checkInDate} -&gt; {r.checkOutDate}
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                {r.nights} night{r.nights > 1 ? "s" : ""}
                              </div>
                            </td>
                            <td className="p-3 whitespace-nowrap">
                              <div className="font-bold tabular-nums text-foreground">
                                {formatMoney(r.totalAmount)}
                              </div>
                              <div className="text-[10px] text-muted-foreground tabular-nums">
                                Room {formatMoney(r.roomSubtotal)}
                                {r.facilityAddonCost > 0
                                  ? ` + Addons ${formatMoney(r.facilityAddonCost)}`
                                  : ""}
                                {r.discountAmount > 0
                                  ? ` - Disc ${formatMoney(r.discountAmount)}${r.couponCode ? ` (${r.couponCode})` : ""}`
                                  : ""}
                                {r.taxAmount > 0 ? ` + Tax ${formatMoney(r.taxAmount)}` : ""}
                              </div>
                            </td>
                            <td className="p-3 whitespace-nowrap">
                              <Badge variant={badge.variant} className="text-[11px]">
                                {badge.label}
                              </Badge>
                            </td>
                            <td className="p-3 whitespace-nowrap text-right">
                              {r.status === "confirmed" && (
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="primary"
                                  disabled={checkInMutation.isPending}
                                  onClick={() => checkInMutation.mutate(r.id)}
                                >
                                  <LogIn className="size-3" /> Check In
                                </Button>
                              )}
                              {r.status === "checked_in" && (
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="warning"
                                  disabled={checkOutMutation.isPending}
                                  onClick={() => checkOutMutation.mutate(r.id)}
                                  title="Check out guest and auto-transition room to Dirty"
                                >
                                  <LogOut className="size-3" /> Check Out (Auto-Dirty)
                                </Button>
                              )}
                              {r.status === "checked_out" && (
                                <span className="text-[11px] text-muted-foreground">
                                  Out {formatDateTime(r.checkedOutAt)}
                                </span>
                              )}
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
        {/* TAB 2: PROPERTY & LEASES                                            */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="property" className="space-y-6">
          {/* Property Units Grid */}
          <Card>
            <CardHeader className="p-4 sm:p-5 border-b border-border/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Home className="size-4 text-primary" />
                  Property Portfolio &amp; Units ({units.length})
                </CardTitle>
                <CardDescription className="text-xs">
                  Manage residential and commercial units with overlap-guarded leasing (HTTP 409
                  UNIT_ALREADY_LEASED).
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setMaintFormError(null);
                    if (!maintUnitId && units.length > 0) setMaintUnitId(units[0].id);
                    setShowMaintenanceModal(true);
                  }}
                >
                  <Wrench className="size-3.5" /> Maintenance Ticket
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => openRentPaymentModalFor()}
                >
                  <Wallet className="size-3.5" /> Record Rent
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setUnitFormError(null);
                    setShowRegisterUnitModal(true);
                  }}
                >
                  <Plus className="size-3.5" /> Register Unit
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => openCreateLeaseModalFor()}
                >
                  <FileSignature className="size-3.5" /> Create Lease
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-4 sm:p-5">
              {unitsQuery.isLoading ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
                  Loading property units...
                </div>
              ) : units.length === 0 ? (
                <div className="py-8 text-center space-y-2 border border-dashed border-border rounded-xl">
                  <Building2 className="size-8 text-muted-foreground/60 mx-auto" />
                  <p className="text-sm font-semibold">No property units registered</p>
                  <p className="text-xs text-muted-foreground">
                    Register a property unit to issue leases, collect rent, and track maintenance.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {units.map((u) => (
                    <Card key={u.id} className="flex flex-col justify-between">
                      <CardHeader className="p-4 pb-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <CardTitle className="text-sm font-bold">
                              {u.propertyName} — {u.unitCode}
                            </CardTitle>
                            <CardDescription className="text-xs capitalize">
                              {u.unitType} | {u.bedrooms} BR
                              {u.areaSqft ? ` | ${u.areaSqft} sqft` : ""}
                            </CardDescription>
                          </div>
                          <Badge
                            variant={
                              u.status === "vacant"
                                ? "success"
                                : u.status === "leased"
                                ? "info"
                                : "warning"
                            }
                            className="capitalize text-[10px]"
                          >
                            {u.status}
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="p-4 pt-2 space-y-2 text-xs">
                        <div className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2">
                          <span className="text-muted-foreground">Monthly Rent</span>
                          <span className="font-bold tabular-nums text-foreground">
                            {formatMoney(u.monthlyRent)}
                          </span>
                        </div>
                        {u.address && (
                          <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                            <MapPin className="size-3 shrink-0" />
                            <span className="truncate">{u.address}</span>
                          </p>
                        )}
                      </CardContent>
                      <CardFooter className="p-4 pt-0 flex gap-2">
                        <Button
                          type="button"
                          size="xs"
                          variant={u.status === "vacant" ? "soft" : "outline"}
                          className="w-full"
                          onClick={() => openCreateLeaseModalFor(u)}
                        >
                          <FileSignature className="size-3" />
                          {u.status === "leased" ? "Test Overlap / Lease" : "Create Lease"}
                        </Button>
                      </CardFooter>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Active Leases Table */}
          <Card>
            <CardHeader className="p-4 sm:p-5 border-b border-border/70">
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <FileSignature className="size-4 text-primary" />
                Active &amp; Historical Property Leases
              </CardTitle>
              <CardDescription className="text-xs">
                Overlapping active lease periods on the same unit are automatically rejected with
                HTTP 409 UNIT_ALREADY_LEASED.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4">
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="property-leases-caption"
                className="overflow-x-auto max-h-[420px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-left border-collapse text-xs">
                  <caption id="property-leases-caption" className="sr-only">
                    Property leases ledger with rent collection totals
                  </caption>
                  <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur-xs border-b border-border/80">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Lease Code
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Property / Unit
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Tenant
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Term
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Rent / Deposit
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Total Rent Paid
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Status
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {leasesQuery.isLoading ? (
                      <tr>
                        <td colSpan={8} className="p-8 text-center text-muted-foreground">
                          <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
                          Loading property leases...
                        </td>
                      </tr>
                    ) : leases.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-8 text-center text-muted-foreground">
                          No leases recorded yet.
                        </td>
                      </tr>
                    ) : (
                      leases.map((lease) => (
                        <tr key={lease.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 font-mono font-bold text-foreground whitespace-nowrap">
                            {lease.leaseCode}
                          </th>
                          <td className="p-3 whitespace-nowrap">
                            <div className="font-semibold text-foreground">{lease.propertyName}</div>
                            <div className="text-[11px] text-muted-foreground">
                              Unit {lease.unitCode}
                            </div>
                          </td>
                          <td className="p-3">
                            <div className="font-semibold text-foreground">{lease.tenantName}</div>
                            {lease.tenantEmail && (
                              <div className="text-[11px] text-muted-foreground">
                                {lease.tenantEmail}
                              </div>
                            )}
                          </td>
                          <td className="p-3 whitespace-nowrap font-mono text-[11px]">
                            {lease.startDate} -&gt; {lease.endDate}
                          </td>
                          <td className="p-3 whitespace-nowrap tabular-nums">
                            <div className="font-semibold text-foreground">
                              {formatMoney(lease.monthlyRent)} / mo
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              Deposit: {formatMoney(lease.securityDeposit)}
                            </div>
                          </td>
                          <td className="p-3 whitespace-nowrap font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {formatMoney(lease.totalRentPaid)}
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <Badge
                              variant={lease.status === "active" ? "success" : "secondary"}
                              className="capitalize text-[11px]"
                            >
                              {lease.status}
                            </Badge>
                          </td>
                          <td className="p-3 whitespace-nowrap text-right">
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => openRentPaymentModalFor(lease)}
                            >
                              <Wallet className="size-3" /> Record Rent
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

          {/* Rent Ledger + Maintenance Tickets */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="p-4 border-b border-border/70">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Wallet className="size-4 text-emerald-600" />
                  Rent Payments Ledger ({rentPayments.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4">
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby="rent-payments-caption"
                  className="overflow-x-auto max-h-[320px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <table className="w-full text-left border-collapse text-xs">
                    <caption id="rent-payments-caption" className="sr-only">
                      Property rent payments receipt ledger
                    </caption>
                    <thead className="sticky top-0 z-10 bg-muted/95 border-b border-border/80">
                      <tr>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                          Receipt
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                          Lease / Period
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                          Amount
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                          Method
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {rentPayments.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="p-6 text-center text-muted-foreground">
                            No rent receipts logged yet.
                          </td>
                        </tr>
                      ) : (
                        rentPayments.map((p) => {
                          const lease = leaseById.get(p.leaseId);
                          return (
                            <tr key={p.id} className="hover:bg-muted/40 transition-colors">
                              <th scope="row" className="p-3 font-mono font-semibold whitespace-nowrap">
                                {p.receiptCode}
                              </th>
                              <td className="p-3 whitespace-nowrap">
                                <div className="font-medium">
                                  {lease ? `${lease.leaseCode} (${lease.unitCode})` : p.leaseId}
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                  Period: {p.periodMonth}
                                </div>
                              </td>
                              <td className="p-3 font-bold tabular-nums text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                {formatMoney(p.amount)}
                              </td>
                              <td className="p-3 capitalize whitespace-nowrap">
                                {p.paymentMethod.replace(/_/g, " ")}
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

            <Card>
              <CardHeader className="p-4 border-b border-border/70">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Wrench className="size-4 text-amber-600" />
                  Maintenance Tickets ({tickets.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4">
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby="maintenance-tickets-caption"
                  className="overflow-x-auto max-h-[320px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <table className="w-full text-left border-collapse text-xs">
                    <caption id="maintenance-tickets-caption" className="sr-only">
                      Property unit maintenance tickets
                    </caption>
                    <thead className="sticky top-0 z-10 bg-muted/95 border-b border-border/80">
                      <tr>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                          Ticket
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                          Unit / Issue
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                          Priority
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {tickets.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="p-6 text-center text-muted-foreground">
                            No open maintenance tickets.
                          </td>
                        </tr>
                      ) : (
                        tickets.map((t) => {
                          const unit = unitById.get(t.unitId);
                          return (
                            <tr key={t.id} className="hover:bg-muted/40 transition-colors">
                              <th scope="row" className="p-3 font-mono font-semibold whitespace-nowrap">
                                {t.ticketCode}
                              </th>
                              <td className="p-3">
                                <div className="font-semibold text-foreground">{t.title}</div>
                                <div className="text-[11px] text-muted-foreground">
                                  {unit ? `${unit.propertyName} / ${unit.unitCode}` : t.unitId}
                                  {t.assignedEmployeeId ? ` | Tech: ${t.assignedEmployeeId}` : ""}
                                </div>
                              </td>
                              <td className="p-3 whitespace-nowrap">
                                <Badge
                                  variant={getMaintenancePriorityVariant(t.priority)}
                                  className="capitalize text-[10px]"
                                >
                                  {t.priority}
                                </Badge>
                              </td>
                              <td className="p-3 whitespace-nowrap capitalize">
                                <Badge variant="outline" className="text-[10px]">
                                  {t.status.replace(/_/g, " ")}
                                </Badge>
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
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TAB 3: BEAUTY SPA & GIFT CARDS                                      */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="spa" className="space-y-6">
          {/* Therapist Appointments Table */}
          <Card>
            <CardHeader className="p-4 sm:p-5 border-b border-border/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <CalendarClock className="size-4 text-purple-600" />
                  HRMS-Bound Therapist Appointments ({spaAppointments.length})
                </CardTitle>
                <CardDescription className="text-xs">
                  Schedule spa sessions directly against Master HRMS therapistEmployeeId with
                  real-time overlap blocking (HTTP 409 THERAPIST_BUSY).
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => {
                  setSpaFormError(null);
                  setShowBookSpaModal(true);
                }}
              >
                <Plus className="size-3.5" /> Book Spa Appointment
              </Button>
            </CardHeader>
            <CardContent className="p-4">
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="spa-appointments-caption"
                className="overflow-x-auto max-h-[420px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-left border-collapse text-xs">
                  <caption id="spa-appointments-caption" className="sr-only">
                    Beauty spa therapist appointments schedule
                  </caption>
                  <thead className="sticky top-0 z-10 bg-muted/95 border-b border-border/80">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Service
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Client
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        HRMS Therapist ID
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Schedule &amp; Duration
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Price
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {spaAppointmentsQuery.isLoading ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground">
                          <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
                          Loading spa schedule...
                        </td>
                      </tr>
                    ) : spaAppointments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground">
                          No spa appointments scheduled yet.
                        </td>
                      </tr>
                    ) : (
                      spaAppointments.map((a) => (
                        <tr key={a.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 font-semibold text-foreground whitespace-nowrap">
                            {a.serviceName}
                          </th>
                          <td className="p-3">
                            <div className="font-medium text-foreground">{a.clientName}</div>
                            {a.clientEmail && (
                              <div className="text-[11px] text-muted-foreground">
                                {a.clientEmail}
                              </div>
                            )}
                          </td>
                          <td className="p-3 font-mono whitespace-nowrap">
                            <Badge variant="soft" className="font-mono text-[10px]">
                              {a.therapistEmployeeId}
                            </Badge>
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <div className="font-medium text-foreground">
                              {formatDateTime(a.startIso)}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {a.durationMinutes} min (ends {formatDateTime(a.endIso)})
                            </div>
                          </td>
                          <td className="p-3 font-bold tabular-nums whitespace-nowrap">
                            {formatMoney(a.price)}
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <Badge
                              variant={
                                a.status === "completed"
                                  ? "success"
                                  : a.status === "cancelled"
                                  ? "secondary"
                                  : "purple"
                              }
                              className="capitalize text-[11px]"
                            >
                              {a.status}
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

          {/* Gift Card Ledger */}
          <Card>
            <CardHeader className="p-4 sm:p-5 border-b border-border/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Gift className="size-4 text-purple-600" />
                  Spa Gift Card Ledger ({giftCards.length})
                </CardTitle>
                <CardDescription className="text-xs">
                  Decimal.js remaining-balance tracking with strict expiry (HTTP 410
                  GIFT_CARD_EXPIRED) and balance (HTTP 422 INSUFFICIENT_GIFT_CARD_BALANCE) guards.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => openRedeemGiftCardFor()}
                >
                  <CreditCard className="size-3.5" /> Redeem Gift Card
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setIssueGcError(null);
                    setShowIssueGiftCardModal(true);
                  }}
                >
                  <Gift className="size-3.5" /> Issue Gift Card
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-4">
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="spa-gift-cards-caption"
                className="overflow-x-auto max-h-[420px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-left border-collapse text-xs">
                  <caption id="spa-gift-cards-caption" className="sr-only">
                    Beauty spa gift card issuance and redemption ledger
                  </caption>
                  <thead className="sticky top-0 z-10 bg-muted/95 border-b border-border/80">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Card Code
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Recipient
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Initial Balance
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Remaining Balance
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Expires
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Status
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap text-right">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {giftCardsQuery.isLoading ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-muted-foreground">
                          <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
                          Loading gift cards...
                        </td>
                      </tr>
                    ) : giftCards.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-muted-foreground">
                          No gift cards issued yet.
                        </td>
                      </tr>
                    ) : (
                      giftCards.map((gc) => {
                        const isExpired = Date.parse(gc.expiresAt) < Date.now();
                        return (
                          <tr key={gc.id} className="hover:bg-muted/40 transition-colors">
                            <th scope="row" className="p-3 font-mono font-bold text-foreground whitespace-nowrap">
                              {gc.code}
                            </th>
                            <td className="p-3">
                              <div className="font-semibold text-foreground">{gc.recipientName}</div>
                              {gc.recipientEmail && (
                                <div className="text-[11px] text-muted-foreground">
                                  {gc.recipientEmail}
                                </div>
                              )}
                            </td>
                            <td className="p-3 tabular-nums whitespace-nowrap">
                              {formatMoney(gc.initialBalance)}
                            </td>
                            <td className="p-3 font-bold tabular-nums whitespace-nowrap text-foreground">
                              {formatMoney(gc.remainingBalance)}
                              <div className="text-[10px] font-normal text-muted-foreground">
                                {gc.redemptions.length} redemption
                                {gc.redemptions.length === 1 ? "" : "s"}
                              </div>
                            </td>
                            <td className="p-3 whitespace-nowrap">{formatDate(gc.expiresAt)}</td>
                            <td className="p-3 whitespace-nowrap">
                              <Badge
                                variant={
                                  isExpired
                                    ? "destructive"
                                    : gc.status === "redeemed"
                                    ? "secondary"
                                    : "success"
                                }
                                className="capitalize text-[11px]"
                              >
                                {isExpired ? "Expired" : gc.status}
                              </Badge>
                            </td>
                            <td className="p-3 whitespace-nowrap text-right">
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                onClick={() => openRedeemGiftCardFor(gc)}
                              >
                                <CreditCard className="size-3" /> Redeem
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
        {/* TAB 4: COWORKING SPACES                                             */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="coworking" className="space-y-6">
          <Card>
            <CardHeader className="p-4 sm:p-5 border-b border-border/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Laptop className="size-4 text-sky-600" />
                  Hot-Desks, Dedicated Desks &amp; Meeting Rooms ({desks.length})
                </CardTitle>
                <CardDescription className="text-xs">
                  Register workspace inventory and reserve time slots with conflict detection (HTTP
                  409 DESK_UNAVAILABLE).
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setDeskFormError(null);
                    setShowRegisterDeskModal(true);
                  }}
                >
                  <Plus className="size-3.5" /> Register Desk
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => openReserveDeskFor()}
                >
                  <Clock className="size-3.5" /> Reserve Desk Slot
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-4 sm:p-5">
              {desksQuery.isLoading ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  <Loader2 className="size-5 animate-spin mx-auto mb-2 text-primary" />
                  Loading coworking desks...
                </div>
              ) : desks.length === 0 ? (
                <div className="py-8 text-center space-y-2 border border-dashed border-border rounded-xl">
                  <Layers className="size-8 text-muted-foreground/60 mx-auto" />
                  <p className="text-sm font-semibold">No coworking desks registered</p>
                  <p className="text-xs text-muted-foreground">
                    Add hot-desks or conference rooms to enable credit-based member slot bookings.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {desks.map((desk) => (
                    <Card key={desk.id} className="flex flex-col justify-between">
                      <CardHeader className="p-4 pb-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <CardTitle className="text-sm font-bold">
                              {desk.deskCode} — {desk.name}
                            </CardTitle>
                            <CardDescription className="text-xs">{desk.zone}</CardDescription>
                          </div>
                          <Badge variant="info" className="text-[10px]">
                            {getDeskTypeLabel(desk.deskType)}
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="p-4 pt-2 space-y-2 text-xs">
                        <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-2.5">
                          <div>
                            <span className="text-[10px] uppercase text-muted-foreground block">
                              Capacity
                            </span>
                            <span className="font-semibold flex items-center gap-1">
                              <Users className="size-3 text-muted-foreground" />
                              {desk.capacity} seat{desk.capacity > 1 ? "s" : ""}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] uppercase text-muted-foreground block">
                              Hourly Rate
                            </span>
                            <span className="font-bold tabular-nums text-primary">
                              {desk.hourlyCredits} credits/hr
                            </span>
                          </div>
                        </div>
                      </CardContent>
                      <CardFooter className="p-4 pt-0">
                        <Button
                          type="button"
                          size="xs"
                          variant="soft"
                          className="w-full"
                          disabled={!desk.active}
                          onClick={() => openReserveDeskFor(desk)}
                        >
                          <Clock className="size-3" /> Reserve Time Slot
                        </Button>
                      </CardFooter>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Desk Reservations Table */}
          <Card>
            <CardHeader className="p-4 sm:p-5 border-b border-border/70">
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <Clock className="size-4 text-sky-600" />
                Coworking Slot Reservations ({deskReservations.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="coworking-reservations-caption"
                className="overflow-x-auto max-h-[420px] overflow-y-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-left border-collapse text-xs">
                  <caption id="coworking-reservations-caption" className="sr-only">
                    Coworking desk and meeting room reservations
                  </caption>
                  <thead className="sticky top-0 z-10 bg-muted/95 border-b border-border/80">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Desk
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Member
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Date
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Time Slot
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Credits
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 font-semibold whitespace-nowrap">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {deskReservations.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground">
                          No coworking reservations booked yet.
                        </td>
                      </tr>
                    ) : (
                      deskReservations.map((resv) => (
                        <tr key={resv.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 font-semibold text-foreground whitespace-nowrap">
                            <span className="font-mono">{resv.deskCode}</span> — {resv.deskName}
                          </th>
                          <td className="p-3">
                            <div className="font-medium text-foreground">{resv.memberName}</div>
                            {resv.memberEmail && (
                              <div className="text-[11px] text-muted-foreground">
                                {resv.memberEmail}
                              </div>
                            )}
                          </td>
                          <td className="p-3 font-mono whitespace-nowrap">{resv.dateYmd}</td>
                          <td className="p-3 font-mono whitespace-nowrap">
                            {resv.startTime} - {resv.endTime}
                          </td>
                          <td className="p-3 font-bold tabular-nums whitespace-nowrap">
                            {resv.creditsRequired}
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <Badge
                              variant={resv.status === "confirmed" ? "success" : "secondary"}
                              className="capitalize text-[11px]"
                            >
                              {resv.status}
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
      </Tabs>

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* DIALOGS (All Radix DialogContent include overscroll-contain)          */}
      {/* ═════════════════════════════════════════════════════════════════════ */}

      {/* 1. Register Hotel Room Dialog */}
      <Dialog open={showRegisterRoomModal} onOpenChange={setShowRegisterRoomModal}>
        <DialogContent className="sm:max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <BedDouble className="size-4 text-primary" /> Register Hotel Room
            </DialogTitle>
            <DialogDescription>
              Add a physical hotel room to the PMS inventory and housekeeping board.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => registerRoomMutation.mutate())} className="space-y-4">
            {roomFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>{roomFormError.code}</AlertTitle>
                <AlertDescription>{roomFormError.message}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="room-number">Room Number *</Label>
                <Input
                  id="room-number"
                  name="roomNumber"
                  required
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="301"
                  value={roomNumber}
                  onChange={(e) => setRoomNumber(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="room-type">Room Type *</Label>
                <Input
                  id="room-type"
                  name="roomType"
                  required
                  placeholder="Deluxe Suite"
                  value={roomType}
                  onChange={(e) => setRoomType(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="room-rate">Nightly Rate *</Label>
                <Input
                  id="room-rate"
                  name="nightlyRate"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={nightlyRate}
                  onChange={(e) => setNightlyRate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="room-guests">Max Guests *</Label>
                <Input
                  id="room-guests"
                  name="maxGuests"
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={maxGuests}
                  onChange={(e) => setMaxGuests(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="room-tax">Tax Rate (%)</Label>
                <Input
                  id="room-tax"
                  name="taxRatePercent"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={taxRatePercent}
                  onChange={(e) => setTaxRatePercent(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="room-floor">Floor</Label>
                <Input
                  id="room-floor"
                  name="floor"
                  placeholder="3"
                  value={roomFloor}
                  onChange={(e) => setRoomFloor(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="room-status">Initial Status</Label>
                <Select
                  value={roomInitialStatus}
                  onValueChange={(v) => setRoomInitialStatus(v as HotelRoomStatus)}
                >
                  <SelectTrigger id="room-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="available">Available</SelectItem>
                    <SelectItem value="dirty">Dirty</SelectItem>
                    <SelectItem value="out_of_order">Out of Order</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="room-amenities">Amenities (comma separated)</Label>
              <Input
                id="room-amenities"
                name="amenities"
                placeholder="Wi-Fi, Balcony, King Bed"
                value={roomAmenitiesText}
                onChange={(e) => setRoomAmenitiesText(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowRegisterRoomModal(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={registerRoomMutation.isPending}>
                {registerRoomMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Save Room
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 2. Create Coupon Dialog */}
      <Dialog open={showCreateCouponModal} onOpenChange={setShowCreateCouponModal}>
        <DialogContent className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <TicketPercent className="size-4 text-primary" /> Create Hotel Coupon
            </DialogTitle>
            <DialogDescription>
              Issue a percentage or fixed promotional discount code for room bookings.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => createCouponMutation.mutate())} className="space-y-4">
            {couponFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>{couponFormError.code}</AlertTitle>
                <AlertDescription>{couponFormError.message}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="coupon-code">Coupon Code *</Label>
              <Input
                id="coupon-code"
                name="code"
                required
                autoCorrect="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="SUMMER20"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="coupon-type">Discount Type *</Label>
                <Select
                  value={couponDiscountType}
                  onValueChange={(v) => setCouponDiscountType(v as HotelCouponDiscountType)}
                >
                  <SelectTrigger id="coupon-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percentage">Percentage (%)</SelectItem>
                    <SelectItem value="fixed">Fixed Amount</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="coupon-value">Value *</Label>
                <Input
                  id="coupon-value"
                  name="value"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={couponValue}
                  onChange={(e) => setCouponValue(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="coupon-max-uses">Max Uses *</Label>
                <Input
                  id="coupon-max-uses"
                  name="maxUses"
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={couponMaxUses}
                  onChange={(e) => setCouponMaxUses(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="coupon-expiry">Expires On *</Label>
                <Input
                  id="coupon-expiry"
                  name="expiresAt"
                  type="date"
                  required
                  value={couponExpiresAt}
                  onChange={(e) => setCouponExpiresAt(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowCreateCouponModal(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={createCouponMutation.isPending}>
                {createCouponMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Create Coupon
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 3. Book Room Dialog (with Vault Encrypted Guest ID Notice + Overbooking Guard) */}
      <Dialog open={showBookRoomModal} onOpenChange={setShowBookRoomModal}>
        <DialogContent className="sm:max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <KeyRound className="size-4 text-primary" /> Book Hotel Room
            </DialogTitle>
            <DialogDescription>
              Reserve a room with half-open stay overbooking protection and exact Decimal.js folio
              pricing.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => bookRoomMutation.mutate())} className="space-y-4">
            {bookFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>
                  {bookFormError.status === 409
                    ? `Overbooking / Availability Block (${bookFormError.code})`
                    : `${bookFormError.code} (HTTP ${bookFormError.status || 400})`}
                </AlertTitle>
                <AlertDescription>{bookFormError.message}</AlertDescription>
              </Alert>
            )}

            <Alert variant="ghost-info" icon={<ShieldCheck className="size-4" />}>
              <AlertTitle>Vault Encrypted Guest Identity</AlertTitle>
              <AlertDescription>
                Guest Passport / National ID numbers are encrypted at rest with tenant-bound
                AES-256-GCM Credential Vault AAD. Plaintext IDs are never persisted or displayed.
              </AlertDescription>
            </Alert>

            <div className="space-y-1.5">
              <Label htmlFor="book-room-id">Hotel Room *</Label>
              <Select value={bookRoomId} onValueChange={setBookRoomId}>
                <SelectTrigger id="book-room-id">
                  <SelectValue placeholder="Select a room" />
                </SelectTrigger>
                <SelectContent>
                  {rooms.map((rm) => (
                    <SelectItem key={rm.id} value={rm.id}>
                      Room {rm.roomNumber} — {rm.roomType} ({formatMoney(rm.nightlyRate)}/night,{" "}
                      {rm.status.replace(/_/g, " ")})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="book-guest-name">Guest Full Name *</Label>
                <Input
                  id="book-guest-name"
                  name="guestName"
                  required
                  autoComplete="name"
                  placeholder="Elena Vance"
                  value={bookGuestName}
                  onChange={(e) => setBookGuestName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="book-guest-email">Guest Email *</Label>
                <Input
                  id="book-guest-email"
                  name="guestEmail"
                  type="email"
                  required
                  autoComplete="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="elena@example.com"
                  value={bookGuestEmail}
                  onChange={(e) => setBookGuestEmail(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="book-guest-id">Passport / Government ID (Encrypted via Vault)</Label>
              <Input
                id="book-guest-id"
                name="guestIdNumber"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="P-9948120X"
                value={bookGuestIdNumber}
                onChange={(e) => setBookGuestIdNumber(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="book-checkin">Check-In Date *</Label>
                <Input
                  id="book-checkin"
                  name="checkInDate"
                  type="date"
                  required
                  value={bookCheckInDate}
                  onChange={(e) => setBookCheckInDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="book-checkout">Check-Out Date *</Label>
                <Input
                  id="book-checkout"
                  name="checkOutDate"
                  type="date"
                  required
                  value={bookCheckOutDate}
                  onChange={(e) => setBookCheckOutDate(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="book-guests-count">
                  Guests{selectedBookRoom ? ` (max ${selectedBookRoom.maxGuests})` : ""}
                </Label>
                <Input
                  id="book-guests-count"
                  name="guestsCount"
                  type="number"
                  min="1"
                  max={selectedBookRoom?.maxGuests || 20}
                  step="1"
                  value={bookGuestsCount}
                  onChange={(e) => setBookGuestsCount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="book-addons">Facility Addons</Label>
                <Input
                  id="book-addons"
                  name="facilityAddonCost"
                  type="number"
                  min="0"
                  step="0.01"
                  value={bookFacilityAddonCost}
                  onChange={(e) => setBookFacilityAddonCost(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="book-coupon">Coupon Code</Label>
                <Input
                  id="book-coupon"
                  name="couponCode"
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="Optional"
                  value={bookCouponCode}
                  onChange={(e) => setBookCouponCode(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowBookRoomModal(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={bookRoomMutation.isPending || !bookRoomId}>
                {bookRoomMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Confirm Booking
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 4. Register Property Unit Dialog */}
      <Dialog open={showRegisterUnitModal} onOpenChange={setShowRegisterUnitModal}>
        <DialogContent className="sm:max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Building2 className="size-4 text-primary" /> Register Property Unit
            </DialogTitle>
            <DialogDescription>
              Add a residential or commercial lease unit to the property registry.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => registerUnitMutation.mutate())} className="space-y-4">
            {unitFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>{unitFormError.code}</AlertTitle>
                <AlertDescription>{unitFormError.message}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="unit-prop-name">Property Name *</Label>
                <Input
                  id="unit-prop-name"
                  name="propertyName"
                  required
                  placeholder="Skyline Towers"
                  value={unitPropertyName}
                  onChange={(e) => setUnitPropertyName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="unit-code">Unit Code *</Label>
                <Input
                  id="unit-code"
                  name="unitCode"
                  required
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="APT-12B"
                  value={unitCode}
                  onChange={(e) => setUnitCode(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="unit-type">Unit Type</Label>
                <Input
                  id="unit-type"
                  name="unitType"
                  value={unitType}
                  onChange={(e) => setUnitType(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="unit-bedrooms">Bedrooms</Label>
                <Input
                  id="unit-bedrooms"
                  name="bedrooms"
                  type="number"
                  min="0"
                  step="1"
                  value={unitBedrooms}
                  onChange={(e) => setUnitBedrooms(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="unit-sqft">Area (sqft)</Label>
                <Input
                  id="unit-sqft"
                  name="areaSqft"
                  type="number"
                  min="1"
                  value={unitAreaSqft}
                  onChange={(e) => setUnitAreaSqft(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="unit-rent">Standard Monthly Rent *</Label>
                <Input
                  id="unit-rent"
                  name="monthlyRent"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={unitMonthlyRent}
                  onChange={(e) => setUnitMonthlyRent(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="unit-address">Address</Label>
                <Input
                  id="unit-address"
                  name="address"
                  autoComplete="street-address"
                  placeholder="450 Harbor Blvd"
                  value={unitAddress}
                  onChange={(e) => setUnitAddress(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowRegisterUnitModal(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={registerUnitMutation.isPending}>
                {registerUnitMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Register Unit
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 5. Create Lease Dialog (Surfacing HTTP 409 UNIT_ALREADY_LEASED) */}
      <Dialog open={showCreateLeaseModal} onOpenChange={setShowCreateLeaseModal}>
        <DialogContent className="sm:max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <FileSignature className="size-4 text-primary" /> Create Property Lease
            </DialogTitle>
            <DialogDescription>
              Activate a new lease agreement. Overlapping active leases on the same unit are blocked
              with HTTP 409 UNIT_ALREADY_LEASED.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => createLeaseMutation.mutate())} className="space-y-4">
            {leaseFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>
                  {leaseFormError.status === 409
                    ? `Lease Overlap Guard Triggered (${leaseFormError.code})`
                    : leaseFormError.code}
                </AlertTitle>
                <AlertDescription>{leaseFormError.message}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="lease-unit-id">Property Unit *</Label>
              <Select value={leaseUnitId} onValueChange={setLeaseUnitId}>
                <SelectTrigger id="lease-unit-id">
                  <SelectValue placeholder="Select a property unit" />
                </SelectTrigger>
                <SelectContent>
                  {units.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.propertyName} / {u.unitCode} ({u.status} — {formatMoney(u.monthlyRent)}/mo)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="lease-tenant-name">Tenant Name *</Label>
                <Input
                  id="lease-tenant-name"
                  name="tenantName"
                  required
                  autoComplete="name"
                  placeholder="Marcus Holloway"
                  value={leaseTenantName}
                  onChange={(e) => setLeaseTenantName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lease-tenant-email">Tenant Email</Label>
                <Input
                  id="lease-tenant-email"
                  name="tenantEmail"
                  type="email"
                  autoComplete="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="marcus@example.com"
                  value={leaseTenantEmail}
                  onChange={(e) => setLeaseTenantEmail(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="lease-rent">Monthly Rent *</Label>
                <Input
                  id="lease-rent"
                  name="monthlyRent"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={leaseMonthlyRent}
                  onChange={(e) => setLeaseMonthlyRent(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lease-deposit">Security Deposit *</Label>
                <Input
                  id="lease-deposit"
                  name="securityDeposit"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={leaseSecurityDeposit}
                  onChange={(e) => setLeaseSecurityDeposit(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="lease-start">Start Date *</Label>
                <Input
                  id="lease-start"
                  name="startDate"
                  type="date"
                  required
                  value={leaseStartDate}
                  onChange={(e) => setLeaseStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lease-end">End Date *</Label>
                <Input
                  id="lease-end"
                  name="endDate"
                  type="date"
                  required
                  value={leaseEndDate}
                  onChange={(e) => setLeaseEndDate(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowCreateLeaseModal(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={createLeaseMutation.isPending || !leaseUnitId}
              >
                {createLeaseMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Activate Lease
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 6. Record Rent Payment Dialog */}
      <Dialog open={showRentPaymentModal} onOpenChange={setShowRentPaymentModal}>
        <DialogContent className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Wallet className="size-4 text-emerald-600" /> Record Rent Payment
            </DialogTitle>
            <DialogDescription>
              Log a rent receipt and update cumulative Decimal.js lease rent totals.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => recordRentMutation.mutate())} className="space-y-4">
            {rentFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>{rentFormError.code}</AlertTitle>
                <AlertDescription>{rentFormError.message}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="rent-lease-id">Lease *</Label>
              <Select value={rentLeaseId} onValueChange={setRentLeaseId}>
                <SelectTrigger id="rent-lease-id">
                  <SelectValue placeholder="Select lease" />
                </SelectTrigger>
                <SelectContent>
                  {leases.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.leaseCode} — {l.unitCode} ({l.tenantName})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="rent-amount">Amount *</Label>
                <Input
                  id="rent-amount"
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={rentAmount}
                  onChange={(e) => setRentAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rent-period">Period Month *</Label>
                <Input
                  id="rent-period"
                  name="periodMonth"
                  required
                  placeholder="2026-12"
                  value={rentPeriodMonth}
                  onChange={(e) => setRentPeriodMonth(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="rent-method">Payment Method</Label>
                <Select value={rentPaymentMethod} onValueChange={setRentPaymentMethod}>
                  <SelectTrigger id="rent-method">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                    <SelectItem value="ach">ACH / Wire</SelectItem>
                    <SelectItem value="card">Card</SelectItem>
                    <SelectItem value="cash">Cash</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rent-ref">Reference</Label>
                <Input
                  id="rent-ref"
                  name="reference"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="TXN-9921"
                  value={rentReference}
                  onChange={(e) => setRentReference(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowRentPaymentModal(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={recordRentMutation.isPending || !rentLeaseId}
              >
                {recordRentMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Record Payment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 7. Property Maintenance Ticket Dialog */}
      <Dialog open={showMaintenanceModal} onOpenChange={setShowMaintenanceModal}>
        <DialogContent className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Wrench className="size-4 text-amber-600" /> Log Maintenance Ticket
            </DialogTitle>
            <DialogDescription>
              Assign a unit repair ticket to a Master HRMS maintenance employee.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => createMaintenanceMutation.mutate())} className="space-y-4">
            {maintFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>{maintFormError.code}</AlertTitle>
                <AlertDescription>{maintFormError.message}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="maint-unit-id">Property Unit *</Label>
              <Select value={maintUnitId} onValueChange={setMaintUnitId}>
                <SelectTrigger id="maint-unit-id">
                  <SelectValue placeholder="Select property unit" />
                </SelectTrigger>
                <SelectContent>
                  {units.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.propertyName} / {u.unitCode}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="maint-title">Issue Title *</Label>
              <Input
                id="maint-title"
                name="title"
                required
                placeholder="HVAC thermostat calibration"
                value={maintTitle}
                onChange={(e) => setMaintTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="maint-desc">Description *</Label>
              <Textarea
                id="maint-desc"
                name="description"
                required
                rows={3}
                placeholder="Describe repair scope and access notes..."
                value={maintDescription}
                onChange={(e) => setMaintDescription(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="maint-priority">Priority</Label>
                <Select
                  value={maintPriority}
                  onValueChange={(v) => setMaintPriority(v as MaintenancePriority)}
                >
                  <SelectTrigger id="maint-priority">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="urgent">Urgent</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="maint-emp">HRMS Technician ID</Label>
                <Input
                  id="maint-emp"
                  name="assignedEmployeeId"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="EMP-204"
                  value={maintAssignedEmpId}
                  onChange={(e) => setMaintAssignedEmpId(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowMaintenanceModal(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={createMaintenanceMutation.isPending || !maintUnitId}
              >
                {createMaintenanceMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Create Ticket
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 8. Book Spa Appointment Dialog (HRMS Therapist ID + Overlap Guard) */}
      <Dialog open={showBookSpaModal} onOpenChange={setShowBookSpaModal}>
        <DialogContent className="sm:max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Sparkles className="size-4 text-purple-600" /> Book Spa Appointment
            </DialogTitle>
            <DialogDescription>
              Bind appointment to a Master HRMS therapistEmployeeId. Conflicting therapist slots
              return HTTP 409 THERAPIST_BUSY.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => bookSpaMutation.mutate())} className="space-y-4">
            {spaFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>
                  {spaFormError.status === 409
                    ? `Therapist Overlap Conflict (${spaFormError.code})`
                    : spaFormError.code}
                </AlertTitle>
                <AlertDescription>{spaFormError.message}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="spa-therapist">HRMS Therapist Employee ID *</Label>
                <Input
                  id="spa-therapist"
                  name="therapistEmployeeId"
                  required
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="EMP-SPA-101"
                  value={spaTherapistId}
                  onChange={(e) => setSpaTherapistId(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="spa-service">Treatment / Service *</Label>
                <Input
                  id="spa-service"
                  name="serviceName"
                  required
                  placeholder="Deep Tissue Massage"
                  value={spaServiceName}
                  onChange={(e) => setSpaServiceName(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="spa-client-name">Client Name *</Label>
                <Input
                  id="spa-client-name"
                  name="clientName"
                  required
                  autoComplete="name"
                  placeholder="Nadia Chen"
                  value={spaClientName}
                  onChange={(e) => setSpaClientName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="spa-client-email">Client Email</Label>
                <Input
                  id="spa-client-email"
                  name="clientEmail"
                  type="email"
                  autoComplete="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="nadia@example.com"
                  value={spaClientEmail}
                  onChange={(e) => setSpaClientEmail(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5 sm:col-span-1">
                <Label htmlFor="spa-start">Start Date &amp; Time *</Label>
                <Input
                  id="spa-start"
                  name="startIso"
                  type="datetime-local"
                  required
                  value={spaStartLocal}
                  onChange={(e) => setSpaStartLocal(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="spa-duration">Duration (min) *</Label>
                <Input
                  id="spa-duration"
                  name="durationMinutes"
                  type="number"
                  min="5"
                  max="720"
                  step="5"
                  required
                  value={spaDurationMinutes}
                  onChange={(e) => setSpaDurationMinutes(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="spa-price">Price *</Label>
                <Input
                  id="spa-price"
                  name="price"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={spaPrice}
                  onChange={(e) => setSpaPrice(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowBookSpaModal(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={bookSpaMutation.isPending}>
                {bookSpaMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Book Appointment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 9. Issue Gift Card Dialog */}
      <Dialog open={showIssueGiftCardModal} onOpenChange={setShowIssueGiftCardModal}>
        <DialogContent className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Gift className="size-4 text-purple-600" /> Issue Spa Gift Card
            </DialogTitle>
            <DialogDescription>
              Create a stored-value spa gift card with Decimal.js balance tracking.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => issueGiftCardMutation.mutate())} className="space-y-4">
            {issueGcError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>{issueGcError.code}</AlertTitle>
                <AlertDescription>{issueGcError.message}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="gc-recipient-name">Recipient Name *</Label>
              <Input
                id="gc-recipient-name"
                name="recipientName"
                required
                autoComplete="name"
                placeholder="Sophia Patel"
                value={gcRecipientName}
                onChange={(e) => setGcRecipientName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gc-recipient-email">Recipient Email</Label>
              <Input
                id="gc-recipient-email"
                name="recipientEmail"
                type="email"
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="sophia@example.com"
                value={gcRecipientEmail}
                onChange={(e) => setGcRecipientEmail(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="gc-balance">Initial Balance *</Label>
                <Input
                  id="gc-balance"
                  name="initialBalance"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={gcInitialBalance}
                  onChange={(e) => setGcInitialBalance(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gc-expires">Expires On *</Label>
                <Input
                  id="gc-expires"
                  name="expiresAt"
                  type="date"
                  required
                  value={gcExpiresAt}
                  onChange={(e) => setGcExpiresAt(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gc-code">Custom Code (optional — auto-generated if blank)</Label>
              <Input
                id="gc-code"
                name="code"
                autoCorrect="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="GC-SPA-2026"
                value={gcCustomCode}
                onChange={(e) => setGcCustomCode(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowIssueGiftCardModal(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={issueGiftCardMutation.isPending}>
                {issueGiftCardMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Issue Gift Card
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 10. Redeem Gift Card Dialog (Surfacing 422 / 410 + Remaining Balance) */}
      <Dialog open={showRedeemGiftCardModal} onOpenChange={setShowRedeemGiftCardModal}>
        <DialogContent className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <CreditCard className="size-4 text-purple-600" /> Redeem Spa Gift Card
            </DialogTitle>
            <DialogDescription>
              Deduct exact Decimal.js value from a gift card. Enforces expiry (HTTP 410) and
              sufficient balance (HTTP 422).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => redeemGiftCardMutation.mutate())} className="space-y-4">
            {redeemGcError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>
                  {redeemGcError.status === 410
                    ? `Gift Card Expired (HTTP 410 ${redeemGcError.code})`
                    : redeemGcError.status === 422
                    ? `Insufficient Balance (HTTP 422 ${redeemGcError.code})`
                    : `${redeemGcError.code} (HTTP ${redeemGcError.status || 400})`}
                </AlertTitle>
                <AlertDescription>{redeemGcError.message}</AlertDescription>
              </Alert>
            )}
            {redeemGcSuccess && (
              <Alert variant="ghost-success" icon={<CheckCircle2 className="size-4" />}>
                <AlertTitle>Redemption Applied — {redeemGcSuccess.code}</AlertTitle>
                <AlertDescription>
                  Redeemed {formatMoney(redeemGcSuccess.redeemedAmount)}. Remaining balance:{" "}
                  <strong className="tabular-nums">
                    {formatMoney(redeemGcSuccess.remainingBalance)}
                  </strong>
                </AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="redeem-code">Gift Card Code *</Label>
                <Input
                  id="redeem-code"
                  name="code"
                  required
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="GC-XXXX-XXXX"
                  value={redeemCode}
                  onChange={(e) => setRedeemCode(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="redeem-amount">Redeem Amount *</Label>
                <Input
                  id="redeem-amount"
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={redeemAmount}
                  onChange={(e) => setRedeemAmount(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="redeem-appt">Appointment ID (optional)</Label>
              <Input
                id="redeem-appt"
                name="appointmentId"
                autoCorrect="off"
                spellCheck={false}
                placeholder="spa_..."
                value={redeemAppointmentId}
                onChange={(e) => setRedeemAppointmentId(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="redeem-note">Note</Label>
              <Input
                id="redeem-note"
                name="note"
                placeholder="Applied to 60-min massage"
                value={redeemNote}
                onChange={(e) => setRedeemNote(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowRedeemGiftCardModal(false)}
              >
                Close
              </Button>
              <Button type="submit" variant="primary" disabled={redeemGiftCardMutation.isPending}>
                {redeemGiftCardMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Redeem Balance
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 11. Register Coworking Desk Dialog */}
      <Dialog open={showRegisterDeskModal} onOpenChange={setShowRegisterDeskModal}>
        <DialogContent className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Laptop className="size-4 text-sky-600" /> Register Coworking Space
            </DialogTitle>
            <DialogDescription>
              Add a hot-desk, dedicated desk, meeting room, or private office to the booking pool.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => registerDeskMutation.mutate())} className="space-y-4">
            {deskFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>{deskFormError.code}</AlertTitle>
                <AlertDescription>{deskFormError.message}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="desk-code">Desk Code *</Label>
                <Input
                  id="desk-code"
                  name="deskCode"
                  required
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="DESK-A1"
                  value={deskCode}
                  onChange={(e) => setDeskCode(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="desk-zone">Zone</Label>
                <Input
                  id="desk-zone"
                  name="zone"
                  placeholder="North Wing"
                  value={deskZone}
                  onChange={(e) => setDeskZone(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="desk-name">Space Name *</Label>
              <Input
                id="desk-name"
                name="name"
                required
                placeholder="Focus Pod Alpha"
                value={deskName}
                onChange={(e) => setDeskName(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5 col-span-1">
                <Label htmlFor="desk-type">Type</Label>
                <Select
                  value={deskType}
                  onValueChange={(v) => setDeskType(v as CoworkingDeskType)}
                >
                  <SelectTrigger id="desk-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="hot_desk">Hot Desk</SelectItem>
                    <SelectItem value="dedicated_desk">Dedicated</SelectItem>
                    <SelectItem value="meeting_room">Meeting Room</SelectItem>
                    <SelectItem value="private_office">Private Office</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="desk-capacity">Capacity</Label>
                <Input
                  id="desk-capacity"
                  name="capacity"
                  type="number"
                  min="1"
                  step="1"
                  value={deskCapacity}
                  onChange={(e) => setDeskCapacity(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="desk-credits">Credits / hr</Label>
                <Input
                  id="desk-credits"
                  name="hourlyCredits"
                  type="number"
                  min="0"
                  step="0.5"
                  value={deskHourlyCredits}
                  onChange={(e) => setDeskHourlyCredits(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowRegisterDeskModal(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={registerDeskMutation.isPending}>
                {registerDeskMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Register Space
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 12. Reserve Coworking Desk Slot Dialog */}
      <Dialog open={showReserveDeskModal} onOpenChange={setShowReserveDeskModal}>
        <DialogContent className="sm:max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Clock className="size-4 text-sky-600" /> Reserve Coworking Desk Slot
            </DialogTitle>
            <DialogDescription>
              Book a time slot on a coworking space. Overlapping slots return HTTP 409
              DESK_UNAVAILABLE.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => handleSubmit(e, () => reserveDeskMutation.mutate())} className="space-y-4">
            {reserveDeskError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>
                  {reserveDeskError.status === 409
                    ? `Desk Slot Conflict (${reserveDeskError.code})`
                    : reserveDeskError.code}
                </AlertTitle>
                <AlertDescription>{reserveDeskError.message}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="reserve-desk-id">Coworking Space *</Label>
              <Select value={reserveDeskId} onValueChange={setReserveDeskId}>
                <SelectTrigger id="reserve-desk-id">
                  <SelectValue placeholder="Select desk or meeting room" />
                </SelectTrigger>
                <SelectContent>
                  {desks.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.deskCode} — {d.name} ({d.zone})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="reserve-member-name">Member Name *</Label>
                <Input
                  id="reserve-member-name"
                  name="memberName"
                  required
                  autoComplete="name"
                  placeholder="Liam O'Connor"
                  value={reserveMemberName}
                  onChange={(e) => setReserveMemberName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reserve-member-email">Member Email</Label>
                <Input
                  id="reserve-member-email"
                  name="memberEmail"
                  type="email"
                  autoComplete="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="liam@example.com"
                  value={reserveMemberEmail}
                  onChange={(e) => setReserveMemberEmail(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="reserve-date">Date *</Label>
                <Input
                  id="reserve-date"
                  name="dateYmd"
                  type="date"
                  required
                  value={reserveDateYmd}
                  onChange={(e) => setReserveDateYmd(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reserve-credits">Credits Required *</Label>
                <Input
                  id="reserve-credits"
                  name="creditsRequired"
                  type="number"
                  min="0"
                  step="0.5"
                  required
                  value={reserveCreditsRequired}
                  onChange={(e) => setReserveCreditsRequired(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="reserve-start">Start Time (24h) *</Label>
                <Input
                  id="reserve-start"
                  name="startTime"
                  type="time"
                  required
                  value={reserveStartTime}
                  onChange={(e) => setReserveStartTime(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reserve-end">End Time (24h) *</Label>
                <Input
                  id="reserve-end"
                  name="endTime"
                  type="time"
                  required
                  value={reserveEndTime}
                  onChange={(e) => setReserveEndTime(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowReserveDeskModal(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={reserveDeskMutation.isPending || !reserveDeskId}
              >
                {reserveDeskMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Confirm Slot
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
