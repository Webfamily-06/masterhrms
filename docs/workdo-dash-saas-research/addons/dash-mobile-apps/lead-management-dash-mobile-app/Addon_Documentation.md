# Lead Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/flutter-app-setup-handbook-a-step-by-step-installation-guide/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Flutter App Setup & Installation Guide |
| **Guide Subtitle** | Step-by-step guide to install, configure, and launch your Flutter application easily. |
| **Official Guide URL** | https://workdo.io/documents/flutter-app-setup-handbook-a-step-by-step-installation-guide/ |
| **Live Demo URL** | https://workdo.io/wp-content/themes/storefront-child/assets/images/mobile-apps/lead-management-app-dash/lead-management-app-dash.apk |
| **Documented Sections** | 23 |
| **Documentation Word Count** | 952 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Project, Assets |
| **Detected UI Actions** | Download, Edit, Generate, Delete |

---

## 2. End-to-End Functional Flow Explanation

Engineers first brand and compile the LeadsGo Flutter project following the shared Flutter setup guide (installing Flutter SDK, updating Android/iOS app icons, display names, package/bundle IDs, pointing `baseUrl` in `lib/utils/base_api/` to the WorkDo Dash SaaS backend, and building mobile packages). Upon signing in, BDRs land on the Dashboard to inspect total leads, total users, the Leads-by-Stage bar graph, and newly arrived leads. Switching to the Lead Management screen lets reps create new prospects (e.g., from trade shows or field visits), update lead info, and filter lists by Stage. Opening any prospect loads the Lead Profile displaying email, phone, stage, follow-up date, and creation date, from which reps create and assign follow-up Tasks and review or log chronological Activities (calls, emails, meetings, notes)—keeping the web CRM Lead pipeline synchronized continuously.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Build Branded LeadsGo Flutter App Linked to Tenant baseUrl"] --> B["BDR Logs In & Views KPI Counts + Leads-by-Stage Bar Graph"]
  B --> C["Browse Recently Created Leads or Filter All Leads by Stage"]
  C --> D["Create New Lead or Open Detailed Lead Profile"]
  D --> E["Inspect Email, Phone, Stage & Follow-Up Date"]
  E --> F["Create, Assign & Complete Lead-Specific Follow-Up Tasks"]
  E --> G["Log & Review Chronological Calls, Emails, Meetings & Notes"]
  F --> H["Advance Pipeline Stage & Sync Live with Web CRM Module"]
  G --> H
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Pipeline Stage Bar Graph Load | BDR opens the LeadsGo mobile dashboard | Fetches aggregate user count, total lead count, counts grouped by CRM lead stage, and latest created leads from backend API | Renders top KPI cards, a Leads-by-Stage bar chart highlighting pipeline bottlenecks, and a tap-to-open Recently Created Leads list |
| Stage-Based Lead Filtering & Creation | Rep selects a specific Stage filter chip/dropdown or submits the Create Lead form | Queries CRM leads filtered by `stage_id` or inserts a new lead record assigned to the active pipeline | Updates the scrollable lead list immediately to display matching stage prospects or appends the newly captured lead |
| Lead Profile & Follow-Up Task Binding | Rep opens a Lead Profile and creates/assigns a follow-up Task with due date | Persists a task linked to `lead_id` and assigned user ID in the CRM backend | Appends the task inside the Lead Profile's Task tab and makes it visible across web CRM and mobile task lists |
| Activity Timeline Logging | Rep records a call, email, meeting, or note against an active lead | Appends a timestamped activity entry linked to the lead and actor user | Updates the Lead Profile Activity stream chronologically so managers and teammates see complete engagement history |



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
> **Visual UX Review:** With 8 product mockups and 2 Flutter setup screenshots, LeadsGo adopts a focused four-area mobile workflow: a visual Dashboard led by a Leads-by-Stage bar graph and Recent Leads cards, a stage-filterable Lead list screen, and a tabbed Lead Profile consolidating contact metadata, per-lead Tasks, and chronological Activity history. Notably, it shares the exact same separate-binary Flutter distribution model as the Sales Mobile App despite overlapping closely with Sales Opportunities.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | eCommerceGo SaaS admin product base url reference | `ecommrcego-saas-ref.webp` | eCommrcego-SaaS-Ref | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/common/flutter-app-setup/ecommrcego-saas-ref.webp) |
| 2 | eCommerceGo SaaS admin product base url reference | `ecommercego_addon_siteurl.webp` | ecommercego_addon_siteurl | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/common/flutter-app-setup/ecommercego_addon_siteurl.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 06 May 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 1
- **v8.2** (September 9th 2026) [Updated]: Improvements in Lead Management Mobile App : Lead Management Updated

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Workflow & Automation] Add One-Tap Lead-to-Deal Conversion, Business Card OCR & Push Follow-Up Alarms

Reps can track follow-up dates and activities on mobile, yet lack camera-based business card / QR scanning for instant trade-show lead creation, local/push reminders when a lead's `follow-up date` arrives, and a one-tap 'Convert Lead to Deal' button matching the web CRM API.

### 6.2 [Architecture & API] Merge Lead Management (LeadsGo) and Sales Mobile Apps Into One Unified Mobile CRM

Splitting B2B Lead nurturing (`lead-management-dash-mobile-app`) from Accounts/Opportunities/Quotes/Orders (`sales-dash-mobile-app`) forces sales reps to buy, brand, compile, and switch between two $39 apps to work a single prospect from Lead to Closed-Won Order. Consolidate both into a single CRM/Sales module inside a unified platform mobile app.

### 6.3 [UX & UI] Enable Swipe-to-Call/WhatsApp with Automatic Call-Outcome Logging Prompt

Speed up BDR call blitzes by adding swipe-right quick actions on Lead list cards (Call, WhatsApp, Email) that automatically trigger a 2-tap 'Log Call Outcome & Next Follow-Up Date' sheet upon returning to the app.

### 6.4 [Master HRMS Integration] Adapt Pipeline, Stage-Bar-Chart & Activity-Timeline Pattern for Mobile Candidate Sourcing & Recruiting

The LeadsGo mobile UX (Stage Bar Graph -> Filtered List -> Rich Profile with Follow-Up Date -> Tasks -> Call/Email/Interview Activity Timeline) maps 1:1 onto Recruitment Candidate Pipelining. In Master HRMS, repurpose this exact mobile UX architecture so Recruiters and Hiring Managers can triage applicants, log screening calls, and advance interview stages from their phones.
