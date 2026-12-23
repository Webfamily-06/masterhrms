'use client';

import React, { useState } from 'react';
import {
  Building2,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Fingerprint,
  Globe,
  IndianRupee,
  Lock,
  MessageSquare,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { cn } from '@/src/utils/cn';

/**
 * Interactive Hero Real-Product Showcase — replaces generic NextSaaS template banner (ns-img-3.png).
 * Shows real MasterHRMS workspace modules on one disciplined 12-column Light-Mode grid,
 * with ONE Emerald accent used sparingly and strict 4-size typography.
 */
export function HeroWorkspaceShowcase() {
  const [activeTab, setActiveTab] = useState<'payroll' | 'attendance' | 'people'>('payroll');

  return (
    <div
      className="border-stroke-1 w-full overflow-hidden rounded-2xl border bg-white text-left shadow-[0_24px_64px_-32px_rgba(15,23,42,0.12)]"
      data-testid="real-hero-product-showcase"
    >
      {/* Authentic Browser + MasterHRMS Top Bar */}
      <div className="border-stroke-1 flex flex-wrap items-center justify-between gap-4 border-b bg-[#F8FAFC] px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="size-2.5 rounded-full bg-slate-300" />
            <span className="size-2.5 rounded-full bg-slate-300" />
            <span className="size-2.5 rounded-full bg-slate-300" />
          </div>
          <span className="border-stroke-1 rounded-md border bg-white px-3 py-1 text-sm font-medium text-slate-600">
            acme.masterhrms.com / tenant / workspace
          </span>
        </div>

        {/* Calm Workspace Module Switcher */}
        <div
          role="tablist"
          aria-label="MasterHRMS Live Preview Modules"
          className="border-stroke-1 inline-flex items-center rounded-xl border bg-white p-1"
        >
          {[
            { id: 'payroll', label: 'India Payroll' },
            { id: 'attendance', label: 'Biometric Attendance' },
            { id: 'people', label: 'Employee Directory' },
          ].map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id as any)}
                className={cn(
                  'min-h-9 cursor-pointer rounded-lg px-4 text-sm font-medium transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]',
                  selected
                    ? 'bg-primary-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 12-Column Real Workspace Grid */}
      <div className="grid grid-cols-12 divide-y divide-slate-200/80 lg:divide-x lg:divide-y-0">
        {/* Left Navigation Rail */}
        <aside className="col-span-12 bg-[#FAFBFD] p-6 lg:col-span-3">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="bg-secondary flex size-10 items-center justify-center rounded-xl text-sm font-semibold text-white">
                MH
              </div>
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-slate-900">Acme Industries</p>
                <p className="truncate text-sm text-slate-500">428 active employees</p>
              </div>
            </div>

            <nav className="space-y-1.5" aria-label="Workspace navigation preview">
              {[
                { label: 'Command Center', icon: Building2, active: false },
                { label: 'India Payroll & Statutory', icon: IndianRupee, active: activeTab === 'payroll' },
                { label: 'Biometric & Shifts', icon: Fingerprint, active: activeTab === 'attendance' },
                { label: 'People & RBAC', icon: Users, active: activeTab === 'people' },
                { label: 'Unified Calendar', icon: CalendarCheck, active: false },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className={cn(
                      'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]',
                      item.active
                        ? 'bg-white text-slate-950 shadow-[0_1px_3px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/90'
                        : 'text-slate-500'
                    )}
                  >
                    <Icon
                      className={cn(
                        'size-4 shrink-0',
                        item.active ? 'text-primary-600' : 'text-slate-400'
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>
                );
              })}
            </nav>

            <div className="border-stroke-1 rounded-xl border bg-white p-4">
              <p className="text-sm font-semibold text-slate-900">Statutory Readiness</p>
              <p className="mt-1 text-sm text-slate-500">EPF ECR, ESIC, PT &amp; Form 24Q verified.</p>
            </div>
          </div>
        </aside>

        {/* Right Live Workspace Stage */}
        <div className="col-span-12 space-y-6 p-6 md:p-8 lg:col-span-9">
          {/* 4-Column KPI Row (Monochrome surfaces — zero rainbow clutter) */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {(activeTab === 'payroll'
              ? [
                  { label: 'Net Disbursal', value: '₹1.84 Cr', meta: '428 employees' },
                  { label: 'EPF & ESIC ECR', value: '₹19.6 L', meta: 'Auto-validated' },
                  { label: 'TDS Deducted', value: '₹11.2 L', meta: 'New & Old Regime' },
                  { label: 'Run Status', value: 'Locked', meta: 'Bank H2H ready' },
                ]
              : activeTab === 'attendance'
                ? [
                    { label: 'Present Today', value: '412 / 428', meta: '96.3% on shift' },
                    { label: 'ZKTeco Terminals', value: '14 Online', meta: 'Live push sync' },
                    { label: 'GPS Selfie Punches', value: '68 Field', meta: 'Geofence verified' },
                    { label: 'Overtime Logged', value: '42.5 hrs', meta: 'Auto-mapped to pay' },
                  ]
                : [
                    { label: 'Active Headcount', value: '428', meta: '4 India branches' },
                    { label: 'Pre-boarding KYC', value: '12 In-Flow', meta: 'PAN & Bank verified' },
                    { label: 'Dynamic Roles', value: '9 Scopes', meta: 'Tenant isolated' },
                    { label: 'ESS Adoption', value: '98.4%', meta: 'Web + Mobile + WA' },
                  ]
            ).map((kpi) => (
              <div
                key={kpi.label}
                className="border-stroke-1 rounded-xl border bg-[#FAFBFD] p-4"
              >
                <p className="text-sm text-slate-500">{kpi.label}</p>
                <p className="mt-1.5 text-[24px] leading-tight font-semibold tracking-[-0.03em] text-slate-950 tabular-nums">
                  {kpi.value}
                </p>
                <p className="mt-1 text-sm text-slate-500">{kpi.meta}</p>
              </div>
            ))}
          </div>

          {/* Real Data Table Preview */}
          <div className="border-stroke-1 overflow-hidden rounded-xl border bg-white">
            <div className="border-stroke-1 flex flex-wrap items-center justify-between gap-3 border-b bg-[#FAFBFD] px-5 py-3.5">
              <p className="text-base font-semibold tracking-[-0.02em] text-slate-950">
                {activeTab === 'payroll'
                  ? 'Monthly Statutory Payroll Register — December Cycle'
                  : activeTab === 'attendance'
                    ? 'Live Biometric & Shift Attendance Stream'
                    : 'Employee Master & Role Assignments'}
              </p>
              <span className="border-stroke-1 rounded-full border bg-white px-3 py-1 text-sm font-medium text-slate-700">
                Live Sync
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {(activeTab === 'payroll'
                ? [
                    { col1: 'Priya Subramanian', col2: 'VP Engineering · Chennai HQ', col3: '₹2,45,000', status: 'ECR Ready' },
                    { col1: 'Karthik Natarajan', col2: 'Plant Operations Lead · Hosur', col3: '₹1,18,500', status: 'ECR Ready' },
                    { col1: 'Ananya Deshmukh', col2: 'Finance Controller · Bengaluru', col3: '₹1,92,000', status: 'ECR Ready' },
                    { col1: 'Rohan Kulkarni', col2: 'Senior HRBP · Pune', col3: '₹1,34,000', status: 'ECR Ready' },
                  ]
                : activeTab === 'attendance'
                  ? [
                      { col1: 'Gate 01 — Hosur Plant', col2: 'ZKTeco SpeedFace · Shift A', col3: '08:54 AM', status: 'Synced' },
                      { col1: 'Chennai HQ — Floor 6', col2: 'eSSL Face ID · General', col3: '09:12 AM', status: 'Synced' },
                      { col1: 'Field Sales — West', col2: 'Mobile GPS Selfie · 50m Geo', col3: '09:28 AM', status: 'Verified' },
                      { col1: 'Bengaluru Tech Hub', col2: 'Web + Mobile Punch · Hybrid', col3: '09:41 AM', status: 'Synced' },
                    ]
                  : [
                      { col1: 'Arjun Krishnan', col2: 'Workspace Admin · Full Tenant Scope', col3: 'TOTP 2FA', status: 'Active' },
                      { col1: 'Meera Iyer', col2: 'HR Manager · Payroll & Approvals', col3: 'RBAC Verified', status: 'Active' },
                      { col1: 'Vikram Singh', col2: 'Store Manager · POS & Shifts', col3: 'Branch Scoped', status: 'Active' },
                      { col1: 'Divya Nair', col2: 'Employee · ESS & Mobile App', col3: '6-Lang Ready', status: 'Active' },
                    ]
              ).map((row) => (
                <div
                  key={row.col1}
                  className="grid grid-cols-12 items-center gap-3 px-5 py-3.5 text-sm"
                >
                  <div className="col-span-5 font-semibold text-slate-900">{row.col1}</div>
                  <div className="col-span-4 hidden text-slate-500 sm:block">{row.col2}</div>
                  <div className="col-span-4 text-right font-medium text-slate-800 tabular-nums sm:col-span-2">
                    {row.col3}
                  </div>
                  <div className="col-span-3 flex justify-end sm:col-span-1">
                    <span className="inline-flex items-center gap-1 text-sm font-medium text-primary-700">
                      <CheckCircle2 className="size-3.5 shrink-0" />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 4 Authentic Real-Work UI Artifact Cards for CoreFeatures (replaces ns-img-19..22 template SVGs).
 */
export function StatutoryCoreArtifact() {
  return (
    <div className="border-stroke-1 flex h-full flex-col justify-between rounded-2xl border bg-[#FAFBFD] p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-slate-900">Statutory Filing Pack</span>
        <span className="border-stroke-1 rounded-full border bg-white px-2.5 py-0.5 text-sm text-slate-600">
          4 Labour Codes
        </span>
      </div>
      <div className="my-4 space-y-2.5">
        {[
          { code: 'EPF ECR', detail: '12% Employer + 12% Employee', ready: true },
          { code: 'ESIC Return', detail: 'Threshold & half-yearly challan', ready: true },
          { code: 'Form 24Q / 16', detail: 'Old vs New Tax Regime auto-calc', ready: true },
          { code: 'PT & LWF', detail: '28 state slab schedules built in', ready: true },
        ].map((item) => (
          <div
            key={item.code}
            className="border-stroke-1 flex items-center justify-between rounded-xl border bg-white px-3.5 py-2.5 text-sm"
          >
            <div>
              <p className="font-semibold text-slate-900">{item.code}</p>
              <p className="text-slate-500">{item.detail}</p>
            </div>
            <CheckCircle2 className="text-primary-600 size-4 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function BiometricPlantArtifact() {
  return (
    <div className="border-stroke-1 flex h-full flex-col justify-between rounded-2xl border bg-[#FAFBFD] p-5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Fingerprint className="text-primary-600 size-4" />
          Live Terminal &amp; Shift Grid
        </span>
        <span className="text-sm font-medium text-primary-700">14 Devices Online</span>
      </div>

      <div className="my-4 grid grid-cols-2 gap-3">
        {[
          { label: 'ZKTeco / eSSL Push', metric: '0.8s latency', icon: Clock },
          { label: 'Geo-Fence Selfie', metric: '50m radius', icon: Globe },
          { label: 'Shift A · B · C', metric: 'Auto OT rules', icon: CalendarCheck },
          { label: 'Gate & Canteen', metric: 'Contract CLRA', icon: Building2 },
        ].map((tile) => {
          const Icon = tile.icon;
          return (
            <div
              key={tile.label}
              className="border-stroke-1 rounded-xl border bg-white p-4"
            >
              <Icon className="size-4 text-slate-500" />
              <p className="mt-2.5 text-sm font-semibold text-slate-900">{tile.label}</p>
              <p className="mt-0.5 text-sm text-slate-500">{tile.metric}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function WhatsappVernacularArtifact() {
  return (
    <div className="border-stroke-1 flex h-full flex-col justify-between rounded-2xl border bg-[#FAFBFD] p-5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <MessageSquare className="text-primary-600 size-4" />
          WhatsApp ESS &amp; Worker Mode
        </span>
        <span className="border-stroke-1 rounded-full border bg-white px-2.5 py-0.5 text-sm text-slate-600">
          6 Indian Languages
        </span>
      </div>

      <div className="my-4 space-y-3">
        <div className="border-stroke-1 ml-auto max-w-[82%] rounded-2xl rounded-tr-sm border bg-white px-4 py-2.5 text-sm text-slate-800">
          Send my December payslip PDF
        </div>
        <div className="border-stroke-1 max-w-[88%] rounded-2xl rounded-tl-sm border bg-white px-4 py-3 text-sm text-slate-700">
          <p className="font-semibold text-slate-900">Payslip_Dec_2026_Encrypted.pdf</p>
          <p className="mt-0.5 text-slate-500">
            Net Pay ₹48,650 · Verified via MasterHRMS ESS Bot
          </p>
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          {['English', 'தமிழ்', 'हिन्दी', 'తెలుగు', 'ಕನ್ನಡ', 'मराठी'].map((lang) => (
            <span
              key={lang}
              className="border-stroke-1 rounded-full border bg-white px-3 py-1 text-sm text-slate-700"
            >
              {lang}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function EnterpriseSecurityArtifact() {
  return (
    <div className="border-stroke-1 flex h-full flex-col justify-between rounded-2xl border bg-[#FAFBFD] p-5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <ShieldCheck className="text-primary-600 size-4" />
          Multi-Tenant Security Guard
        </span>
        <Lock className="size-4 text-slate-400" />
      </div>

      <div className="my-4 space-y-2.5">
        {[
          { label: 'Tenant Isolation Registry', value: 'Row-level enforced' },
          { label: 'Authentication & 2FA', value: 'TOTP + Passkey + SSO' },
          { label: 'Exit Session Revocation', value: 'Instant kill-switch' },
          { label: 'Audit Trail & Encryption', value: 'AES-256-GCM' },
        ].map((row) => (
          <div
            key={row.label}
            className="border-stroke-1 flex items-center justify-between rounded-xl border bg-white px-3.5 py-2.5 text-sm"
          >
            <span className="font-medium text-slate-900">{row.label}</span>
            <span className="text-slate-500">{row.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
