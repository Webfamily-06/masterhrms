# Project Management — Complete Add-On Documentation & Flow Specification

> **Companion Research Files:** [Addon_Name.md](./Addon_Name.md) · [Addon_Detail.md](./Addon_Detail.md) · [Official Documentation Guide](https://workdo.io/documents/flutter-app-setup-handbook-a-step-by-step-installation-guide/)

## 1. Documentation Metadata & Coverage

| Metric | Value |
| --- | --- |
| **Official Guide Title** | Flutter App Setup & Installation Guide |
| **Guide Subtitle** | Step-by-step guide to install, configure, and launch your Flutter application easily. |
| **Official Guide URL** | https://workdo.io/documents/flutter-app-setup-handbook-a-step-by-step-installation-guide/ |
| **Live Demo URL** | https://workdo.io/wp-content/themes/storefront-child/assets/images/mobile-apps/project-management-app-dash/project-management-app-dash.apk |
| **Documented Sections** | 23 |
| **Documentation Word Count** | 952 words |
| **Embedded Workflow Screenshots** | 2 images |
| **Cross-Module References** | Project, Assets |
| **Detected UI Actions** | Download, Edit, Generate, Delete |

---

## 2. End-to-End Functional Flow Explanation

Technical administrators white-label and compile the Flutter app using the standard Flutter Installation Guide—setting up Flutter SDK, swapping Android/iOS launch icons, editing `AndroidManifest.xml`/`info.plist` app names and `build.gradle`/Xcode bundle identifiers, configuring the WorkDo Dash SaaS server URL inside `lib/utils/base_api/`, and building Android/iOS packages. Once installed, users authenticate into the Project Management command center to inspect top KPI counters (projects, tasks, bugs, users), project distribution pie charts, and pending task lists. Navigating to the Projects tab lets managers filter Ongoing, On-Hold, and Finished projects or create a new project directly from mobile. Tapping any project opens Project Details to review milestones and open the visual Taskboard to track and advance tasks by stage, while the Settings tab allows profile updates, password resets, RTL switching, or account deletion—synchronizing continuously with the web Project module.

### Workflow Architecture Diagram

```mermaid
flowchart TD
  A["Configure Flutter Branding, Package ID & API baseUrl"] --> B["Deploy App & Authenticate into Mobile PMO Dashboard"]
  B --> C["Inspect KPI Counts, Project Pie Chart & Task List"]
  C --> D{"Select Mobile PMO Screen"}
  D -->|"Projects"| E["Filter Ongoing/On-Hold/Finished or Create Project"]
  D -->|"Project Detail"| F["View Milestones & Stage-Based Taskboard"]
  D -->|"Settings"| G["Edit Profile, Change Password, Toggle RTL or Delete Account"]
  E --> H["Sync Project & Task Updates with Web Project Add-On"]
  F --> H
```

### System Response & State Transition Matrix

| Workflow Stage | Trigger / Action | Internal Processing | Expected System Response & Output |
| --- | --- | --- | --- |
| PMO Dashboard Telemetry Load | Authenticated user opens the mobile app home screen | Calls Project Management REST endpoints to aggregate totals for projects, tasks, bugs, and assigned users plus status breakdowns | Renders four metric counters, an interactive project-status pie chart, and the user's prioritized task list |
| Mobile Project Listing & Creation | Project Manager switches between Ongoing, On-Hold, and Finished filters or submits the Create Project mobile form | Filters project list payload or POSTs new project attributes to the backend workspace | Refreshes the project cards immediately and reflects newly created projects across web and mobile clients |
| Project Detail & Taskboard Drill-Down | Team member taps a project card and switches to Milestones or Taskboard views | Fetches milestone schedules, bug summaries, and stage-grouped task cards for the selected project ID | Displays milestone progress items and a stage-categorized mobile taskboard for live task monitoring |
| Account Management & RTL Direction Switch | User edits profile details, toggles RTL support, or confirms Delete Account on the Settings screen | Persists profile updates or executes soft/hard account deletion on backend, and dynamically flips Flutter `TextDirection` locale layout for RTL | Immediately re-renders screens in right-to-left layout (for Arabic/Hebrew locales) or completes secure account update/deactivation |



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
> **Visual UX Review:** With 8 product screenshots and 2 generic Flutter setup screenshots, the mobile app combines a data-rich Dashboard (KPI cards, pie chart, scrollable task list) with status-filtered project cards, milestone lists, horizontal/categorized taskboard lanes, and a clean Settings screen featuring an explicit RTL switch and Apple/Google-required Delete Account control. Note a minor marketing copy quirk mentioning 'newsletter templates' on the Project Detail page, highlighting that product copy would benefit from tighter alignment with actual screens.

| # | Documentation Section | Screenshot File | Alt Text | Image Link |
| --- | --- | --- | --- | --- |
| 1 | eCommerceGo SaaS admin product base url reference | `ecommrcego-saas-ref.webp` | eCommrcego-SaaS-Ref | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/common/flutter-app-setup/ecommrcego-saas-ref.webp) |
| 2 | eCommerceGo SaaS admin product base url reference | `ecommercego_addon_siteurl.webp` | ecommercego_addon_siteurl | [View Screenshot](https://workdo.io/wp-content/themes/storefront-child/assets/images/documents/common/flutter-app-setup/ecommercego_addon_siteurl.webp) |

---

## 5. Changelog Verification Summary

- **Published:** 26 April 2024 | **Last Update:** 09 September 2026
- **Tracked Releases in Master Changelog:** 1
- **v8.2** (September 9th 2026) [Updated]: Improvements in Project Management Mobile App : Project Management Updated

---

## 6. Engineering Suggestions to Improve This Add-On Flow

### 6.1 [UX & UI] Add Mobile Touch Drag-and-Drop on Taskboards, Inline Task Comments, Checklists & File Camera Upload

Field teams and managers reviewing taskboards on mobile need fast one-handed interaction: long-press drag-and-drop between task stages, quick `@mention` comment threads, photo upload straight from device camera for site/bug proof, and a one-tap Timesheet timer start/stop button per task.

### 6.2 [Workflow & Automation] Enable Deep-Linked Push Notifications for Task Assignments, Bug Mentions & Overdue Milestones

Without real-time FCM/APNs push alerts that deep-link straight to a specific Task or Bug detail view, mobile project tracking becomes purely reactive. Trigger configurable push notifications whenever a task is assigned, moved to QA, commented on, or approaching deadline.

### 6.3 [Architecture & API] Add Offline Read Caching, Optimistic Stage Updates & CI/CD Parameterized Flavors

Like the other Dash Mobile Apps, requiring manual IDE search-and-replace of `baseUrl` and `applicationId` slows releases across versions (v8.2+). Parameterize builds via `--dart-define` / Flutter flavors and add local Drift/SQLite caching so users can review project briefs and tasks during flights or poor connectivity.

### 6.4 [Master HRMS Integration] Connect Mobile Project Time Logs & Utilization Directly to HRM Timesheets & Overtime

In Master HRMS, link mobile Project task hours directly into employee Attendance & Timesheet approvals so billable project effort logged on mobile automatically reconciles against daily attendance hours, cost centers, and project-bonus calculations.
