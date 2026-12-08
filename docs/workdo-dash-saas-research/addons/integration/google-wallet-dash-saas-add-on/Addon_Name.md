# Google Wallet — Add-On Overview & Strategic Profile

> **Companion Research Files:** [Addon_Detail.md](./Addon_Detail.md) · [Addon_Documentation.md](./Addon_Documentation.md) · [Master Add-Ons Index](../../../ADDONS_MASTER_LIST.md)

## 1. Identity & Marketplace Metadata

| Attribute | Value |
| --- | --- |
| **Add-On Name** | Google Wallet |
| **Full Marketplace Title** | Google Wallet – Dash SaaS Add-On |
| **SEO Positioning Headline** | Google Wallet Payment Integration for One-Tap Checkout |
| **Slug / Product ID** | `google-wallet-dash-saas-add-on` (WP ID: `25172`) |
| **Primary Category** | Integration (`integration`) |
| **All Categories** | Integration |
| **Catalog Popularity Rank** | #279 of 328 |
| **Price** | $39 |
| **Sales & Rating** | 6 sales · 5/5 (2 reviews) |
| **Pre-Required** | WorkDo Dash SaaS |
| **Published Date** | 01 August 2025 |
| **Last Updated** | 22 October 2026 |
| **Official Product Page** | https://workdo.io/product/dash-saas-add-ons/google-wallet-dash-saas-add-on/ |
| **Official Documentation** | https://workdo.io/documents/google-wallet-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=VCard,GoogleWallet |
| **Captured Media Assets** | 6 Product Images · 3 Documentation Screenshots |
| **Documentation Depth** | 5 Sections · 333 Words |

---

## 2. Core Add-On Function

Extends the WorkDo Dash SaaS vCard Add-On by generating and issuing Google Wallet digital business card passes from existing vCard business profiles, allowing professionals to save and share contact cards offline directly from the Android/mobile Google Wallet app. Priced at $39 (6 sales, recently updated in v8.5 Oct 2026 for responsive/RTL UI), it strictly depends on the vCard Add-On—notably contradicting its marketplace SEO headline ('Google Wallet Payment Integration for One-Tap Checkout'), as it functions exclusively as a Digital Business Card Pass issuer rather than a payment gateway.

### Primary Roles & Actors
- **Company Workspace Admin**
- **vCard Business Profile Owner / Employee**
- **External Networking Contact (Digital Card Viewer)**

### Key Functional Capabilities
- Google Wallet Settings configuration under Settings > Google Wallet requiring Google Wallet Issuer ID and uploaded Google Cloud Service Account JSON key file
- Downloadable backup action for the previously uploaded Google Wallet JSON credentials file
- Direct dependency integration nested inside the vCard Add-On sidebar menu listing every created vCard business as a ready-to-issue digital card
- One-click Add to Google Wallet pass generation converting vCard business details into a signed Google Wallet Generic/Business Card pass
- Offline-ready mobile storage accessible via View My Digital Card inside the recipient's Google Wallet app, with v8.5 responsive and RTL UI enhancements

### Cross-Module Ecosystem Touchpoints
`Account`

---

## 3. High-Level Add-On Flow

Prerequisite setup requires purchasing and installing the vCard Add-On first and provisioning a Google Wallet Issuer account plus Service Account JSON credentials in Google Cloud / Google Pay & Wallet Console. Inside WorkDo Dash SaaS, the admin opens Settings > Google Wallet, enters the Google Wallet Issuer ID, and uploads the Google Wallet JSON file (which can also be re-downloaded later if needed). Once configured, the user opens the sidebar, locates Google Wallet nested inside the vCard Add-On, and sees a compiled list of every business profile created in vCard—each paired with a generated digital card entry. Clicking Add to Google Wallet invokes the Google Wallet API to create/sign the pass and return a save flow so the user can securely store the digital business card in their mobile Google Wallet app for anytime, offline sharing.

```mermaid
flowchart TD
  A["Ensure vCard Add-On Installed and Business Profiles Created"] --> B["Enter Google Wallet Issuer ID and Upload JSON Key in Settings"]
  B --> C["Navigate to Sidebar vCard / Google Wallet"]
  C --> D["View List of Generated Digital Cards for vCard Businesses"]
  D --> E["Click Add to Google Wallet on Target Business Card"]
  E --> F["Sign Google Wallet Pass JWT via Service Account"]
  F --> G["Save and Access Business Card Offline in Google Wallet App"]
```

---

## 4. System Responses & Behavioral Outputs

| Workflow Stage | Trigger / User Input | System Processing | System Response & Output |
| --- | --- | --- | --- |
| Prerequisite Dependency Check | Admin installs Google Wallet Add-On without purchasing/activating the vCard Add-On | Checks for active vCard Add-On module dependency and business records | Cannot display or generate business cards until vCard is installed and at least one business profile exists |
| Google Wallet Credentials Upload | Admin enters Google Wallet Issuer ID and uploads the `.json` service account file in Settings > Google Wallet | Stores the Issuer ID and saves the service account JSON file on the server, enabling pass signing and exposing a download link | Activates Google Wallet pass issuance for the workspace and allows future retrieval of the uploaded JSON credential |
| vCard Business Listing | User opens vCard > Google Wallet from the sidebar | Queries all existing business entities owned by the workspace in the vCard module | Renders a unified listing of vCard businesses, each paired with a ready digital card entry and an Add to Google Wallet action button |
| Digital Business Card Pass Issuance | User clicks Add to Google Wallet for a specific business card | Constructs Google Wallet Generic Pass Class/Object payload from vCard metadata and signs an RS256 JWT using the uploaded Service Account private key | Redirects/opens the Google Wallet Save Pass link so the card is stored inside the user's mobile Google Wallet app under View My Digital Card |


---

## 5. Changelog & Version History

- **Published:** 01 August 2025 | **Last Updated:** 22 October 2026
- **Master Changelog Source:** https://workdo.io/changelog/workdo-dash-saas-open-source-erp-with-multi-workspace/

| Dash SaaS Version | Release Date | Change Type | Changelog Entry |
| --- | --- | --- | --- |
| `v8.5` | October 22nd 2026 | Updated | Improved responsive UI & RTL in Google Wallet Add-on : Google Wallet Updated |
| `v6.6` | August 6th 2025 | Added | Add-on : Google Wallet Added |

---

## 6. Architectural & Flow Improvement Suggestions (Master HRMS Roadmap)

1. **[Security & Compliance] Eliminate Downloadable Plaintext Service Account JSON Key Exposure**
   Explicitly allowing users to re-download the uploaded Google Cloud Service Account JSON private key from Settings creates a severe credential exfiltration vector if an admin session is compromised. Encrypt private keys at rest via KMS, store them write-only (show key fingerprint/service email only), and rotate via re-upload.

2. **[UX & UI] Add Live Pass Preview, QR Code Embed, and Apple Wallet (.pkpass) Parity**
   iOS employees and clients cannot use Google Wallet passes natively. Add a visual pass card previewer (logo, brand color, QR barcode linking to the public vCard) and generate dual Google Wallet JWT + Apple Wallet `.pkpass` passes from the same card template, while correcting misleading 'Checkout Payment' marketing copy.

3. **[Workflow & Automation] Push Live Pass Updates via Google Wallet PATCH API When Profile Data Changes**
   If an employee changes phone numbers, job titles, or leaves the company, previously saved Google Wallet cards become stale. Hook vCard/employee update events to automatically call the Google Wallet Pass Object PATCH API so saved cards refresh silently on users' phones (or transition to EXPIRED/INACTIVE on termination).

4. **[Master HRMS Integration] Issue Official Digital Employee ID Badges & Visitor Passes to Google/Apple Wallet**
   Expand this architecture inside Master HRMS beyond marketing vCards: auto-issue cryptographically verifiable Digital Employee ID Badges (with employee photo, department, access QR/NFC barcode) upon onboarding, and auto-revoke/expire the wallet pass instantly upon employee offboarding.
