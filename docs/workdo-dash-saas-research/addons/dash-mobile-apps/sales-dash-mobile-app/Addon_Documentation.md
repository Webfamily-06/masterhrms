# Sales — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/flutter-app-setup-handbook-a-step-by-step-installation-guide/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Flutter App Setup & Installation Guide |
| **Guide Subtitle** | Step-by-step guide to install, configure, and launch your Flutter application easily. |
| **Official Guide URL** | https://workdo.io/documents/flutter-app-setup-handbook-a-step-by-step-installation-guide/ |
| **Live Demo URL** | https://workdo.io/wp-content/themes/storefront-child/assets/images/mobile-apps/sales-app-dash/sales-app-dash.apk |
| **Documented Sections** | 23 |
| **Documentation Word Count** | 952 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Project, Assets |
| **Detected UI Actions** | Download, Edit, Generate, Delete |

---

## 2. End-to-End Functional Flow Explanation

After a developer configures and compiles the Flutter Sales Mobile App (installing Flutter SDK, replacing Android/iOS icons, customizing app name and package/bundle IDs, setting the WorkDo Dash SaaS `baseUrl` inside `lib/utils/base_api/`, and building APK/IPA packages), field sales reps sign into their workspace account. They open the central Sales Dashboard to monitor real-time counts across Accounts, Contacts, Opportunities, Quotes, Sales Orders, and Invoices. During customer visits or calls, reps navigate to the Opportunities page to review and update negotiation stages, open Quotes to check pending approvals and share accurate pricing, and monitor confirmed orders on the Sales Orders page from creation through fulfillment. Managers inspect Invoices, Quotes, and Sales Orders reports directly from mobile to evaluate conversion velocity, with all updates synced live to the WorkDo Sales and Accounting web modules.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Customize Flutter Branding, Package ID & Tenant baseUrl"] --> B["Compile & Distribute Sales Mobile App to Field Reps"]
  B --> C["Rep Logs In & Reviews Real-Time Sales KPI Dashboard"]
  C --> D["Track Account & Contact Pipelines on Opportunities Page"]
  D --> E["Review Quote Details & Follow Up Pending Approvals"]
  E --> F["Track & Manage Confirmed Sales Orders to Fulfillment"]
  F --> G["Drill Into Invoice, Quote & Sales Order Mobile Reports"]
  G --> H["Sync Order & Pipeline Telemetry Back to Web Sales & Accounting"]
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Sales Dashboard KPI Hydration | Sales rep or manager signs into the Sales Mobile App | Queries WorkDo Sales REST API for live entity totals (Users, Accounts, Contacts, Opportunities, Invoices, Sales Orders) and recent activity | Populates the centralized mobile command center cards with up-to-date commercial metrics |
| Opportunity Pipeline Progression | Rep opens the Opportunities page, selects a prospect deal, and updates stage or next-step details | Validates opportunity permissions and PATCH/POSTs updated stage metadata to the web Sales Add-On | Moves the opportunity forward in the pipeline view and refreshes stage metrics across web and mobile |
| Quote Review & Sales Order Tracking | Rep views pending Quotes or opens a Sales Order detail record to inspect status, line items, pricing, and tax | Fetches linked quote/order records, tax totals, and current approval/fulfillment status from ERP backend | Displays structured quote approval state and order fulfillment status ready for instant client follow-up |
| Mobile Sales Analytics Drill-Down | Sales manager opens the Reports section for Invoices, Quotes, or Sales Orders | Aggregates filtered revenue and document-volume metrics across the workspace | Renders mobile charts and summary breakdowns comparing quote conversion, order volume, and invoiced revenue |



---

## 3. Complete Screen-by-Screen Documentation Walkthrough

### Flutter Installation Guide:-


#### Step1:

Download flutter sdk flutter website -: https://docs.flutter.dev/get-started/install/windows

#### Step 2:

Unzip the downloaded folder and copy the folder path to the bin folder.

#### Step 3:

Open the Start menu, search for “Environment Variables,” and select “Edit” the system environment variables.

#### Step 4:

In the “System variables” section, scroll down and select the “Path” variable, then click “Edit”, Click “New” and add

#### Step 5:

The path to the bin directory inside the Flutter directory (e.g. C:\flutter\bin).

#### Step 6:

Open a new command prompt or terminal window.

- Run the command flutter –version to check if Flutter is installed properly.
- Run the command flutter doctor to check for any dependencies you may still need to install. Follow the instructions provided by the flutter doctor command to resolve any issues.

#### Step 7:

- You can use any text editor for Flutter development, but using an integrated development environment (IDE) like Visual Studio Code (VS Code) or Android Studio is recommended.
- Download and install Visual Studio Code or Android Studio.

> [!NOTE]
> Note:- if you are using an Android studio you can easily create a build APK there are many features and it is recommended by the Flutter team.

### Change the App icon in Android & iOS

The app launch icon is the icon that appears on our device’s home screen when we launch our app. It is a great way to brand and make our app stand out.

#### Implementation

We can follow the instructions given below to change the application launch icon.

#### Prepare the custom app icons

To generate different-sized icons for both Android and iOS simultaneously, we can follow these steps.

1. Visit the website App Icon.
2. Upload our icon image by clicking the “Upload your app icon” button.
3. Tick the iPhone and Android options checkboxes to generate icons for both platforms.
4. Click on the Generate button, and this website will automatically create different-sized icons for Android and iOS.
5. It will generate a zip folder named AppIcons with Android, Assets. xcassets named folders, app store, and Play Store icons.

#### Adding icons in Android

To update the app icon on the Android platform of our Flutter project, we can follow these steps.

1. We can open our Flutter project in our preferred code editor or IDE.
2. Locate the android/app/src/main/res directory within our project.
3. Inside the res directory, we will find multiple mipmap-* folders.
4. Replace these mipmap-* folders with the corresponding mipmap-* folders from the downloaded AppIcons zip file.
5. Once we have replaced the folders, the new app icon resources will be in place for the Android platform.

#### Adding icons in iOS

To update the app icon in the iOS platform of our Flutter project, follow these steps.

1. Navigate to the ios/Runner/ directory in our Flutter project.
2. Locate the Assets. xcassets folder within the Runner directory.
3. Delete the existing Assets. xcassets folder.
4. Now, open the folder where we have downloaded the new app icon assets (let’s assume it’s named AppIcon).
5. Copy the Assets. xcassets folder from the AppIcon folder.
6. Paste the copied Assets. xcassets folder into the ios/Runner/ directory of our Flutter project.

### Change the App name in Android & iOS


#### Implementation

We can follow the instructions given below to change the application name.

#### Change the app name in the Android

To update the app name on the Android platform of our Flutter project, we can follow these steps.

1. We can open our Flutter project in our preferred code editor or IDE.
2. Locate the android/app/src/main/AndroidManifest.xml directory within our project.
3. Inside the AndroidManifest.xml file, we will find the android: label and replace its value with the new app name.
4. Run the flutter clean command in the terminal.
5. Run flutter pub get command in the terminal.
6. Completely stop and run your app.

#### Change the app name in iOS

To update the app icon in the iOS platform of our Flutter project, follow these steps.

1. Navigate to iOS>Runner and open the info.plist file.
2. Find the key named CFBundleName and replace the string value (below it) to reflect the new app name.
3. Run the flutter clean command in the terminal.
4. Run flutter pub get command in the terminal.
5. Completely stop and run your app.

### Change App package name in Android & iOS


#### Implementation

We can follow the instructions given below to change the application name.

#### Change app name in Android

To update the app name on the Android platform of our Flutter project, we can follow these steps.

1. We can open our Flutter project in our preferred code editor or IDE.
2. Locate the android/app/build.gradle directory within our project.
3. Inside the build.gradle file, we will find applicationId and copy its value.
4. Go to menu bar, select edit option, and go to Find>Replace in file, in this pop-up, first field paste value and second field add new package name.
5. Then click the Replace All button.
6. Run flutter clean command in the terminal.
7. Run flutter pub get command in the terminal.
8. Completely stop and run your app.

#### Change app name in iOS

To update the app icon in the iOS platform of our Flutter project, follow these steps.

1. Navigate to ios folder and open in finder.
2. In ios folder, open Runner.xcworkspace in Xcode.
3. Go to Runner/Signing & Capability, and we will find Bundle Identifier and replace its value with the new package name.
4. Run flutter clean command in the terminal.
5. Run flutter pub get command in the terminal.
6. Completely stop and run your app.

### Change BaseUrl in Project

- We can open our Flutter project in our preferred code editor or IDE.
- Locate the lib/utils/base_api/ file within our project.
- Replace your web url with the baseUrl variable value.
- If you have purchased the EcommerceGo Saas product, you can skip the video and follow the screenshots below for base URL replacement.

### eCommerceGo SaaS admin product base url reference

- **UI Screenshot:** `ecommrcego-saas-ref.webp` — eCommrcego-SaaS-Ref ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/common/flutter-app-setup/ecommrcego-saas-ref.webp))

- **UI Screenshot:** `ecommercego_addon_siteurl.webp` — ecommercego_addon_siteurl ([View Image](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/common/flutter-app-setup/ecommercego_addon_siteurl.webp))


---

## 4. Visual Flow & Documentation Screenshot Inventory (2 screenshots)

> [!TIP]
> **Visual UX Review:** Backed by 8 product screenshots and 2 generic Flutter setup screenshots, the Sales app presents a KPI-dense home dashboard with six core entity summary cards, dedicated tabbed lists for Opportunities, Quotes, and Sales Orders with color-coded status pills, and visual reporting charts. Like Attendance, its marketing bullets reference advanced field features (route planner, geotagged check-ins, offline access, mobile e-sign) whose operational configuration is not yet documented in the shared Flutter setup guide.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | eCommerceGo SaaS admin product base url reference | `ecommrcego-saas-ref.webp` | eCommrcego-SaaS-Ref | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/common/flutter-app-setup/ecommrcego-saas-ref.webp) |
| 2 | eCommerceGo SaaS admin product base url reference | `ecommercego_addon_siteurl.webp` | ecommercego_addon_siteurl | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/common/flutter-app-setup/ecommercego_addon_siteurl.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 25 June 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 14
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Sales Add-on : Sales Updated
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Sales Agent Add-on : Sales Agent Updated
- **v8.2** (September 9th 2026) [Updated]: Improvements in Sales Mobile App : Sales Updated
- **v8.2** (September 9th 2026) [Updated]: UI Improvements in Sales Add-on : Sales Updated
- **v8.1** (August 26th 2026) [Updated]: UI Improvements in Sales Add-on : Sales Updated
- **v7.9** (July 23rd 2026) [Updated]: UI Improvements in Sales Agent Add-on : Sales Agent Updated
- **v7.6** (May 29th 2026) [Updated]: Add-on : Sales Updated
- **v6.5** (July 14th 2025) [Updated]: Add-on : Sales Updated

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Add One-Tap Mobile Quote-to-Order Conversion, PDF WhatsApp/Email Sharing & Field E-Signature

Field reps frequently close deals face-to-face at a client site. Enable generating branded Quote/Order PDFs directly from the mobile app, sharing them via native iOS/Android share sheet (WhatsApp/Email), capturing on-glass customer signature via WorkDo's Signature API, and converting Approved Quotes to Sales Orders with one tap.

### 6.2 [Architecture & API] Implement Offline-First Catalog & Order Draft Sync with Live Inventory Checks

Field sales teams visiting warehouses or rural customer sites routinely lose cellular signal. Persist cached Product/Price/Tax catalogs locally in encrypted storage with an offline Draft Quote/Order queue that verifies real-time Warehouse stock levels upon reconnect before committing orders.

### 6.3 [UX & UI] Add Tap-to-Call/Email/Maps Actions & Voice-to-Text Call Note Capture

Typing detailed meeting summaries on a smartphone keyboard slows rep adoption. Add one-tap native phone dialer, email, and GPS navigation links on Account/Contact cards plus post-call voice dictation prompts that log structured call outcomes automatically.

### 6.4 [Master HRMS Integration] Connect Verified Field Sales Visits, Territory Mileage & Closed Orders to HR Commissions & Expenses

In Master HRMS, pair geotagged field sales check-ins and closed Sales Orders directly with employee Attendance (verifying field workdays), automated Mileage/Travel Expense claims, and real-time Sales Commission payroll calculations.
