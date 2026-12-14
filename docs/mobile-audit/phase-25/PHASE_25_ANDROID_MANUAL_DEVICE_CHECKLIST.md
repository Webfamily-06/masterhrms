# MASTERHRMS Phase 25 — Android Manual Device Certification Checklist

**Target Binary:** Rebuilt Signed Release APK/AAB (`versionName 2.0.6`, `versionCode 7+`, `com.masterhrms.app`) containing Phase 24 & Phase 25 fixes  
**Developer Instructions:** Execute each scenario interactively on a physical Android device (or rebuilt emulator) against isolated QA/staging accounts. **Do not mark PASS without observed UI/API evidence.**

| Test ID | Category | Test Scenario | Preconditions | Test Steps | Expected Result | Actual Result | Status (`Pass`/`Fail`/`Blocked`) | Screenshot / Log Evidence | Defect Ref |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `AND-AUTH-01` | Authentication | HR Admin login | Fresh install, HR Admin QA account | Enter HR Admin email/password -> Sign In | Redirects to HR workspace dashboard; `/api/v1/auth/me` & `/mobile/bootstrap` succeed | _Pending developer test_ | _Pending_ | | |
| `AND-AUTH-02` | Authentication | HR Manager login | HR Manager QA account | Sign in as HR Manager | Loads scoped HR modules only; restricted admin routes hidden | _Pending developer test_ | _Pending_ | | |
| `AND-AUTH-03` | Authentication | Employee login | Standard Employee QA account | Sign in as Employee | Loads ESS tabs (`Home`, `Attendance`, `Requests`, `Explore`, `Profile`); HR portal hidden | _Pending developer test_ | _Pending_ | | |
| `AND-AUTH-04` | Authentication | Department Manager login | Manager QA account | Sign in as Manager | Manager Hub & team approvals appear; HR Admin screens stay blocked | _Pending developer test_ | _Pending_ | | |
| `AND-AUTH-05` | Authentication | Invalid login rejection | Login screen | Submit wrong password | Clear error banner displayed; HTTP `401`; no navigation to tabs | _Pending developer test_ | _Pending_ | | |
| `AND-AUTH-06` | Authentication | MFA / OTP flow | Account with 2FA enabled | Sign in -> enter invalid OTP, then valid OTP | Invalid OTP rejected; valid OTP completes session creation | _Pending developer test_ | _Pending_ | | |
| `AND-AUTH-07` | Authentication | Forgot password flow | Unauthenticated | Tap "Forgot password?" -> submit email | Reset OTP flow executes without layout clipping | _Pending developer test_ | _Pending_ | | |
| `AND-AUTH-08` | Authentication | Session refresh & cold relaunch | Active logged-in session | Force-close app -> reopen | SecureStore chunks restore session seamlessly without plaintext fallback | _Pending developer test_ | _Pending_ | | |
| `AND-AUTH-09` | Authentication | Logout & privacy cleanup | Logged in + prior searches | Open Profile -> Sign Out -> restart | Token wiped, search history cleared (`DEF-24-03`), lands on `/auth/login` | _Pending developer test_ | _Pending_ | | |
| `AND-AUTH-10` | Authentication | Device session revocation | Logged in on Android | Revoke session from Web/Admin -> tap Refresh | Mobile intercepts revocation -> clears token -> shows session expired | _Pending developer test_ | _Pending_ | | |
| `AND-RBAC-01` | Authorization | HR Admin permissions | Logged in as HR Admin | Browse HR modules & create/view record | Authorized HR modules load and mutate per server grants | _Pending developer test_ | _Pending_ | | |
| `AND-RBAC-02` | Authorization | Employee data isolation | Logged in as Employee | Attempt deep link `masterhrms://hr/employees/emp-2` | Guard redirects back to `/(tabs)/home`; API returns `403` | _Pending developer test_ | _Pending_ | | |
| `AND-RBAC-03` | Authorization | Manager team scope | Logged in as Manager | Open Manager Hub; probe non-team employee URL | Team data visible; out-of-scope record returns `403` | _Pending developer test_ | _Pending_ | | |
| `AND-RBAC-04` | Authorization | Payroll access restriction | Logged in as Employee & HR with `hrm.payroll` DENY | Deep link `masterhrms://hr/payroll/runs` | Blocked by `MobileRouteGuard` & `403 HR_ROLE_REQUIRED`; self payslip allowed | _Pending developer test_ | _Pending_ | | |
| `AND-RBAC-05` | Authorization | Roles management restriction | Employee / Manager | Deep link `masterhrms://hr/settings/roles` | Redirected away; `apps` / `explore` omits role builder | _Pending developer test_ | _Pending_ | | |
| `AND-RBAC-06` | Authorization | Add-on entitlement disable/restore | Org A disables `ai-document` or `smart-attendance` | Relaunch/pull-to-refresh mobile app | Module disappears from navigation & direct URL returns denied | _Pending developer test_ | _Pending_ | | |
| `AND-RBAC-07` | Authorization | Super Admin mobile block | Super Admin account | Attempt login on mobile app | Login/bootstrap blocked (`super_admin_blocked` status screen) | _Pending developer test_ | _Pending_ | | |
| `AND-EMP-01` | Employee | Attendance check-in / check-out | Active Employee, shift assigned | Punch In -> verify timer -> Punch Out | Server records timestamps; UI updates state cleanly | _Pending developer test_ | _Pending_ | | |
| `AND-EMP-02` | Employee | Leave request submission | Active Employee | Open Apply Leave -> pick dates -> submit | Request created, appears in Leave History | _Pending developer test_ | _Pending_ | | |
| `AND-EMP-03` | Employee | Leave balance accuracy | Employee with leave quotas | Open Leave Balance | Balances match CMS web portal | _Pending developer test_ | _Pending_ | | |
| `AND-EMP-04` | Employee | Payslip access & PDF view | Employee with published payslip | Open My Payroll -> select payslip | Displays net pay breakdown and payslip viewer | _Pending developer test_ | _Pending_ | | |
| `AND-EMP-05` | Employee | Documents & acknowledgements | Employee documents present | Open My Documents -> view/acknowledge | Document renders; acknowledgement persists | _Pending developer test_ | _Pending_ | | |
| `AND-EMP-06` | Employee | My Tasks | Employee assigned tasks | Open Tasks & To-do -> update status | Task transition saves to backend | _Pending developer test_ | _Pending_ | | |
| `AND-EMP-07` | Employee | Calendar | Calendar events present | Open Calendar -> inspect & add event | Events sync with backend | _Pending developer test_ | _Pending_ | | |
| `AND-EMP-08` | Employee | Chat (DM, Group, Call) | Two QA accounts | Send text, attachment, initiate voice/video call | Real-time delivery + Live/Call UI works across mobile/web | _Pending developer test_ | _Pending_ | | |
| `AND-EMP-09` | Employee | Notifications (read/clear/unread) | Notifications present | Open Notification Center -> mark read / clear | Syncs across Mobile and Web cleanly | _Pending developer test_ | _Pending_ | | |
| `AND-EMP-10` | Employee | Profile & change request | Active Employee | Open Profile -> submit change request | Validation & submission succeed | _Pending developer test_ | _Pending_ | | |
| `AND-HR-01` | HR Portal | Employee Directory search/filter | HR Admin | Open People -> search & filter department | Accurate pagination & filtered list | _Pending developer test_ | _Pending_ | | |
| `AND-HR-02` | HR Portal | Employee Dossier view/edit | HR Admin | Open employee profile -> inspect tabs | Dossier sections load; authorized edits persist | _Pending developer test_ | _Pending_ | | |
| `AND-HR-03` | HR Portal | Attendance roster review | HR Admin | Open HR Attendance module | Daily team attendance logs & filters match CMS | _Pending developer test_ | _Pending_ | | |
| `AND-HR-04` | HR Portal | Shift management | HR Admin | View/manage shift rules & swap requests | Shift definitions load cleanly | _Pending developer test_ | _Pending_ | | |
| `AND-HR-05` | HR Portal | Leave approval | Pending employee leave | Approve/Reject pending leave | Status transitions; employee sees update | _Pending developer test_ | _Pending_ | | |
| `AND-HR-06` | HR Portal | Timesheets review | Pending timesheets | Open `/hr/timesheets` -> review/approve | Approval updates backend cleanly | _Pending developer test_ | _Pending_ | | |
| `AND-HR-07` | HR Portal | Payroll runs access | Payroll-authorized HR | Open `/hr/payroll/runs` & variable inputs | Year filter & run history load without error | _Pending developer test_ | _Pending_ | | |
| `AND-HR-08` | HR Portal | Reports & analytics | HR Admin | Open HR Reports & People AI | Metrics match web API values | _Pending developer test_ | _Pending_ | | |
| `AND-HR-09` | HR Portal | Documents & templates | HR Admin | Open HR Documents / Letters | Templates/envelopes list and open | _Pending developer test_ | _Pending_ | | |
| `AND-HR-10` | HR Portal | Announcements broadcast | HR Admin | Create/view announcement | Appears on Employee home & notification feed | _Pending developer test_ | _Pending_ | | |
| `AND-MGR-01` | Manager | Manager Hub overview | Department Manager | Open `/ess/manager-hub` | Team KPIs & direct-report shortcuts appear | _Pending developer test_ | _Pending_ | | |
| `AND-MGR-02` | Manager | Direct reports roster | Manager with reports | Open Direct Reports list | Lists only assigned reports | _Pending developer test_ | _Pending_ | | |
| `AND-MGR-03` | Manager | Team attendance | Manager | Open Team Attendance | Displays scoped team statuses | _Pending developer test_ | _Pending_ | | |
| `AND-MGR-04` | Manager | Leave approvals | Pending report leave | Approve/Reject in Manager queue | Decision persists; queue updates | _Pending developer test_ | _Pending_ | | |
| `AND-MGR-05` | Manager | Timesheet approvals | Pending report timesheet | Approve/Reject timesheet | Backend updates status cleanly | _Pending developer test_ | _Pending_ | | |
| `AND-MGR-06` | Manager | Team permissions boundary | Manager | Try accessing HR Roles or Settings | Denied by route guard & backend `403` | _Pending developer test_ | _Pending_ | | |
| `AND-NAT-01` | Native | Camera capture (selfie / receipt) | Camera permission granted, then denied | Capture selfie or receipt; test denied prompt handling | Captures cleanly when allowed; recoverable rationale when denied | _Pending developer test_ | _Pending_ | | |
| `AND-NAT-02` | Native | Photo gallery picker | Storage/Media permission | Pick receipt/avatar from gallery | Upload succeeds without crash | _Pending developer test_ | _Pending_ | | |
| `AND-NAT-03` | Native | Document picker | Local PDF/DOCX file | Attach PDF in chat or claim | File uploads with accurate MIME & filename | _Pending developer test_ | _Pending_ | | |
| `AND-NAT-04` | Native | File viewer & sharing | Existing payslip/document | Preview document & tap Share sheet | Native Android viewer/chooser opens | _Pending developer test_ | _Pending_ | | |
| `AND-NAT-05` | Native | GPS location check | Location permission granted/denied | Check coordinate capture in Smart Punch | Returns lat/lng when allowed; blocks gracefully when denied | _Pending developer test_ | _Pending_ | | |
| `AND-NAT-06` | Native | Geofence attendance verification | Branch geofence configured | Punch inside vs outside geofence | Inside succeeds; outside blocked with distance error | _Pending developer test_ | _Pending_ | | |
| `AND-NAT-07` | Native | QR verification | Valid Digital ID QR / scanner | Scan QR badge or verify token | Resolves active employee verification payload | _Pending developer test_ | _Pending_ | | |
| `AND-NAT-08` | Native | Biometric unlock | Biometric enrolled on Android | Enable biometrics -> background 35s -> reopen | Prompts system fingerprint/biometric -> unlocks securely | _Pending developer test_ | _Pending_ | | |
| `AND-NAT-09` | Native | Push notifications | FCM token registered + app backgrounded | Trigger announcement / call push | Notification & Live Alert / CallStyle displays reliably | _Pending developer test_ | _Pending_ | | |
| `AND-NAT-10` | Native | Offline mode & network recovery | Airplane mode toggle | Open offline screens -> toggle network back ON | `ErrorState` with Retry recovers cleanly once online | _Pending developer test_ | _Pending_ | | |
| `AND-NAT-11` | Native | Deep links (unauth vs auth) | App killed | Run `masterhrms://hr/payroll/runs` logged out vs logged in | Logged out redirects to `/auth/login`; logged in obeys RBAC | _Pending developer test_ | _Pending_ | | |
