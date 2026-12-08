# Attendance — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/flutter-app-setup-handbook-a-step-by-step-installation-guide/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Flutter App Setup & Installation Guide |
| **Guide Subtitle** | Step-by-step guide to install, configure, and launch your Flutter application easily. |
| **Official Guide URL** | https://workdo.io/documents/flutter-app-setup-handbook-a-step-by-step-installation-guide/ |
| **Live Demo URL** | https://workdo.io/wp-content/themes/storefront-child/assets/images/mobile-apps/attendance-app-dash/attendance-app-dash.apk |
| **Documented Sections** | 23 |
| **Documentation Word Count** | 952 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Project, Assets |
| **Detected UI Actions** | Download, Edit, Generate, Delete |

---

## 2. End-to-End Functional Flow Explanation

Deployment begins with a developer following the Flutter App Setup & Installation Guide: installing the Flutter SDK and configuring Windows PATH (`flutter doctor`), generating Android `mipmap-*` and iOS `Assets.xcassets` icons, updating the app display name (`AndroidManifest.xml` and `info.plist`), refactoring Android `applicationId` (`build.gradle`) and iOS `Bundle Identifier` (Xcode `Runner.xcworkspace`), pointing `baseUrl` in `lib/utils/base_api/` to the WorkDo Dash SaaS server URL, and compiling release builds. At runtime, employees authenticate against their WorkDo tenant API to land on the attendance home screen. Throughout the workday, employees tap Check-In / Check-Out (multiple entries per day supported) to log attendance timestamps (with location/biometric validation where configured), browse real-time HR Announcements, inspect leave balances and submit Leave Requests for HR approval, and update profile or password settings—all synchronized back to WorkDo HRM and Payroll portals.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Flutter SDK, Icons, Bundle ID & Tenant baseUrl"] --> B["Build & Distribute White-Label Android/iOS Attendance App"]
  B --> C["Employee Authenticates Against WorkDo Dash SaaS API"]
  C --> D{"Select Mobile HR Workflow"}
  D -->|"Time Capture"| E["Tap Check-In/Out with Shift & GPS/Bio Validation"]
  D -->|"Time Off"| F["Check Leave Balances & Submit Leave Request"]
  D -->|"Updates & Profile"| G["Read HR Announcements or Edit Profile/Password"]
  E --> H["Sync Attendance & Leave Data to Web HRM & Payroll"]
  F --> H
  G --> H
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| Mobile Session Authentication | Employee launches the white-labeled Flutter app and logs in with workspace credentials | Calls configured `baseUrl` authentication endpoint, validates credentials and active employee status, and caches bearer session token locally | Opens the employee dashboard showing current shift/punch state, leave balance summary, and recent announcements |
| Multi-Punch Check-In / Check-Out Execution | Employee taps Check-In or Check-Out inside the Attendance screen | Captures device timestamp (and optional GPS coordinates/biometric verification), POSTs punch payload to the WorkDo HRM attendance API, and calculates elapsed work duration | Flips live punch button state (Clocked In / Clocked Out), appends the punch to daily attendance logs, and updates the web HR attendance portal in real time |
| Mobile Leave Request Submission | Employee selects leave type, date range, and reason in Leave Management and taps Submit | Validates remaining leave balance and date bounds via backend API and creates a Pending leave application | Displays the newly submitted request in mobile Leave History with Pending status and routes it to the HR/Manager approval queue |
| HR Announcement Sync & Profile Edit | HR publishes an announcement on the web portal, or employee updates contact info/password in Settings | Fetches unread HR announcements via API or persists validated profile/password mutations back to the user record | Renders instant company/department updates in the employee's mobile feed or confirms profile update success |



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
> **Visual UX Review:** With 8 product mockups and 2 Flutter setup screenshots, the mobile app presents a clean, touch-first Flutter card layout centered on a prominent Check-In/Check-Out timer hero card, bottom tab navigation across Attendance, Leave, Announcements, and Profile/Settings, and compact list cards for punch history and leave balances. Crucially, the official documentation covers only generic white-label Flutter build mechanics (reusing the same SDK/icon/baseUrl guide across all five Dash Mobile Apps—even leaving an `eCommerceGo SaaS` reference intact) rather than app-specific mobile UX screens or GPS/biometric setup instructions.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | eCommerceGo SaaS admin product base url reference | `ecommrcego-saas-ref.webp` | eCommrcego-SaaS-Ref | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/common/flutter-app-setup/ecommrcego-saas-ref.webp) |
| 2 | eCommerceGo SaaS admin product base url reference | `ecommercego_addon_siteurl.webp` | ecommercego_addon_siteurl | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/common/flutter-app-setup/ecommercego_addon_siteurl.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 10 April 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 3
- **v8.3** (September 23rd 2026) [Updated]: Improved responsive UI & RTL in Biometric Attendance Add-on : Biometric Attendance Updated
- **v8.2** (September 9th 2026) [Updated]: Improvements in Attendance Mobile App : Attendance Updated
- **v8.0** (August 14th 2026) [Updated]: UI Improvements in Biometric Attendance Add-on : Biometric Attendance Updated

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [Security & Compliance] Implement Server-Verified Geofencing, Mock-Location Detection & Device Binding

While marketing copy highlights fraud-resistant GPS geofencing and face/bio verification, client-side Flutter coordinates can easily be spoofed with fake-GPS apps without server-side attestation. Add Android Play Integrity / iOS App Attest checks, mock-location rejection, optional liveness-checked selfie capture, and per-employee device-ID binding with admin reset controls.

### 6.2 [Architecture & API] Replace Manual Source Editing with Multi-Tenant Dynamic Workspace Discovery & Offline Queueing

Forcing every SaaS tenant to install Flutter SDK, edit `lib/utils/base_api/baseUrl`, rename bundle IDs, and compile separate store binaries is unsustainable for SaaS scale. Ship a single signed store app with company workspace domain/QR login (or CI/CD Fastlane white-label pipelines), plus an encrypted SQLite offline punch queue that reconciles monotonic timestamps when field workers regain connectivity.

### 6.3 [Workflow & Automation] Add Manager Push-Approval Actions, Punch Regularization & Shift-Start Geofence Reminders

Field employees frequently forget to punch out, and managers need to approve leave/regularization requests on the go. Add local/push notifications 5 minutes before shift start/end, an in-app 'Request Missed Punch Correction' flow with reason/evidence, and one-swipe Manager Leave/Overtime approvals.

### 6.4 [Master HRMS Integration] Unify All Five Separate Flutter Apps Into One Modular Master HRMS Super-App

Maintaining five disconnected WorkDo mobile apps (Attendance, Project Management, Sales, Lead Management, Support Ticket) forces employees to install and log into multiple apps. In Master HRMS, build a single unified mobile companion whose navigation tabs dynamically activate based on each employee's RBAC permissions (Attendance, Leave, Payslips, Rotas, Approvals, HR Tickets, Projects, Notices).
