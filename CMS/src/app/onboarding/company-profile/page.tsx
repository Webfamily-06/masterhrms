"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { OnboardingShell } from "@/components/onboarding/OnboardingShell";
import {
  COUNTRIES,
  CURRENCIES,
  INDUSTRIES,
  TIMEZONES,
} from "@/lib/reference-data";
import { SearchableCombobox } from "@/components/ui/searchable-combobox";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Globe,
  ImagePlus,
  Loader2,
  MapPin,
  Phone,
  Receipt,
  Trash2,
} from "lucide-react";

const COMPANY_TYPES = [
  { value: "pvt_ltd", label: "Private Limited (Pvt Ltd)" },
  { value: "public_ltd", label: "Public Limited" },
  { value: "llp", label: "Limited Liability Partnership (LLP)" },
  { value: "partnership", label: "Partnership Firm" },
  { value: "proprietorship", label: "Sole Proprietorship" },
  { value: "llc", label: "LLC / Corporation" },
  { value: "non_profit", label: "Non-Profit / Trust" },
];

const COMPANY_SIZES = [
  { value: "1-10", label: "1 – 10 employees" },
  { value: "10-50", label: "10 – 50 employees" },
  { value: "50-200", label: "50 – 200 employees" },
  { value: "200+", label: "200+ employees (Enterprise)" },
];

export default function CompanyProfileOnboardingPage() {
  const router = useRouter();
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");

  // Company Information
  const [companyName, setCompanyName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [website, setWebsite] = useState("");
  const [industry, setIndustry] = useState("information_technology_it");
  const [companyType, setCompanyType] = useState("pvt_ltd");
  const [companySize, setCompanySize] = useState("10-50");

  // Contact Information
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [alternatePhone, setAlternatePhone] = useState("");

  // Registered Business Address
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [country, setCountry] = useState("India");
  const [stateProvince, setStateProvince] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");

  // Additional Business Info
  const [gstin, setGstin] = useState("");
  const [pan, setPan] = useState("");
  const [cin, setCin] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [timezone, setTimezone] = useState("Asia/Kolkata");

  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get("/onboarding/state");
        if (cancelled) return;
        if (!res?.canOnboard) {
          router.replace("/me/dashboard");
          return;
        }
        if (res?.isCompleted) {
          router.replace("/tenant/dashboard");
          return;
        }
        if (res?.status === "PASSWORD_CONFIGURED") {
          toast.info("Please complete your Personal Profile first.");
          router.replace("/onboarding/personal-profile");
          return;
        }
        if (res?.status === "INITIALIZED") {
          router.replace("/onboarding/welcome");
          return;
        }

        setAdminEmail(res?.personalProfile?.workEmail || "");
        const cp = res?.companyProfile || {};
        setCompanyName(cp.companyName || res?.tenant?.name || "");
        setLegalName(cp.legalName || cp.companyName || res?.tenant?.name || "");
        setLogoUrl(cp.logoUrl || cp.logoLight || "");
        setWebsite(cp.website || "");
        setIndustry(cp.industry || "information_technology_it");
        setCompanyType(cp.companyType || "pvt_ltd");
        setCompanySize(cp.companySize || "10-50");
        setPhone(cp.phone || "");
        setEmail(cp.email || res?.personalProfile?.workEmail || "");
        setAlternatePhone(cp.alternatePhone || "");
        setAddressLine1(cp.addressLine1 || "");
        setAddressLine2(cp.addressLine2 || "");
        setCountry(cp.country || "India");
        setStateProvince(cp.state || "");
        setCity(cp.city || "");
        setPincode(cp.pincode || "");
        setGstin(cp.gstin || "");
        setPan(cp.pan || "");
        setCin(cp.cin || "");
        setCurrency(cp.currency || "INR");
        setTimezone(cp.timezone || "Asia/Kolkata");
      } catch (err: any) {
        if (cancelled) return;
        if (err?.status === 401) {
          router.replace("/login");
          return;
        }
        toast.error(err?.message || "Failed to load company profile setup.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleLogoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select a PNG, JPG, WEBP, or SVG logo image.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Company logo must be smaller than 2 MB.");
      return;
    }

    setUploadingLogo(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read logo file"));
        reader.readAsDataURL(file);
      });
      const res = await api.post("/workspace/system-settings/brand/upload", {
        assetType: "logoLight",
        imageDataUrl: dataUrl,
      });
      if (res?.url) {
        setLogoUrl(res.url);
        toast.success("Company logo uploaded!");
      }
    } catch (err: any) {
      toast.error(err?.message || "Logo upload failed.");
    } finally {
      setUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = "";
    }
  }

  function validate(): boolean {
    const next: Record<string, string> = {};
    if (companyName.trim().length < 2) next.companyName = "Official company name is required.";
    if (!industry.trim()) next.industry = "Please select an industry category.";
    if (phone.trim().replace(/\D/g, "").length < 7) next.phone = "Valid company phone number is required.";
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = "Valid official company email is required.";
    }
    if (addressLine1.trim().length < 3) next.addressLine1 = "Address Line 1 is required.";
    if (country.trim().length < 2) next.country = "Country is required.";
    if (stateProvince.trim().length < 2) next.state = "State / Province is required.";
    if (city.trim().length < 2) next.city = "City is required.";
    if (pincode.trim().length < 3) next.pincode = "Pincode / ZIP Code is required.";
    setErrors(next);
    if (Object.keys(next).length > 0) {
      toast.error(Object.values(next)[0]);
      return false;
    }
    return true;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    setSaving(true);
    try {
      const res = await api.put("/onboarding/company-profile", {
        companyName: companyName.trim(),
        legalName: legalName.trim() || companyName.trim(),
        logoUrl: logoUrl || "",
        logoLight: logoUrl || "",
        website: website.trim(),
        industry,
        companyType,
        companySize,
        phone: phone.trim(),
        alternatePhone: alternatePhone.trim(),
        email: email.trim(),
        addressLine1: addressLine1.trim(),
        addressLine2: addressLine2.trim(),
        country: country.trim(),
        state: stateProvince.trim(),
        city: city.trim(),
        pincode: pincode.trim(),
        gstin: gstin.trim().toUpperCase(),
        pan: pan.trim().toUpperCase(),
        cin: cin.trim().toUpperCase(),
        currency,
        timezone,
      });
      toast.success("Company profile saved! Starting workspace initialization...");
      router.push(res?.nextRoute || "/onboarding/initializing");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save company profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <OnboardingShell activeStep="company" tenantName={companyName} adminEmail={adminEmail}>
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center gap-3">
          <Loader2 className="size-7 animate-spin text-primary" />
          <p className="text-sm font-medium text-muted-foreground">Loading company setup...</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6" data-testid="onboarding-company-profile-page">
          <div className="space-y-1.5">
            <Badge variant="soft" className="text-xs font-semibold">
              Step 2 of 4 &bull; Company Registration
            </Badge>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Configure Your Company Profile
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground">
              Your company identity, brand logo, and registered address power payslips, invoices, and compliance filings.
            </p>
          </div>

          {/* Section 1: Company Information & Logo */}
          <Card className="border-border/80 shadow-xs">
            <CardHeader className="border-b border-border/60 pb-4">
              <div className="flex items-center gap-2.5">
                <span className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Building2 className="size-4" />
                </span>
                <div>
                  <CardTitle className="text-base">Company Information</CardTitle>
                  <CardDescription className="text-xs">Official organization name, logo, category, and size.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-5">
              {/* Company Logo Uploader with Preview, Replace, Remove */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-border/60">
                <div className="relative h-20 w-36 rounded-xl border border-dashed border-border bg-muted/30 flex items-center justify-center overflow-hidden shrink-0 p-2">
                  {logoUrl ? (
                    <img src={logoUrl} alt="Company Logo" className="max-h-full max-w-full object-contain" />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-muted-foreground">
                      <Building2 className="size-6 opacity-60" />
                      <span className="text-[10px] font-medium">No Logo</span>
                    </div>
                  )}
                  {uploadingLogo && (
                    <div className="absolute inset-0 bg-background/75 flex items-center justify-center">
                      <Loader2 className="size-5 animate-spin text-primary" />
                    </div>
                  )}
                </div>
                <div className="space-y-2 flex-1">
                  <div>
                    <p className="text-sm font-semibold text-foreground">Company Logo</p>
                    <p className="text-xs text-muted-foreground">
                      Displayed across your sidebar, login screen, payslips, and offer letters (PNG, SVG, JPG, WEBP, max 2 MB).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleLogoSelected}
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploadingLogo}
                      onClick={() => logoInputRef.current?.click()}
                      className="gap-1.5 min-h-9"
                      data-testid="company-logo-upload-btn"
                    >
                      <ImagePlus className="size-3.5" />
                      {logoUrl ? "Replace Logo" : "Upload Logo"}
                    </Button>
                    {logoUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={uploadingLogo}
                        onClick={() => {
                          setLogoUrl("");
                          toast.info("Logo removed.");
                        }}
                        className="gap-1.5 min-h-9 text-destructive hover:text-destructive"
                        data-testid="company-logo-remove-btn"
                      >
                        <Trash2 className="size-3.5" />
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="cp-company-name" className="text-sm font-semibold">
                    Official Company Name <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="cp-company-name"
                    value={companyName}
                    onChange={(e) => {
                      setCompanyName(e.target.value);
                      if (!legalName || legalName === companyName) setLegalName(e.target.value);
                      setErrors((p) => ({ ...p, companyName: "" }));
                    }}
                    placeholder="e.g. Acme Global Technologies Pvt Ltd"
                    className="min-h-11 text-base"
                    required
                  />
                  {errors.companyName && <p className="text-xs text-destructive">{errors.companyName}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cp-website" className="text-sm font-semibold">
                    Company Website <span className="text-xs font-normal text-muted-foreground">(Optional)</span>
                  </Label>
                  <div className="relative">
                    <Globe className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      id="cp-website"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                      placeholder="https://www.company.com"
                      className="min-h-11 pl-9 text-base"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold">
                    Industry / Business Category <span className="text-destructive">*</span>
                  </Label>
                  <SearchableCombobox
                    value={industry}
                    onValueChange={(v) => setIndustry(v)}
                    options={INDUSTRIES.map((ind) => ({
                      value: ind.value,
                      label: ind.label,
                    }))}
                    placeholder="Select industry"
                    searchPlaceholder="Search industries..."
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold">Company Type</Label>
                    <Select value={companyType} onValueChange={setCompanyType}>
                      <SelectTrigger className="min-h-11">
                        <SelectValue placeholder="Select type" />
                      </SelectTrigger>
                      <SelectContent>
                        {COMPANY_TYPES.map((t) => (
                          <SelectItem key={t.value} value={t.value}>
                            {t.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-semibold">Team Size</Label>
                    <Select value={companySize} onValueChange={setCompanySize}>
                      <SelectTrigger className="min-h-11">
                        <SelectValue placeholder="Select size" />
                      </SelectTrigger>
                      <SelectContent>
                        {COMPANY_SIZES.map((s) => (
                          <SelectItem key={s.value} value={s.value}>
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Section 2: Contact Information */}
          <Card className="border-border/80 shadow-xs">
            <CardHeader className="border-b border-border/60 pb-4">
              <div className="flex items-center gap-2.5">
                <span className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Phone className="size-4" />
                </span>
                <div>
                  <CardTitle className="text-base">Contact Information</CardTitle>
                  <CardDescription className="text-xs">Official communication lines for employees and billing.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="cp-phone" className="text-sm font-semibold">
                    Company Phone Number <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="cp-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setErrors((p) => ({ ...p, phone: "" }));
                    }}
                    placeholder="+91 98765 43210"
                    className="min-h-11 text-base"
                    required
                  />
                  {errors.phone && <p className="text-xs text-destructive">{errors.phone}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cp-email" className="text-sm font-semibold">
                    Official Company Email <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="cp-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setErrors((p) => ({ ...p, email: "" }));
                    }}
                    placeholder="hr@company.com"
                    className="min-h-11 text-base"
                    required
                  />
                  {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cp-alt-phone" className="text-sm font-semibold">
                    Alternate Contact Number <span className="text-xs font-normal text-muted-foreground">(Optional)</span>
                  </Label>
                  <Input
                    id="cp-alt-phone"
                    type="tel"
                    value={alternatePhone}
                    onChange={(e) => setAlternatePhone(e.target.value)}
                    placeholder="+91 422 200 1234"
                    className="min-h-11 text-base"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Section 3: Registered Business Address */}
          <Card className="border-border/80 shadow-xs">
            <CardHeader className="border-b border-border/60 pb-4">
              <div className="flex items-center gap-2.5">
                <span className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <MapPin className="size-4" />
                </span>
                <div>
                  <CardTitle className="text-base">Registered Business Address</CardTitle>
                  <CardDescription className="text-xs">Used on statutory documents, tax invoices, and your primary HQ branch.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="cp-addr1" className="text-sm font-semibold">
                    Address Line 1 <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="cp-addr1"
                    value={addressLine1}
                    onChange={(e) => {
                      setAddressLine1(e.target.value);
                      setErrors((p) => ({ ...p, addressLine1: "" }));
                    }}
                    placeholder="Building, Street Name, Floor"
                    className="min-h-11 text-base"
                    required
                  />
                  {errors.addressLine1 && <p className="text-xs text-destructive">{errors.addressLine1}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cp-addr2" className="text-sm font-semibold">
                    Address Line 2 <span className="text-xs font-normal text-muted-foreground">(Optional)</span>
                  </Label>
                  <Input
                    id="cp-addr2"
                    value={addressLine2}
                    onChange={(e) => setAddressLine2(e.target.value)}
                    placeholder="Business Park, Landmark, Area"
                    className="min-h-11 text-base"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold">
                    Country <span className="text-destructive">*</span>
                  </Label>
                  <SearchableCombobox
                    value={country}
                    onValueChange={(v) => setCountry(v)}
                    options={COUNTRIES.map((c) => ({
                      value: c.name,
                      label: `${c.name} (${c.code})`,
                    }))}
                    placeholder="Select country"
                    searchPlaceholder="Search country..."
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cp-state" className="text-sm font-semibold">
                    State / Province <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="cp-state"
                    value={stateProvince}
                    onChange={(e) => {
                      setStateProvince(e.target.value);
                      setErrors((p) => ({ ...p, state: "" }));
                    }}
                    placeholder="e.g. Tamil Nadu"
                    className="min-h-11 text-base"
                    required
                  />
                  {errors.state && <p className="text-xs text-destructive">{errors.state}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cp-city" className="text-sm font-semibold">
                    City <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="cp-city"
                    value={city}
                    onChange={(e) => {
                      setCity(e.target.value);
                      setErrors((p) => ({ ...p, city: "" }));
                    }}
                    placeholder="e.g. Coimbatore"
                    className="min-h-11 text-base"
                    required
                  />
                  {errors.city && <p className="text-xs text-destructive">{errors.city}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cp-pincode" className="text-sm font-semibold">
                    Pincode / ZIP Code <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="cp-pincode"
                    value={pincode}
                    onChange={(e) => {
                      setPincode(e.target.value);
                      setErrors((p) => ({ ...p, pincode: "" }));
                    }}
                    placeholder="e.g. 641001"
                    className="min-h-11 text-base"
                    required
                  />
                  {errors.pincode && <p className="text-xs text-destructive">{errors.pincode}</p>}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Section 4: Additional Business & Regional Info */}
          <Card className="border-border/80 shadow-xs">
            <CardHeader className="border-b border-border/60 pb-4">
              <div className="flex items-center gap-2.5">
                <span className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Receipt className="size-4" />
                </span>
                <div>
                  <CardTitle className="text-base">Statutory, Tax & Regional Preferences</CardTitle>
                  <CardDescription className="text-xs">Optional tax registration IDs plus workspace currency & timezone.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="cp-gstin" className="text-sm font-semibold">
                    GSTIN / Tax ID <span className="text-xs font-normal text-muted-foreground">(Optional)</span>
                  </Label>
                  <Input
                    id="cp-gstin"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    placeholder="33AABCU9603R1ZM"
                    className="min-h-11 font-mono uppercase text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cp-pan" className="text-sm font-semibold">
                    PAN <span className="text-xs font-normal text-muted-foreground">(Optional)</span>
                  </Label>
                  <Input
                    id="cp-pan"
                    value={pan}
                    onChange={(e) => setPan(e.target.value.toUpperCase())}
                    placeholder="AABCU9603R"
                    className="min-h-11 font-mono uppercase text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cp-cin" className="text-sm font-semibold">
                    CIN / Reg. No <span className="text-xs font-normal text-muted-foreground">(Optional)</span>
                  </Label>
                  <Input
                    id="cp-cin"
                    value={cin}
                    onChange={(e) => setCin(e.target.value.toUpperCase())}
                    placeholder="U72900TN2024PTC..."
                    className="min-h-11 font-mono uppercase text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold">Currency</Label>
                  <SearchableCombobox
                    value={currency}
                    onValueChange={(v) => setCurrency(v)}
                    options={CURRENCIES.map((c) => ({
                      value: c.code,
                      label: `${c.symbol} ${c.code} — ${c.name}`,
                    }))}
                    placeholder="Currency"
                    searchPlaceholder="Search currency..."
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold">Timezone</Label>
                  <SearchableCombobox
                    value={timezone}
                    onValueChange={(v) => setTimezone(v)}
                    options={TIMEZONES.map((tz) => ({
                      value: tz.value,
                      label: tz.label,
                    }))}
                    placeholder="Timezone"
                    searchPlaceholder="Search timezone..."
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Bottom Navigation Bar */}
          <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => router.push("/onboarding/personal-profile")}
              disabled={saving}
              className="w-full sm:w-auto min-h-11 px-5 gap-2"
              data-testid="company-profile-back-btn"
            >
              <ArrowLeft className="size-4" />
              Back to Personal Profile
            </Button>

            <Button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto min-h-11 px-7 font-semibold gap-2"
              data-testid="company-profile-continue-btn"
            >
              {saving ? <Loader2 className="size-4 animate-spin" /> : null}
              Save & Initialize Workspace
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </form>
      )}
    </OnboardingShell>
  );
}
