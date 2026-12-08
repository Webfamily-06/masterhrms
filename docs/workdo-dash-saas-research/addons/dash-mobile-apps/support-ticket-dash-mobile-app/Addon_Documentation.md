# Support Ticket — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/flutter-app-setup-handbook-a-step-by-step-installation-guide/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Flutter App Setup & Installation Guide |
| **Guide Subtitle** | Step-by-step guide to install, configure, and launch your Flutter application easily. |
| **Official Guide URL** | https://workdo.io/documents/flutter-app-setup-handbook-a-step-by-step-installation-guide/ |
| **Live Demo URL** | https://workdo.io/wp-content/themes/storefront-child/assets/images/mobile-apps/support-ticket-app-dash/support-ticket-app-dash.apk |
| **Documented Sections** | 23 |
| **Documentation Word Count** | 952 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Project, Assets |
| **Detected UI Actions** | Download, Edit, Generate, Delete |

---

## 2. End-to-End Functional Flow Explanation

Setup follows WorkDo's Flutter App Setup & Installation Guide—installing Flutter SDK, generating Android/iOS icons, renaming app titles and Android `applicationId`/iOS `Bundle Identifier`, updating `baseUrl` in `lib/utils/base_api/` to point at the WorkDo Dash SaaS instance running the Support Ticket Add-On, and compiling the mobile app. Once signed in, on-call or remote agents open the Tickets tab to view incoming queues, filter cases, create new tickets, read customer descriptions, post replies/attachments, and update ticket statuses. Agents and leads can also jump to the Knowledge Base tab to draft, edit, or prune troubleshooting articles, or open the FAQ tab to create, update, or remove common Q&A pairs—immediately updating both the web admin helpdesk and the customer-facing self-service support portal.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Install Web Support Ticket Add-On & Build Flutter Mobile App"] --> B["Support Agent Authenticates Against Tenant baseUrl"]
  B --> C{"Choose Mobile Helpdesk Module"}
  C -->|"Tickets"| D["View Ticket List, Create Case, Post Replies & Update Status"]
  C -->|"Knowledge Base"| E["Create, Edit or Delete Troubleshooting KB Articles"]
  C -->|"FAQs"| F["Create, Edit or Delete Self-Service FAQ Entries"]
  D --> G["Sync Real-Time Replies & Content to Web Portal & Customers"]
  E --> G
  F --> G
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Mobile Ticket Queue Retrieval & Creation | Support agent opens the Tickets tab or submits a new ticket from mobile | Authenticates via bearer token against the Support Ticket API, retrieves paginated ticket lists or persists newly created case with category and status | Renders interactive ticket cards with current status badges and immediately reflects new cases across web and mobile helpdesks |
| On-The-Go Ticket Triage & Reply | Agent opens a ticket detail screen, composes a reply or attaches a photo, and transitions ticket status (e.g., Open -> In Progress -> Resolved) | Appends staff-attributed reply message and attachment to the ticket thread and updates status in the backend database | Updates the conversation thread immediately on both the agent's app and the customer's web frontend ticket tracker |
| Mobile Knowledge Base Article CRUD | Agent creates, edits, or deletes a Knowledge Base article inside the mobile KB section | Validates article title, category, and body content and executes backend persistence mutation | Refreshes the mobile KB list and publishes/removes the article live on the public Support Ticket portal |
| Mobile FAQ Maintenance | Support lead adds, edits, or deletes an FAQ entry via the FAQ management screen | Persists updated question/answer pair to the Support Ticket FAQ table | Updates the centralized FAQ directory on both mobile and web self-service pages instantly |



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
> **Visual UX Review:** Illustrated by 8 product screenshots and 2 generic Flutter setup screenshots, the mobile app structures helpdesk work cleanly into three core tabs: Tickets (list, create, threaded detail/reply), Knowledge Base (article list and editor), and FAQs (Q&A list and editor). As with all five Dash Mobile Apps, the documentation omits mobile runtime UX guides and push-notification setup (Firebase `google-services.json` / APNs certificates) despite marketing copy promising push notifications and offline drafts.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | eCommerceGo SaaS admin product base url reference | `ecommrcego-saas-ref.webp` | eCommrcego-SaaS-Ref | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/common/flutter-app-setup/ecommrcego-saas-ref.webp) |
| 2 | eCommerceGo SaaS admin product base url reference | `ecommercego_addon_siteurl.webp` | ecommercego_addon_siteurl | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/common/flutter-app-setup/ecommercego_addon_siteurl.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 14 May 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 4
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Support Ticket Add-on : Support Ticket Updated
- **v8.2** (September 9th 2026) [Updated]: Improvements in Support Ticket Mobile App : Support Ticket Updated
- **v5.4** (November 20th 2024) [Updated]: Add-on : Support Ticket Updated
- **v1.2** (Jun 23th 2023) [Added]: Add-on : SupportTicket Added

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Add Push Notifications for New/Replied Tickets, Private Internal Notes & Canned Reply Macros

Typing long technical answers on mobile keyboards is slow, and agents need instant alerts when VIP tickets arrive. Document and implement FCM/APNs push notifications wired to ticket assignment and customer replies, distinguish yellow 'Internal Private Notes' from public customer replies, and add one-tap Canned Macros plus 'Insert KB Article Link' shortcuts inside the reply composer.

### 6.2 [UX & UI] Support Offline Reply Drafts, Image Annotation Markup & Collision Detection

Two agents opening the same urgent ticket simultaneously on mobile and web risk sending duplicate conflicting replies. Add live 'Agent X is currently viewing/typing' collision indicators, local offline draft autosave when signal drops, and quick screenshot redaction/arrow markup before attaching images.

### 6.3 [Architecture & API] Enforce Dynamic Ticket Field Schema Parity & Role-Scoped KB/FAQ Authoring

Because the web Support Ticket Add-On allows admins to define arbitrary custom Ticket Fields and disable KB/FAQ portals, the mobile app must dynamically fetch the tenant's Ticket Field schema and feature flags at runtime rather than hardcoding static fields—and hide KB/FAQ CRUD tabs from junior agents who lack publishing rights.

### 6.4 [Master HRMS Integration] Power Dual-Mode Mobile HR Service Desk (Employee Case Submission + HR Specialist Resolution)

The current Flutter app is strictly agent-centric. In Master HRMS, make mobile ticketing dual-persona: employees submit HR/Payroll/IT inquiries with photo evidence (e.g., damaged laptop, expense receipt error) and track status right inside the Master HRMS app, while HR Specialists receive push alerts to triage and resolve confidential HR cases with SLA countdown badges.
