# Zita SMS — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Zita SMS |
| **Full Marketplace Title** | Zita SMS – Dash SaaS Add-On |
| **SEO Positioning Headline** | Zita SMS Gateway Integration for Customer Notifications |
| **Slug / Product ID** | `zita-sms-dash-saas-add-on` (WP ID: `21051`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #326 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 2 sales · 5/5 (1 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 06 March 2025 |
| **Last Updated** | 15 June 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/zita-sms-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/zitasms-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=ZitaSMS |
| **Captured Media Assets** | 5 Product Images · 2 Documentation Screenshots |
| **Documentation Depth** | 3 Sections · 388 Words |

---

## 2. Core Add-On Function

Connects WorkDo Dash SaaS to Zita SMS—a device/SIM-backed SMS gateway requiring a Zita SMS API Key and a paired Zita SMS Device identifier—so businesses can route automated event notifications across HRM, Accounting, CRM, Projects, Sales, Contracts, Zoom, and Appointments through their own local Android SIM/device plan rather than per-SMS cloud carrier aggregators. Priced at $39 (2 sales, updated June 2026), it provides an ultra-low-cost local SMS relay alternative for emerging-market and SMB workspaces.

### Primary Roles & Actors
- **SMB Workspace Admin**
- **IT / Device Gateway Maintainer**
- **Department Manager (HR, CRM, Projects)**
- **Employees & Local Clients (SMS Recipients)**

### Key Functional Capabilities
- System Settings > Zita SMS integration panel capturing Zita SMS API Key and paired Zita SMS Device identifier
- Device-backed SMS relay workflow leveraging a paired mobile/Android gateway app (evidenced by the Download action signal and Zita SMS Device credential)
- User phone-number prerequisite enforced when creating users to enable Zita SMS alerting
- Selective per-Add-On event notification triggers covering General, Accounting, HRM, CRM, Project, Sales, Contract, CMMS, Fleet, Zoom, and Appointment modules
- Real-time offline SMS alerting for task assignments, reminders, confirmations, and project updates utilizing existing local carrier SIM bundles

### Cross-Module Ecosystem Touchpoints
`HRM` · `Accounting` · `Account` · `CRM` · `Project` · `Sales` · `Contract` · `Zoom` · `Appointment`

---

## 3. High-Level Add-On Flow

Setup begins outside WorkDo by logging into Zita SMS, downloading and pairing the Zita SMS mobile/gateway device app to obtain an active Zita SMS Device ID, and generating a Zita SMS API Key. Inside WorkDo Dash SaaS, administrators confirm that phone numbers are populated during user creation, open Settings > System Settings > Zita SMS, paste the Zita SMS API Key and Zita SMS Device ID, and select which Add-Ons should emit SMS alerts. During live operations, whenever a toggled business action fires (such as assigning a task, logging a CRM lead, or sending an HR reminder), Dash SaaS submits the payload to the Zita SMS API targeting the configured Device ID, which pushes the message to the paired local SIM device for instant mobile dispatch.

```mermaid
flowchart TD
  A["Log In to Zita SMS and Pair Local SMS Gateway Device"] --> B["Copy Zita SMS API Key and Device ID"]
  B --> C["Ensure User Phone Numbers Added at Creation"]
  C --> D["Configure API Key Device ID and Toggles in Settings"]
  D --> E["Subscribed Module Event Triggers in Dash SaaS"]
  E --> F["API Queues SMS onto Paired Zita SMS Device"]
  F --> G["Paired SIM Device Dispatches SMS to Recipient"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Device & API Key Pairing | Admin enters Zita SMS API Key and Zita SMS Device ID under System Settings > Zita SMS and saves | Persists gateway API token and target physical/Android device identifier for workspace SMS routing | Binds Dash SaaS notifications to the specified Zita SMS relay device |
| Module Event Selection | Admin chooses which Add-Ons trigger SMS alerts | Stores per-module notification toggles across General, Accounting, HRM, CRM, Project, Sales, Contract, Zoom, and Appointment | Controls message volume dispatched through the paired SIM device to respect local carrier daily SMS limits |
| Device-Relayed SMS Dispatch | Enabled operational update fires (e.g., task reminder, client service update, HR alert) | Calls Zita SMS API with API Key, Device ID, recipient phone number, and alert text | Routes the message through the connected Zita SMS device onto the local mobile network in real time |
| Paired Device Offline / Carrier Throttle Edge Case | Event triggers while the paired Android/SIM gateway device is offline, uncharged, or hits carrier anti-spam throttling | Zita SMS queues or drops the dispatch depending on device heartbeat status | Without device health monitoring in Dash SaaS, administrators remain unaware of stalled SMS queues |


---

## 5. Changelog & Version History

- **Published:** 06 March 2025 | **Last Updated:** 15 June 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v7.4` | April 21st 2026 | Updated | Add-on : Zita SMS Updated |
| `v6.1` | March 21st 2025 | Added | Add-on : Zita SMS Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Architecture & API] Add Device Online Heartbeat Monitoring, Multi-Device Failover, and SIM Slot Selection**
   A single SIM-backed gateway device is a single point of failure (battery drain, Wi-Fi drop, carrier SIM block). Poll Zita's device status endpoint to render a live Online/Offline badge in Settings, allow configuring a secondary backup Device ID or cloud SMS fallback (e.g., Twilio/Plivo), and support Dual-SIM slot selection.

2. **[Workflow & Automation] Implement Outbound Rate-Pacing (Msgs/Minute) to Prevent Carrier SIM Suspension**
   Mobile carriers aggressively suspend consumer SIM cards that burst dozens of identical texts within seconds (e.g., when publishing company announcements or payroll alerts). Queue outbound Zita SMS calls with configurable pacing (e.g., 1 SMS every 5–10 seconds) and daily SIM send caps.

3. **[Security & Compliance] Enforce Strict Device Ownership Audit and Block Sensitive PII/OTP Over Unmanaged Consumer SIMs**
   Messages sent via an Android SIM gateway remain visible in the physical handset's Sent SMS app, exposing sensitive employee HR/salary notices to whoever holds the phone. Add policy warnings and restrict Zita SMS to non-confidential operational reminders while keeping confidential payroll/OTP traffic on cloud gateways.

4. **[Master HRMS Integration] Use Local SIM-Gateway Relay for Remote Field-Site Attendance & Shift Reminders in Low-Budget Regions**
   In Master HRMS deployments for rural factories, construction sites, or local SMBs with unlimited domestic SIM SMS bundles, allow branch-level Zita Device mapping so each physical office/plant sends local shift and gate-pass alerts from its own regional SIM number.
