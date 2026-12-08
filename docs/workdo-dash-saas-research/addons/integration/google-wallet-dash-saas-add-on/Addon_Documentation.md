# Google Wallet — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/google-wallet-integration-in-dash-saas/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Google Wallet – WorkDo Dash SaaS Add-On Guide |
| **Guide Subtitle** | Learn how to configure and manage Google Wallet features in WorkDo Dash SaaS. |
| **Official Guide URL** | https://workdo.io/documents/google-wallet-integration-in-dash-saas/ |
| **Live Demo URL** | https://dash-demo.workdo.io/demo-login?addons=VCard,GoogleWallet |
| **Documented Sections** | 5 |
| **Documentation Word Count** | 333 words |
| **Embedded Workflow Screenshots** | 3 images |
| **Cross-Module References** | Account |
| **Detected UI Actions** | Create, View, Edit, Delete |

---

## 2. End-to-End Functional Flow Explanation

Prerequisite setup requires purchasing and installing the vCard Add-On first and provisioning a Google Wallet Issuer account plus Service Account JSON credentials in Google Cloud / Google Pay & Wallet Console. Inside WorkDo Dash SaaS, the admin opens Settings > Google Wallet, enters the Google Wallet Issuer ID, and uploads the Google Wallet JSON file (which can also be re-downloaded later if needed). Once configured, the user opens the sidebar, locates Google Wallet nested inside the vCard Add-On, and sees a compiled list of every business profile created in vCard—each paired with a generated digital card entry. Clicking Add to Google Wallet invokes the Google Wallet API to create/sign the pass and return a save flow so the user can securely store the digital business card in their mobile Google Wallet app for anytime, offline sharing.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Ensure vCard Add-On Installed and Business Profiles Created"] --> B["Enter Google Wallet Issuer ID and Upload JSON Key in Settings"]
  B --> C["Navigate to Sidebar vCard / Google Wallet"]
  C --> D["View List of Generated Digital Cards for vCard Businesses"]
  D --> E["Click Add to Google Wallet on Target Business Card"]
  E --> F["Sign Google Wallet Pass JWT via Service Account"]
  F --> G["Save and Access Business Card Offline in Google Wallet App"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Prerequisite Dependency Check | Admin installs Google Wallet Add-On without purchasing/activating the vCard Add-On | Checks for active vCard Add-On module dependency and business records | Cannot display or generate business cards until vCard is installed and at least one business profile exists |
| Google Wallet Credentials Upload | Admin enters Google Wallet Issuer ID and uploads the `.json` service account file in Settings > Google Wallet | Stores the Issuer ID and saves the service account JSON file on the server, enabling pass signing and exposing a download link | Activates Google Wallet pass issuance for the workspace and allows future retrieval of the uploaded JSON credential |
| vCard Business Listing | User opens vCard > Google Wallet from the sidebar | Queries all existing business entities owned by the workspace in the vCard module | Renders a unified listing of vCard businesses, each paired with a ready digital card entry and an Add to Google Wallet action button |
| Digital Business Card Pass Issuance | User clicks Add to Google Wallet for a specific business card | Constructs Google Wallet Generic Pass Class/Object payload from vCard metadata and signs an RS256 JWT using the uploaded Service Account private key | Redirects/opens the Google Wallet Save Pass link so the card is stored inside the user's mobile Google Wallet app under View My Digital Card |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Introduction

Google Wallet is a digital wallet integration section that allows you to add business cards from the vCard Add-On directly to Google Wallet. This section enables users to save and share digital business cards through Google’s wallet platform, making it easy to store and access contact information on mobile devices.

> [!NOTE]
> Note: This Add-On is dependent on the vCard Add-On, so you need to purchase it first.

### How to Install the Add-On?

To Set Up the Google Wallet Add-On, you can follow this link: Setup Add-On.

### How to use the Google Wallet Add-On?


#### Google Wallet Settings Configuration

- Go to the Settings and find Google Wallet. Enter the Google Wallet Issuer ID and upload the Google Wallet JSON file to connect your account. This will enable your system to integrate seamlessly with Google Wallet services. Once configured, use the sidebar to search for Google Wallet and access all available features.
- You can also download the uploaded JSON file.
- To generate your API credentials, follow the link below: https://workdo.io/documents/google-wallet-settings

- **UI Screenshot:** `google-wallet-dash1.webp` — google wallet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-wallet-dash/google-wallet-dash1.webp))

#### Google Wallet

- Once the Settings Configuration is complete, go to the sidebar and search for Google Wallet inside the vCard Add-On. This section allows you to manage and add your business cards to Google Wallet with ease.
- When you click on Google Wallet, you will see a list of all businesses you have created within the vCard Add-On. Each business will have its own card ready to be connected. From this list, simply select the business card you wish to add to Google Wallet.
- If you want to add any business card to Wallet, simply click on the Add to Google Wallet button. The system will process your request and securely add the selected business card to your Google Wallet account. This ensures that your card is digitally stored and ready to use at any time. After configuring the settings, you can click the Google Wallet button.
- Once the process is complete, open the Google Wallet app on your device to view the newly added card.

- **UI Screenshot:** `google-wallet-dash2.webp` — google wallet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-wallet-dash/google-wallet-dash2.webp))

- **UI Screenshot:** `google-wallet-dash3.webp` — google wallet ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-wallet-dash/google-wallet-dash3.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (3 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 6 product images and 3 documentation screenshots, the add-on has an intentionally lightweight two-screen UI: a compact Settings > Google Wallet upload form (Issuer ID input, JSON file uploader, and Download JSON button) and a streamlined vCard sub-page listing business cards with prominent Add to Google Wallet buttons. A major documentation/marketing discrepancy exists: the SEO H1 advertises 'Payment Integration for One-Tap Checkout', whereas the actual functional UI strictly handles vCard digital business card passes.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | Google Wallet Settings Configuration | `google-wallet-dash1.webp` | google wallet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-wallet-dash/google-wallet-dash1.webp) |
| 2 | Google Wallet | `google-wallet-dash2.webp` | google wallet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-wallet-dash/google-wallet-dash2.webp) |
| 3 | Google Wallet | `google-wallet-dash3.webp` | google wallet | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/dash-saas/google-wallet-dash/google-wallet-dash3.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 01 August 2025 | **Last Update:** 22 October 2026
- **Tracked Releases in Master Changelog:** 2
- **v8.5** (October 22nd 2026) [Updated]: Improved responsive UI & RTL in Google Wallet Add-on : Google Wallet Updated
- **v6.6** (August 6th 2025) [Added]: Add-on : Google Wallet Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Eliminate Downloadable Plaintext Service Account JSON Key Exposure

Explicitly allowing users to re-download the uploaded Google Cloud Service Account JSON private key from Settings creates a severe credential exfiltration vector if an admin session is compromised. Encrypt private keys at rest via KMS, store them write-only (show key fingerprint/service email only), and rotate via re-upload.

### 6.2 [UX & UI] Add Live Pass Preview, QR Code Embed, and Apple Wallet (.pkpass) Parity

iOS employees and clients cannot use Google Wallet passes natively. Add a visual pass card previewer (logo, brand color, QR barcode linking to the public vCard) and generate dual Google Wallet JWT + Apple Wallet `.pkpass` passes from the same card template, while correcting misleading 'Checkout Payment' marketing copy.

### 6.3 [Workflow & Automation] Push Live Pass Updates via Google Wallet PATCH API When Profile Data Changes

If an employee changes phone numbers, job titles, or leaves the company, previously saved Google Wallet cards become stale. Hook vCard/employee update events to automatically call the Google Wallet Pass Object PATCH API so saved cards refresh silently on users' phones (or transition to EXPIRED/INACTIVE on termination).

### 6.4 [Master HRMS Integration] Issue Official Digital Employee ID Badges & Visitor Passes to Google/Apple Wallet

Expand this architecture inside Master HRMS beyond marketing vCards: auto-issue cryptographically verifiable Digital Employee ID Badges (with employee photo, department, access QR/NFC barcode) upon onboarding, and auto-revoke/expire the wallet pass instantly upon employee offboarding.
