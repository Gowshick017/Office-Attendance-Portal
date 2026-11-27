# AttendFlow AI – Software Requirement Specification (SRS) & Project Planning Document
## Phase 1: Planning, Requirements Analysis, System Architecture & Business Logic

**Document Version:** 1.0.0  
**Status:** Approved Architectural Baseline  
**Prepared For:** Engineering, Product, HR, and Information Security Stakeholders  
**Next Phase:** Phase 2 – UI/UX Design & Website Structure  

---

## Table of Contents
1. [Project Introduction](#1-project-introduction)
2. [Problem Statement](#2-problem-statement)
3. [Project Objectives](#3-project-objectives)
4. [User Roles and Permissions](#4-user-roles-and-permissions)
5. [Functional Requirements (FR)](#5-functional-requirements-fr)
6. [Non-Functional Requirements (NFR)](#6-non-functional-requirements-nfr)
7. [Complete Feature List & MoSCoW Prioritization](#7-complete-feature-list--moscow-prioritization)
8. [Attendance Business Logic & Policy Engine](#8-attendance-business-logic--policy-engine)
9. [Employee Workflow & Interaction Model](#9-employee-workflow--interaction-model)
10. [Admin Workflow & Governance Model](#10-admin-workflow--governance-model)
11. [AI Agent Orchestration & Conversational Workflows](#11-ai-agent-orchestration--conversational-workflows)
12. [High-Level System Architecture](#12-high-level-system-architecture)
13. [Technology Stack Rationale](#13-technology-stack-rationale)
14. [Security, Compliance & Data Privacy](#14-security-compliance--data-privacy)
15. [Project Scope, Deliverables & Expected Outcomes](#15-project-scope-deliverables--expected-outcomes)

---

## 1. Project Introduction

**AttendFlow AI** is an enterprise-grade, artificial intelligence-powered employee attendance and timekeeping platform designed to replace legacy punch clocks, brittle biometric scanners, and manual spreadsheet trackers. By embedding conversational AI into modern web technologies, AttendFlow AI allows corporate personnel to log attendance, verify work hours, submit leave requests, and inquire about their punctuality through natural language.

Simultaneously, human resource administrators gain a centralized, real-time command dashboard delivering granular visibility over organizational presence, punctuality metrics, department-level compliance, automated audit logs, and instant report generation.

---

## 2. Problem Statement

Corporate attendance management faces four critical operational bottlenecks:

1. **Hardware Friction & Maintenance Overhead:** Traditional biometric systems (fingerprint readers and optical facial scanners) suffer frequent hardware failures, hygiene issues, and long queue bottlenecks during peak morning arrival windows.
2. **Regulatory & Privacy Liabilities:** Storing biometric templates (fingerprint hashes or facial vector embeddings) introduces severe legal exposure under regulations such as GDPR (Article 9 - Special Category Data), BIPA, and CCPA, where breaches lead to heavy statutory penalties.
3. **Buddy Punching & Time Theft:** Systems relying on physical RFID cards, magnetic badges, or shared terminals enable employees to record attendance on behalf of absent colleagues.
4. **Friction-Heavy Self-Service:** Traditional enterprise portals present convoluted multi-tier navigation trees, discouraging employees from checking in promptly, applying for advance leave, or tracking their accumulated work hours.

AttendFlow AI solves these challenges by combining **zero-biometric authenticated user sessions** with an **intelligent conversational agent** backed by a **server-authoritative timekeeping engine**.

---

## 3. Project Objectives

The core objectives of the AttendFlow AI platform are:

- **Automated Attendance Lifecycle:** Eliminate manual timekeeping, sign-in sheets, and punch card reconciliations through an end-to-end automated software workflow.
- **Conversational AI Interface:** Enable employees to check in, check out, query work history, and request leave through a natural language chatbot interface.
- **Biometric-Free, Zero-Trust Identity:** Enforce robust identity verification strictly through authenticated employee credentials (email/password with Argon2id hashing and secure HttpOnly JWT session tokens). **Biometrics, facial recognition, and fingerprint hardware are strictly prohibited.**
- **Real-Time Administrative Oversight:** Provide supervisors and HR managers with live presence tracking, department rosters, anomaly alerts, and attendance analytics.
- **Precision Timekeeping:** Accurately calculate check-in, check-out, late arrivals, early departures, net working hours, and overtime using server-side UTC timestamps synchronized via NTP.
- **Automated Absence & Incomplete Shift Sweeps:** Automatically detect and flag un-checked-in personnel at designated cutoff hours and remediate missing checkouts overnight.
- **Comprehensive Reporting & Exportability:** Generate downloadable daily, weekly, and monthly attendance reports in CSV, XLSX, and PDF formats.
- **Intelligent Workforce Analytics:** Provide AI-driven summaries of punctuality trends, department attendance health, and absenteeism patterns.

---

## 4. User Roles and Permissions

AttendFlow AI defines two primary human user roles with mutually exclusive permission boundaries:

### 4.1 Employee Role
Standard corporate employees whose working hours, punctuality, and leaves are managed.
- **Authentication:** Secure self-service login via corporate email and password.
- **Personal Dashboard:** Real-time visibility into today's check-in status, current active duration, monthly attendance calendar, accumulated working hours, and leave balances.
- **AI Chatbot Interaction:** Natural language check-in, check-out, status queries (*"How many hours have I worked this week?"*), and leave requests (*"I need sick leave tomorrow"*).
- **Timekeeping History:** Paginated list and calendar visualization of past attendance records, punctuality status, and calculated overtime.
- **Leave Application:** Submit leave requests with specific types (Casual, Sick, Paid, Unpaid), date spans, and justifications; track review status.
- **Attendance Correction Requests:** Submit formal adjustment petitions for missing check-outs or legitimate timing discrepancies.
- **Personal Reports:** Export personal monthly timesheets in PDF or CSV formats.

### 4.2 Admin Role
HR Executives, People Operations Managers, and System Administrators responsible for workforce governance.
- **Administrative Portal:** High-level executive dashboard showing live headcount metrics: Total Active, Present (On-Time), Present (Late), Absent, and On-Leave.
- **Employee Lifecycle Management:** Create, view, update, deactivate, or reactivate employee profiles; assign roles and departments.
- **Department & Shift Configuration:** Define departments, assign department heads, and link attendance policies.
- **Attendance Policy Management:** Configure office start/end times, grace period minutes, standard working hours, lunch break deductions, and automated absence cutoff thresholds.
- **Live Attendance Monitoring:** Real-time stream of all employee check-ins and check-outs across the organization with instant filtering.
- **Leave Desk:** Centralized approval/rejection queue for pending employee leave requests with optional reviewer remarks.
- **Attendance Correction Desk:** Review and validate employee timestamp adjustment petitions with full audit trail logging.
- **Enterprise Reporting Engine:** Generate and export multi-department attendance reports across custom date ranges.
- **Audit & AI Observability Log:** Read-only chronological inspection of all system mutations, admin actions, and conversational AI tool executions.

---

### 4.3 Detailed Role-Permission Matrix

| Resource / Action | Employee Role | Admin Role | System / Automated Cron |
| :--- | :---: | :---: | :---: |
| **User Authentication (Login, Logout, Token Refresh)** | Read / Execute | Read / Execute | - |
| **Personal Profile (View Profile, Change Password)** | Read / Update (Self) | Read / Update (Self) | - |
| **AI Chatbot Conversation (Mark Attendance, Inquire)** | Execute (Self) | Execute (Self) | - |
| **Check-In / Check-Out Actions** | Create (Self) | Create (Self) | - |
| **View Personal Attendance History** | Read (Self) | Read (Self) | - |
| **Submit Attendance Correction Request** | Create (Self) | Create (Self) | - |
| **Submit Leave Application** | Create / Cancel (Self)| Create (Self) | - |
| **View Personal Leave Status & Balances** | Read (Self) | Read (Self) | - |
| **Download Personal Attendance Reports** | Read / Export (Self) | Read / Export (Self) | - |
| **View Real-Time Organization Presence Dashboard** | Denied | Read | - |
| **View Organization-Wide Attendance Records** | Denied | Read / Filter | - |
| **Manage Employees (Add, Edit, Deactivate)** | Denied | Create / Read / Update | - |
| **Manage Departments & Policy Assignments** | Denied | Create / Read / Update | - |
| **Configure Office Schedules & Grace Periods** | Denied | Read / Update | - |
| **Approve / Reject Leave Applications** | Denied | Update | - |
| **Approve / Reject Attendance Corrections** | Denied | Update | - |
| **Generate & Export Company Attendance Reports** | Denied | Read / Export | - |
| **Inspect AI Agent Activity & Tool Execution Logs** | Denied | Read | Append Only |
| **Inspect System Audit Logs** | Denied | Read | Append Only |
| **Trigger Daily Absence Sweeper** | Denied | Trigger Manual | Automated Execute |
| **Trigger Nightly Missing Checkout Sweeper** | Denied | Trigger Manual | Automated Execute |

---

## 5. Functional Requirements (FR)

| Requirement ID | Module | Specification | Verification Criterion |
| :--- | :--- | :--- | :--- |
| **FR-AUTH-01** | Authentication | The system shall authenticate employees and admins using email and password. | Passwords verified via Argon2id; invalid credentials return HTTP 401. |
| **FR-AUTH-02** | Session Mgmt | The system shall issue signed, short-lived JWTs (15 min) in HttpOnly cookies alongside refresh tokens. | Access tokens cannot be accessed via JavaScript (`document.cookie`). |
| **FR-AUTH-03** | RBAC Enforcement | The system shall restrict administrative endpoints exclusively to accounts with the `ADMIN` role. | Non-admin token accessing `/admin/*` returns HTTP 403 Forbidden. |
| **FR-ATT-01** | Check-In | The system shall allow an authenticated employee to record a daily check-in. | Check-in timestamp generated by server in UTC; work date locked to local day. |
| **FR-ATT-02** | Late Detection | The system shall flag check-ins past shift start plus grace period as `LATE`. | Check-in at 09:10:01 AM for a 09:00:00 start with 10m grace marked `LATE`. |
| **FR-ATT-03** | Check-In Idempotency| The system shall prevent multiple initial check-ins for the same employee on the same calendar date. | Duplicate check-in attempts return HTTP 409 Conflict with conversational alert. |
| **FR-ATT-04** | Check-Out | The system shall allow an authenticated employee with an active check-in to record a check-out. | Timestamp recorded; system validates check-out time is greater than check-in time. |
| **FR-ATT-05** | Hours Calculation | The system shall calculate gross hours and net hours (deducting lunch if eligible). | Gross duration minus lunch break (1 hr for $\ge 5$ hr shift) computed accurately. |
| **FR-ATT-06** | Early Departure | The system shall flag check-outs occurring before the configured shift end time as `EARLY_DEPARTURE`. | Check-out at 05:15 PM for an 06:00 PM shift end sets `is_early_departure = True`. |
| **FR-ATT-07** | Absence Sweeper | The system shall execute a scheduled job at the cutoff hour to mark un-checked-in employees as `ABSENT`. | At 11:30 AM, employees without check-in and without approved leave marked `ABSENT`. |
| **FR-ATT-08** | Incomplete Sweeper| The system shall execute a nightly sweep at 11:59 PM to flag unclosed sessions as `MISSING_CHECKOUT`. | Records with check-in and NULL check-out updated to `MISSING_CHECKOUT`. |
| **FR-ATT-09** | Corrections | The system shall allow employees to submit correction requests for incomplete/disputed records. | Creates pending record; admin approval updates attendance and generates audit log. |
| **FR-AI-01** | NLU Intent Engine | The AI chatbot shall parse natural language inputs to determine intent (Check-in, Check-out, Inquiry, Leave). | Intent classified with structured arguments; unrecognized inputs handled gracefully. |
| **FR-AI-02** | Tool Execution | The AI chatbot shall execute attendance actions strictly by invoking verified backend tool functions. | AI calls internal API passing verified session `user_id`; direct DB access blocked. |
| **FR-AI-03** | Conversational Leave| The AI chatbot shall extract leave parameters (type, start, end, reason) from conversation. | Prompts user for missing fields before submitting structured payload. |
| **FR-ADM-01** | Employee Mgmt | Admins shall be able to create, edit, deactivate, and view employee records. | Deactivated employees immediately lose login capability and session validity. |
| **FR-ADM-02** | Policy Config | Admins shall be able to update office working hours, grace periods, and cutoff times. | Updated policy applies to subsequent attendance evaluations dynamically. |
| **FR-REP-01** | Report Generation | Admins shall be able to generate and download filtered attendance reports in CSV, XLSX, and PDF. | Generated reports match selected date range, department, and punctuality filters. |

---

## 6. Non-Functional Requirements (NFR)

### 6.1 Performance & Latency
- **API Response Latency:** 95% of standard CRUD requests (attendance lookups, profile data) must respond in $\le 120\text{ ms}$.
- **Chatbot Round-Trip Latency:** Natural language processing and response generation via `gpt-4o-mini` must deliver the first streamed token within $1.2\text{ seconds}$ and complete within $2.5\text{ seconds}$.
- **Database Query Efficiency:** Attendance queries for monthly views must execute in $< 50\text{ ms}$ leveraging composite B-tree indexes on `(user_id, work_date)`.

### 6.2 Scalability & Concurrency
- **Concurrent Peak Load:** The system must handle peak 09:00 AM check-in bursts of at least 500 requests per minute without dropped connections or degradation.
- **Horizontal Elasticity:** FastAPI backend stateless application tier must be capable of multi-instance scaling behind a load balancer.

### 6.3 Security & Integrity
- **Zero-Biometric Compliance:** Complete avoidance of biometric identifiers, facial feature points, or fingerprint templates.
- **Cryptographic Standards:** Passwords hashed with Argon2id ($m=65536, t=3, p=4$); tokens signed with cryptographic keys (HS256 or RS256); all traffic forced over TLS 1.3.
- **Audit Immutability:** Audit log records must be append-only with no programmatic API for deletion or arbitrary update.

### 6.4 Reliability & Availability
- **System Uptime:** Target service availability of $99.9\%$ during designated company operating hours.
- **Data Durability:** Continuous write-ahead logging (WAL) and automated daily snapshots for PostgreSQL database instances.

### 6.5 Usability & Accessibility
- **Responsive Layout:** Complete UI functionality accessible across standard desktop displays (1920x1080), laptops (1366x768), and mobile web browsers (iOS Safari, Android Chrome).
- **Accessibility Standards:** High contrast color ratios and ARIA attributes adhering to WCAG 2.1 Level AA.

---

## 7. Complete Feature List & MoSCoW Prioritization

### 7.1 Feature Breakdown by Category

```
+---------------------------------------------------------------------------------------------------------+
|                                    ATTENDFLOW AI FEATURE TAXONOMY                                       |
+---------------------------------------------------------------------------------------------------------+
| [1. Core Platform]         [2. Attendance Engine]        [3. AI Assistant]                              |
| - Email/Password Auth      - Server-side UTC Clock       - Natural Language Check-in/out                |
| - JWT & Refresh Rotation   - Late Arrival Detection      - Working Hours Query                          |
| - Employee Dashboard       - Early Departure Detection   - Conversational Leave Form                    |
| - Admin Control Console    - Net Hours (Lunch Deduction) - Monthly Attendance Breakdown                 |
| - Employee Directory       - Duplicate Punch Shield      - Natural Language HR Insights                 |
|                            - 11:30 AM Absence Sweeper                                                   |
|                            - 11:59 PM Missing Out Sweeper                                               |
|                            - Correction Dispute Workflow                                                |
|                                                                                                         |
| [4. Admin Governance]      [5. Notifications]            [6. Reporting & Analytics]                     |
| - Department Management    - Check-in/out Toast Banner   - Multi-format Export (CSV, XLSX, PDF)         |
| - Policy Threshold Config  - Punctuality Chat Alert      - Real-Time Present/Absent Roster              |
| - Leave Decision Desk      - Incomplete Shift Reminder   - Department Punctuality Comparison            |
| - Audit Trail Log          - Leave Status Update Alert   - Anomaly & Trend Analytics                    |
| - AI Observability Viewer                                                                               |
+---------------------------------------------------------------------------------------------------------+
```

### 7.2 MoSCoW Prioritization Matrix

| Category | Must Have (P0 - MVP Foundation) | Should Have (P1 - Core Production) | Nice to Have (P2 - Future Enhancement) |
| :--- | :--- | :--- | :--- |
| **Authentication & RBAC** | • Argon2id password authentication<br>• HttpOnly JWT session tokens<br>• Role-separated access boundaries | • Password reset email flow<br>• Account lockout after 5 failed tries | • Multi-Factor Authentication (TOTP)<br>• Single Sign-On (Google Workspace/SAML) |
| **Attendance Operations** | • Conversational check-in & check-out<br>• Direct UI 1-click check-in/out<br>• Server UTC timestamp validation<br>• Grace period late calculation<br>• Duplicate check-in prevention | • Automated 11:30 AM absence sweep<br>• Automated 11:59 PM missing checkout sweep<br>• Attendance correction request workflow<br>• Net work hours (lunch deduction) | • Geofenced IP subnet validation<br>• Multiple scheduled shifts (rotational/night)<br>• Automatic overtime compensation tracking |
| **AI Assistant** | • Intent recognition for check-in/out<br>• Tool calling with session context injection<br>• Conversational error handling | • Conversational leave submission<br>• Attendance history & summary queries<br>• Punctuality advice & streak tracking | • Natural language executive reporting<br>• Voice-to-text chat interaction<br>• Slack / Microsoft Teams bot integration |
| **Admin & Reporting** | • Real-time presence summary dashboard<br>• Employee list with status toggles<br>• Basic CSV attendance export | • Department management module<br>• Attendance policy editor<br>• Leave approval & rejection desk<br>• Immutable audit log viewer | • Advanced PDF analytics report generator<br>• Predictive absenteeism risk score<br>• Department punctuality leaderboards |

---

## 8. Attendance Business Logic & Policy Engine

### 8.1 Configurable Policy Defaults

The attendance engine enforces policies configured per department or across the entire organization:

```python
DEFAULT_ATTENDANCE_POLICY = {
    "office_start_time": "09:00:00",          # 09:00 AM (HH:MM:SS local)
    "office_end_time": "18:00:00",            # 06:00 PM (HH:MM:SS local)
    "grace_period_minutes": 10,               # Grace period up to 09:10:00 AM
    "standard_working_hours": 8.0,            # Required net daily hours
    "lunch_break_deduction_hours": 1.0,       # Deducted if gross shift >= 5.0 hours
    "half_day_min_hours": 4.0,                # Minimum hours for half-day credit
    "full_day_min_hours": 7.5,                # Minimum hours for full-day credit
    "absence_cutoff_time": "11:30:00",        # Auto-mark absent time
    "overtime_threshold_minutes": 30,         # Minimum continuous OT past shift end
    "working_days": [0, 1, 2, 3, 4]           # 0=Monday, 1=Tuesday ... 4=Friday
}
```

---

### 8.2 Detailed Rules, Mathematical Formulas & Edge Cases

```
+-----------------------------------------------------------------------------------------------------------+
|                                    WORK SHIFT TIMELINE & THRESHOLDS                                       |
+-----------------------------------------------------------------------------------------------------------+
| 09:00:00 AM       09:10:00 AM        11:30:00 AM            01:00 PM - 02:00 PM     05:30 PM    06:00 PM  |
| [Shift Start]     [Grace Cutoff]     [Absence Cutoff]       [Lunch Deduction Window][Early Flag][Shift End]|
|       |                  |                  |                         |                  |          |     |
|       +-- ON-TIME -------+--- LATE ARRIVAL -+---- ABSENCE SWEEP ------+-- HALF-DAY ------+-- FULL --+--OT-|
+-----------------------------------------------------------------------------------------------------------+
```

#### Rule 1: Check-In Validation & Punctuality Classification
1. **Clock Authority:** $T_{in}$ is generated strictly by the server in UTC using an NTP-synchronized system clock. Client-provided timestamps are ignored.
2. **Idempotency Check:** Query `attendance_records` for employee $E_{id}$ on current local date $D_{today}$.
   - If a record exists with $T_{in} \neq \text{NULL}$, the check-in is rejected:
     $$\text{Result} = \text{REJECT}(\text{"Duplicate check-in. Already recorded at "} + T_{in})$$
3. **Punctuality Evaluation:**
   $$\text{Status} = \begin{cases} \text{Present (On-Time)}, & \text{if } T_{in} \le \text{office\_start\_time} + \text{grace\_period\_minutes} \\ \text{Present (Late)}, & \text{if } T_{in} > \text{office\_start\_time} + \text{grace\_period\_minutes} \end{cases}$$
   $$\text{Late Duration} = \max(0, T_{in} - \text{office\_start\_time})$$

*Practical Scenarios:*
- **Scenario A (Within Grace):** Employee arrives at `09:08:15 AM`. Since $09:08:15 \le 09:10:00$, status is marked **Present (On-Time)**. Late duration is $0$.
- **Scenario B (Beyond Grace):** Employee arrives at `09:14:30 AM`. Since $09:14:30 > 09:10:00$, status is marked **Present (Late)**. Late duration is recorded as $14\text{ minutes } 30\text{ seconds}$.

---

#### Rule 2: Check-Out & Working Hours Computation
1. **Prerequisite Check:** An active attendance record for $E_{id}$ on $D_{today}$ must exist with $T_{in} \neq \text{NULL}$.
   - If no record exists: Return error: *"You have not checked in today. Please check in first."*
2. **Multiple Check-Out Behavior:**
   - If $T_{out}$ already exists: The system updates $T_{out}$ with the latest departure timestamp and appends the old timestamp to `audit_logs`, allowing employees who step out and return to maintain accurate end-of-day logs.
3. **Working Hours Calculation:**
   $$\Delta T_{gross} = T_{out} - T_{in} \quad (\text{hours})$$
   $$\Delta T_{net} = \begin{cases} \Delta T_{gross} - \text{lunch\_break\_deduction\_hours}, & \text{if } \Delta T_{gross} \ge 5.0\text{ hrs} \\ \Delta T_{gross}, & \text{if } \Delta T_{gross} < 5.0\text{ hrs} \end{cases}$$

*Practical Scenario:*
- Employee check-in at `09:00:00 AM`, check-out at `06:30:00 PM`.
  - $\Delta T_{gross} = 9.5\text{ hours}$.
  - Since $9.5 \ge 5.0$, 1 hour lunch is subtracted: $\Delta T_{net} = 9.5 - 1.0 = 8.5\text{ hours}$.

---

#### Rule 3: Early Departure Detection
$$\text{Early Departure Flag} = \begin{cases} \text{True}, & \text{if } T_{out} < \text{office\_end\_time} \text{ and } \Delta T_{net} < \text{standard\_working\_hours} \\ \text{False}, & \text{otherwise} \end{cases}$$
$$\Delta T_{early} = \max(0, \text{office\_end\_time} - T_{out})$$

*Practical Scenario:*
- Employee checks out at `05:15:00 PM` when shift end is `06:00:00 PM`. Early departure is flagged with $\Delta T_{early} = 45\text{ minutes}$.

---

#### Rule 4: Half-Day vs. Full-Day Attendance Crediting
At checkout time or nightly reconciliation:
$$\text{Day Credit} = \begin{cases} \text{Full Day Present}, & \text{if } \Delta T_{net} \ge \text{full\_day\_min\_hours} \ (7.5\text{ hrs}) \\ \text{Half Day Present}, & \text{if } \text{half\_day\_min\_hours} \ (4.0\text{ hrs}) \le \Delta T_{net} < 7.5\text{ hrs} \\ \text{Short Shift / Under Hours}, & \text{if } \Delta T_{net} < 4.0\text{ hrs} \end{cases}$$

*Practical Scenario:*
- Employee checks in at `09:00 AM` and departs at `01:30 PM` ($\Delta T_{gross} = 4.5\text{ hours}$, no lunch deduction since $<5.0$). Since $4.0 \le 4.5 < 7.5$, the shift is credited as **Half Day Present**.

---

#### Rule 5: Overtime Calculation
$$\text{Overtime Duration} = \begin{cases} \Delta T_{net} - \text{standard\_working\_hours}, & \text{if } \Delta T_{net} > 8.0\text{ hrs} \text{ and } (\Delta T_{net} - 8.0) \ge \frac{\text{overtime\_threshold\_minutes}}{60} \\ 0.0, & \text{otherwise} \end{cases}$$

*Practical Scenario:*
- Employee logs $\Delta T_{net} = 9.25\text{ hours}$ ($9\text{ hrs } 15\text{ mins}$).
  - Excess over standard: $9.25 - 8.0 = 1.25\text{ hours}$ ($75\text{ minutes}$).
  - Since $75\text{ mins} \ge 30\text{ mins}$, overtime of $1\text{ hr } 15\text{ mins}$ is recorded.

---

#### Rule 6: Automated Absence Detection Sweeper
- **Trigger:** Scheduled Cron/Celery task executing Monday through Friday at `11:30:00 AM` local time.
- **Criteria:** Query all active employee accounts where:
  1. No check-in record exists for $D_{today}$.
  2. No approved leave record covers $D_{today}$.
  3. $D_{today}$ is not listed in the company official holiday calendar.
- **Action:** System automatically creates an attendance record with:
  $$\text{status} = \text{"ABSENT"}, \quad T_{in} = \text{NULL}, \quad T_{out} = \text{NULL}, \quad \text{net\_hours} = 0.0$$

---

#### Rule 7: Nightly Missing Check-Out Remediation
- **Trigger:** Scheduled Cron/Celery task executing daily at `11:59:00 PM`.
- **Criteria:** Records on $D_{today}$ where $T_{in} \neq \text{NULL}$ and $T_{out} = \text{NULL}$.
- **Action:**
  1. Update record status to `MISSING_CHECKOUT`.
  2. Set `is_missing_checkout = True`.
  3. Emit an in-app alert prompt on the employee's dashboard: *"You did not check out on [Date]. Please submit an attendance correction request."*

---

#### Rule 8: Attendance Correction Protocol
1. **Submission:** An employee specifies target date, intended check-in/check-out timestamps, and explanation.
2. **Review:** System places request in `PENDING` state on the Admin Correction Desk.
3. **Execution:**
   - If **Approved**: Attendance record timestamps are updated, net working hours recalculated, status changed to `PRESENT (CORRECTED)`, and an immutable entry written to `audit_logs` referencing the approving admin ID.
   - If **Rejected**: Record retains previous state, and reviewer notes are returned to the employee.

---

#### Rule 9: Overnight & Rotational Shifts (Configurable Future Extension)
For departments operating across midnight (e.g., `08:00 PM` to `05:00 AM`):
- The record is tied to a **Work Shift Date** (the calendar date on which the shift began), rather than the calendar day of checkout.
- Checkout at `05:05 AM` on Tuesday for a shift starting at `08:00 PM` Monday is bound to Monday's shift record without triggering duplicate punch collisions.

---

## 9. Employee Workflow & Interaction Model

### 9.1 Step-by-Step Flow (Steps 1 to 12)
1. **Visit Portal:** Employee navigates to the AttendFlow AI web application.
2. **Authentication:** Employee enters email and password on the login form.
3. **Credential Verification:** FastAPI validates credentials via Argon2id against PostgreSQL.
4. **Session Establishment:** Backend sets secure `HttpOnly` JWT cookie and redirects to the Employee Dashboard.
5. **Access AI Chat:** Employee opens the conversational attendance dock.
6. **Message Submission:** Employee types a natural language message (e.g., *"Good morning, checking in"*).
7. **Intent Recognition:** LangGraph orchestrator processes message through OpenAI and classifies intent.
8. **Tool Invocation:** The AI agent triggers the internal backend tool `execute_check_in()`.
9. **Backend Rule Validation:** FastAPI verifies session identity, checks for existing check-ins, fetches server UTC time, and evaluates grace period.
10. **Database Commit:** The attendance record is inserted into PostgreSQL, and an audit log event is written.
11. **Conversational Reply:** The AI synthesizes a personalized confirmation message with punctuality status.
12. **UI State Synchronization:** The Next.js dashboard updates in real time to reflect active check-in status and working timer.

---

### 9.2 Employee Workflow Diagram

```mermaid
flowchart TD
    A[1. Employee visits web app] --> B[2. Enter Email & Password]
    B --> C{3. Credentials Valid?}
    C -- No --> B_Err[Show Error: Invalid Credentials]
    C -- Yes --> D[4. Issue HttpOnly JWT & Open Dashboard]
    D --> E[5. Open AI Attendance Chat]
    E --> F[6. Send Message: 'Checking in']
    F --> G[7. AI Agent classifies intent: CHECK_IN]
    G --> H[8. Invoke Tool: execute_check_in]
    H --> I{9. Validate Rules & Existing Record}
    I -- Already Checked In --> J_Err[Return Conflict Error to AI]
    J_Err --> K_Err[AI replies: 'You already checked in at HH:MM']
    I -- Valid First Check-in --> J_OK[10. Record UTC Timestamp in DB]
    J_OK --> K_Audit[Write to Audit Log]
    K_Audit --> L[11. AI generates confirmation message]
    L --> M[12. Dashboard widget updates to 'Present']
```

---

## 10. Admin Workflow & Governance Model

### 10.1 Step-by-Step Flow (Steps 1 to 9)
1. **Portal Navigation:** Administrator visits the corporate portal.
2. **Admin Authentication:** Admin submits administrative credentials.
3. **Permission Validation:** System verifies that the JWT contains the `ADMIN` role claim.
4. **Command Console Access:** Admin lands on the executive dashboard displaying live headcount widgets.
5. **Presence Monitoring:** Admin inspects real-time lists of present, late, absent, and on-leave staff.
6. **History & Record Auditing:** Admin filters historical timesheets by department, date range, or anomaly flags.
7. **Leave & Correction Desk:** Admin reviews pending leave requests and timestamp correction petitions.
8. **Report Generation:** Admin configures parameters and exports compliance reports (CSV, XLSX, PDF).
9. **Audit & AI Observability Review:** Admin inspects the immutable audit log and reviews AI tool executions.

---

### 10.2 Admin Workflow Diagram

```mermaid
flowchart TD
    A[1. Admin visits portal] --> B[2. Enter Admin Credentials]
    B --> C{3. Verify Admin Role Claim}
    C -- Not Admin --> Deny[Return HTTP 403 Forbidden]
    C -- Admin Verified --> D[4. Open Admin Command Dashboard]
    D --> E[5. Monitor Real-Time Presence: Present/Late/Absent]
    D --> F[6. Search & Filter Attendance Records]
    D --> G[7. Review Pending Leaves & Corrections]
    G --> G1{Approve or Reject?}
    G1 -- Approve --> G2[Update Record Status & Log Audit Entry]
    G1 -- Reject --> G3[Record Rejection & Notify Employee]
    D --> H[8. Generate & Export Reports: CSV / XLSX / PDF]
    D --> I[9. Inspect Audit Logs & AI Tool Observability Logs]
```

---

## 11. AI Agent Orchestration & Conversational Workflows

### 11.1 Check-In Conversational Flow

```mermaid
sequenceDiagram
    autonumber
    actor Emp as Employee
    participant UI as Next.js Chat Widget
    participant Graph as LangGraph Orchestrator
    participant Tool as Backend Check-In Tool
    participant DB as PostgreSQL
    participant Audit as Audit Ledger

    Emp->>UI: "Good morning team, please check me in!"
    UI->>Graph: POST /api/v1/chat/message (Session Cookie + Text)
    Graph->>Graph: NLU: Match Intent = INTENT_CHECK_IN
    Graph->>Tool: execute_check_in(session_user_id)
    Tool->>DB: Query today's attendance for user_id
    alt Already Checked In
        DB-->>Tool: Existing record found (Time: 08:58 AM)
        Tool-->>Graph: Status = DUPLICATE, Time = 08:58 AM
        Graph-->>UI: "You're already checked in today at 08:58 AM!"
    else Valid Check-In
        Tool->>Tool: Mint Server UTC Timestamp (e.g. 09:05 AM)
        Tool->>Tool: Evaluate Grace Period (09:05 <= 09:10 -> ON_TIME)
        Tool->>DB: INSERT attendance_record (status='ON_TIME')
        Tool->>Audit: INSERT audit_log (ACTION_CHECK_IN)
        Tool-->>Graph: Success (Time: 09:05 AM, Status: On-Time)
        Graph-->>UI: "Good morning! You've been checked in at 09:05 AM (On-Time). Have a productive day!"
        UI->>UI: Update Dashboard Status Badge to 'Present'
    end
```

---

### 11.2 Check-Out Conversational Flow

```mermaid
sequenceDiagram
    autonumber
    actor Emp as Employee
    participant UI as Next.js Chat Widget
    participant Graph as LangGraph Orchestrator
    participant Tool as Backend Check-Out Tool
    participant DB as PostgreSQL

    Emp->>UI: "I'm heading out for the day, check me out."
    UI->>Graph: POST /api/v1/chat/message (Session Cookie + Text)
    Graph->>Graph: NLU: Match Intent = INTENT_CHECK_OUT
    Graph->>Tool: execute_check_out(session_user_id)
    Tool->>DB: Query today's record for user_id
    alt No Check-In Found
        DB-->>Tool: Record is NULL
        Tool-->>Graph: Status = NO_CHECK_IN
        Graph-->>UI: "You have not checked in today yet. Please check in first before checking out."
    else Active Check-In Exists
        Tool->>Tool: Mint Server UTC Departure Timestamp (06:15 PM)
        Tool->>Tool: Compute Gross Hours (9.25) & Net Hours (8.25 after lunch)
        Tool->>Tool: Check Early Departure (06:15 >= 06:00 -> False)
        Tool->>DB: UPDATE attendance_record SET check_out_time, net_hours
        Tool-->>Graph: Success (Net Hours: 8 hrs 15 mins, OT: 15 mins)
        Graph-->>UI: "Check-out logged at 06:15 PM. You worked 8 hrs 15 mins today. Enjoy your evening!"
        UI->>UI: Update Dashboard Status to 'Shift Completed'
    end
```

---

### 11.3 Attendance Query Conversational Flow

```mermaid
sequenceDiagram
    autonumber
    actor Emp as Employee
    participant UI as Next.js Chat Widget
    participant Graph as LangGraph Orchestrator
    participant Tool as Backend Query Tool
    participant DB as PostgreSQL

    Emp->>UI: "How many hours have I logged so far this week?"
    UI->>Graph: POST /api/v1/chat/message
    Graph->>Graph: NLU: Match Intent = INTENT_QUERY_HOURS (Scope: Current Week)
    Graph->>Tool: get_attendance_summary(user_id, range='THIS_WEEK')
    Tool->>DB: SELECT SUM(net_hours), COUNT(late) FROM attendance_records WHERE work_date in week
    DB-->>Tool: Total Hours: 32.5, Days Present: 4, Late Arrivals: 0
    Tool-->>Graph: Data Payload
    Graph-->>UI: "You have logged 32.5 hours across 4 days this week with 0 late arrivals. You're on track to meet your 40-hour goal!"
```

---

### 11.4 Leave Request Conversational Flow

```mermaid
sequenceDiagram
    autonumber
    actor Emp as Employee
    participant UI as Next.js Chat Widget
    participant Graph as LangGraph Orchestrator
    participant Tool as Backend Leave Tool
    participant DB as PostgreSQL

    Emp->>UI: "I need to take sick leave tomorrow due to fever"
    UI->>Graph: POST /api/v1/chat/message
    Graph->>Graph: NLU: Extract leave_type='SICK', start_date='2026-11-05', end_date='2026-11-05', reason='Fever'
    Graph->>Tool: submit_leave_request(user_id, type='SICK', dates, reason)
    Tool->>DB: Check for overlapping approved/pending leaves
    alt Overlap Detected
        DB-->>Tool: Conflicting leave found
        Tool-->>Graph: Error: OVERLAPPING_LEAVE
        Graph-->>UI: "You already have a leave request scheduled for tomorrow."
    else No Conflicts
        Tool->>DB: INSERT INTO leave_requests (status='PENDING')
        Tool-->>Graph: Success (Request ID: LR-104)
        Graph-->>UI: "Your 1-day Sick Leave request for Nov 5 has been submitted for manager approval."
    end
```

---

## 12. High-Level System Architecture

```mermaid
graph TD
    subgraph Client_Layer ["Client Presentation Tier (Browser)"]
        UI_Emp["Employee Dashboard & Chatbot Widget (Next.js / Tailwind)"]
        UI_Adm["Admin Management & Monitoring Console (Next.js / shadcn)"]
    end

    subgraph Edge_Security ["Edge & Transport Security"]
        CDN["Vercel Edge Network / SSL Termination"]
        RateLimiter["Redis Sliding Window Rate Limiter"]
    end

    subgraph Application_Layer ["FastAPI Application Services (Python 3.11+)"]
        AuthSvc["Auth & Session Engine (Argon2id + JWT)"]
        AttEngine["Attendance & Business Policy Engine"]
        LeaveSvc["Leave Management Service"]
        AuditLogger["Audit & Compliance Logger"]
        ReportGen["Reporting & Analytics Engine"]
    end

    subgraph AI_Orchestration ["AI Agent Tier"]
        LangGraph["LangGraph State Machine Orchestrator"]
        LLM["OpenAI API (gpt-4o-mini / gpt-4o)"]
    end

    subgraph Background_Workers ["Background Task Sweepers"]
        Scheduler["Celery Beat / ARQ Scheduler"]
        AbsenceWorker["11:30 AM Daily Absence Sweeper"]
        MissingOutWorker["11:59 PM Nightly Incomplete Sweeper"]
    end

    subgraph Persistence_Layer ["Data & State Persistence Tier"]
        Postgres[("PostgreSQL 16 Primary DB\n(Users, Attendance, Leaves, Audits)")]
        RedisCache[("Redis 7 Cache\n(Sessions, Blacklist, Rate Limits)")]
    end

    UI_Emp --> CDN
    UI_Adm --> CDN
    CDN --> RateLimiter
    RateLimiter --> AuthSvc

    AuthSvc --> AttEngine
    AuthSvc --> LeaveSvc
    AuthSvc --> LangGraph

    LangGraph <--> LLM
    LangGraph --> AttEngine
    LangGraph --> LeaveSvc

    AttEngine --> Postgres
    LeaveSvc --> Postgres
    AttEngine --> AuditLogger
    AuditLogger --> Postgres

    Scheduler --> AbsenceWorker
    Scheduler --> MissingOutWorker
    AbsenceWorker --> AttEngine
    MissingOutWorker --> AttEngine

    AuthSvc <--> RedisCache
```

---

## 13. Technology Stack Rationale

| Component | Selected Technology | Architectural Justification |
| :--- | :--- | :--- |
| **Frontend Framework** | **Next.js 14+ (App Router, TypeScript)** | Offers React Server Components for rapid dashboard loading, built-in layout nesting, full static/dynamic rendering flexibility, and enterprise type safety. |
| **UI Design System** | **Tailwind CSS + shadcn/ui + Lucide Icons** | Zero-runtime CSS performance, accessible headless components built on Radix UI, high design consistency, and dark/light mode support. |
| **Backend API Framework**| **Python 3.11+ with FastAPI** | High-performance asynchronous ASGI execution, automatic OpenAPI schema generation, native Pydantic v2 validation, and rapid Python AI library integration. |
| **Database & ORM** | **PostgreSQL 16 with SQLAlchemy 2.0 & Alembic** | Enterprise-grade ACID compliance, robust foreign key and transactional constraints, optimized composite indexing for time-series attendance records, and declarative migrations. |
| **AI Orchestration** | **LangGraph (LangChain ecosystem)** | Provides stateful, cyclic workflow graphs with deterministic boundary controls, ensuring the LLM cannot hallucinate uncontrolled loops or bypass business constraints. |
| **Large Language Model** | **OpenAI API (`gpt-4o-mini` & `gpt-4o`)** | Industry-leading tool-calling accuracy, rapid streaming response latency ($<1.5\text{s}$), and high cost efficiency for conversational intent parsing. |
| **Cache & Task Broker** | **Redis 7** | Sub-millisecond performance for session token validation, token revocation blacklists, sliding-window rate limiting, and message queue for Celery. |
| **Background Processing** | **Celery / ARQ with Redis Broker** | Reliable distributed task scheduling for the 11:30 AM absence detection and 11:59 PM missing checkout reconciliation sweepers. |
| **Password Hashing** | **Argon2id** | OWASP-recommended password hashing algorithm providing maximum resistance against GPU/ASIC-accelerated brute-force attacks and memory-timing exploits. |
| **Deployment Platform** | **Vercel (Frontend) + Render / AWS ECS (Backend)** | Global Edge CDN distribution for the Next.js web application coupled with scalable, containerized Docker hosting for the FastAPI backend and database instances. |

---

## 14. Security, Compliance & Data Privacy

### 14.1 Zero-Biometric Compliance Guarantee
- **Strict Prohibition:** AttendFlow AI does **not** collect, store, or process facial photographs, facial vector embeddings, fingerprints, voice patterns, or iris scans.
- **Regulatory Immunity:** By eliminating biometric data, the system avoids stringent liabilities under GDPR Article 9 (Special Category Personal Data), Illinois BIPA, and California CCPA, drastically simplifying legal compliance.

### 14.2 AI Agent Sandboxing & Injection Shielding
The AI model is **strictly isolated from direct database write access**.
1. **No Raw SQL Capabilities:** The agent cannot write or execute SQL queries. It can only emit structured tool calls corresponding to predefined Python functions.
2. **Session Context Injection:** Tool functions ignore any `user_id` argument generated by the LLM. The backend forcibly extracts and injects the authenticated `user_id` from the cryptographically verified JWT cookie:
   $$\text{Session Identity} = \text{VerifyJWT}(\text{Request.Cookies}[\text{"auth\_token"}]).\text{sub}$$
   This ensures Employee A can never check in or apply for leave on behalf of Employee B via chat prompt manipulation.
3. **Pydantic Schema Validation:** All tool arguments (e.g., date formats, leave categories) are validated by Pydantic v2 before reaching application services.

### 14.3 Multi-Layered Authentication Architecture
- **Password Protection:** Passwords hashed with Argon2id using recommended parameters ($m=65536\text{ KiB}, t=3\text{ iterations}, p=4\text{ lanes}$). Plaintext passwords never stored or logged.
- **Short-Lived Access Tokens:** Signed JWTs with a 15-minute expiration carrying user ID and role claims.
- **Refresh Token Rotation:** 7-day refresh tokens stored in Redis. Upon use, the old refresh token is invalidated and a new pair is issued.
- **Cookie Hardening:**
  - `HttpOnly = True`: Inaccessible via client JavaScript (`document.cookie`), mitigating XSS token theft.
  - `Secure = True`: Forced transmission strictly over HTTPS/TLS 1.3.
  - `SameSite = Lax`: Prevents CSRF cross-origin attack vectors.

### 14.4 Immutable Audit Logging
Any state change across attendance records, leave approvals, or policy modifications generates an immutable row in `audit_logs`:
- Unique Log UUID and server-authoritative UTC timestamp.
- User ID of the actor performing the change.
- Target entity name and target record ID.
- Action type (`CHECK_IN`, `CHECK_OUT`, `CORRECTION_APPROVED`, `LEAVE_REJECTED`).
- Complete JSON snapshot of `previous_state` and `new_state`.
- Request IP address and client `User-Agent`.

### 14.5 Rate Limiting & Denial-of-Service Defense
- **Authentication Endpoints:** `/api/v1/auth/login` capped at 5 attempts per 15-minute window per IP to eliminate brute-force password guessing.
- **AI Chatbot Endpoints:** `/api/v1/chat/message` throttled to 20 requests per minute per user to prevent denial-of-wallet and LLM API resource exhaustion.
- **Standard API Endpoints:** Throttled to 120 requests per minute per authenticated user.

---

## 15. Project Scope, Deliverables & Expected Outcomes

### 15.1 In-Scope Deliverables (Phase 1 Approved)
- [x] Comprehensive Software Requirement Specification (SRS) document.
- [x] Granular Role-Based Access Control (RBAC) permission matrix.
- [x] Formalized attendance business rules, mathematical formulas, and configurable defaults.
- [x] End-to-end user workflows for Employee and Admin personas.
- [x] Multi-scenario conversational AI interaction sequence diagrams.
- [x] High-level scalable system architecture diagram.
- [x] Full technology stack selection with rigorous architectural justifications.
- [x] Complete security, data privacy, and zero-biometric compliance blueprints.

### 15.2 Out-of-Scope (Deferred to Future Phases / Not Permitted)
- **Biometric Systems:** Facial recognition, fingerprint scanning, and retinal imaging are permanently prohibited.
- **Hardware Integration:** Turnstile gates and physical biometric hardware controllers.
- **Payroll Processing:** Detailed tax deductions and salary disbursements (AttendFlow AI supplies formatted working hours exports to external payroll software).

### 15.3 Expected Business & Operational Outcomes
1. **100% Elimination of Biometric Hardware Costs:** Saves organizations thousands of dollars in hardware installations, scanner replacements, and maintenance contracts.
2. **80% Reduction in Manual HR Overhead:** Automated absence sweeps, missing checkout detection, and one-click report generation free HR staff from tedious monthly reconciliations.
3. **Frictionless Employee Experience:** Conversational attendance logging reduces check-in friction to a simple greeting in the chat widget.
4. **Complete Audit Transparency:** Immutable ledgers guarantee verifiable data integrity for labor compliance, overtime disputes, and performance reviews.

---

**Next Milestone:** **Phase 2 – UI/UX Design, Wireframing & Website Structure**
