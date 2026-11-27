# AttendFlow AI – System Architecture & Project Plan (Phase 1)
## AI-Powered Company Employee Attendance Monitoring System

---

## Executive Summary & Document Control

| Attribute | Details |
| :--- | :--- |
| **Project Name** | **AttendFlow AI** |
| **Document Version** | `1.0.0-RELEASE` |
| **Phase** | **Phase 1 – Project Planning & Requirement Analysis** |
| **Prepared By** | Senior Software Architect, Business Analyst, AI Agent Engineer |
| **Target Audience** | Engineering Team, Product Managers, HR Stakeholders, Security Officers |
| **Status** | Approved Architectural Baseline |

---

## 1. Project Overview & Objectives

### 1.1 Problem Statement
Traditional company employee attendance systems suffer from significant operational inefficiencies:
1. **Hardware & Biometric Friction:** Fingerprint scanners and facial recognition hardware are plagued by maintenance failures, biometric hygiene concerns, privacy/GDPR regulatory liabilities, spoofing risks, and high capital expenditure.
2. **Buddy Punching & Manual Inaccuracy:** Shared punch cards or paper registers lead to time-theft, buddy punching, and tedious manual reconciliation by HR personnel at the end of each payroll cycle.
3. **Impersonal & Rigid Employee Experience:** Existing portals have cumbersome, multi-step navigational interfaces that discourage timely check-in and check-out.
4. **Lack of Actionable Real-Time Intelligence:** Standard systems merely store timestamps without contextual awareness, predictive absence tracking, or conversational self-service.

### 1.2 The AttendFlow AI Solution
**AttendFlow AI** replaces brittle biometric hardware and dated web forms with a conversational, secure, AI-powered attendance ecosystem. Employees authenticate securely using company credentials (email/password with Argon2id) and interact with an intelligent agent via natural language to mark attendance, query working hours, submit leave applications, and analyze their punctuality trends. Administrators enjoy a real-time command dashboard with automated policy enforcement, audit ledgers, anomaly detection, and automated report generation.

```
       +-------------------------------------------------------------+
       |                      EMPLOYEE / ADMIN                       |
       +-------------------------------------------------------------+
                                      |
                     [HTTPS / TLS 1.3 + Secure Cookie]
                                      v
       +-------------------------------------------------------------+
       |             Next.js 14+ Frontend (App Router)               |
       |     [Dashboard UI]   [Chatbot Interface]   [Admin Portal]   |
       +-------------------------------------------------------------+
                                      |
                        [RESTful APIs / Server Actions]
                                      v
       +-------------------------------------------------------------+
       |             Python FastAPI Core Application Layer           |
       |  +---------------------+   +-----------------------------+  |
       |  |  RBAC & Auth Engine |   |  Attendance Engine & Rules  |  |
       |  +---------------------+   +-----------------------------+  |
       |  +---------------------+   +-----------------------------+  |
       |  | Leave Mgmt Service  |   | Audit & Compliance Logger   |  |
       |  +---------------------+   +-----------------------------+  |
       +-------------------------------------------------------------+
                     |                              |
         [Deterministic Tool Calls]           [SQLAlchemy 2.0]
                     v                              v
       +---------------------------+  +-------------------------------+
       |   LangGraph Agent Layer   |  |  PostgreSQL Primary Database  |
       | [OpenAI gpt-4o / gpt-4o-m]|  |  (Time-series, Relational)    |
       +---------------------------+  +-------------------------------+
                     |                              |
                     +--------------+---------------+
                                    v
                     +-----------------------------+
                     |    Redis Cache & Workers    |
                     | (Sessions, Celery, Rate-Lim)|
                     +-----------------------------+
```

### 1.3 Core Project Objectives
1. **Automate Employee Attendance Management:** Eliminate manual log sheets and physical cards with an automated, server-authoritative attendance pipeline.
2. **Conversational Attendance Interaction:** Enable employees to check in, check out, request leave, and query records naturally through an AI chatbot.
3. **Strict Biometric-Free Identity Verification:** Enforce zero-trust credential-based authentication using Argon2id-hashed passwords, HttpOnly JWT cookies, and session rotation. Absolutely no facial recognition, fingerprint hardware, or biometric databases.
4. **Real-Time Administrative Monitoring:** Provide administrators with real-time visibility into present, absent, late, and on-leave workforce distribution.
5. **Precision Tracking & Analytics:** Accurately compute working hours, late arrivals, early departures, and overtime with sub-second server timestamps.
6. **Automated Reporting & Compliance:** Deliver daily, weekly, and monthly attendance aggregations with zero-effort exports (CSV, XLSX, PDF).
7. **Tamper-Proof Auditability:** Maintain an immutable record of every attendance event, modification, and AI tool execution.

---

## 2. User Roles, Personas & Permission Matrix

### 2.1 Role Definitions

#### A. Employee Role
The regular corporate team member whose attendance, punctuality, and leaves are monitored.
- **Key Responsibilities:** Timely daily check-in and check-out, reviewing personal performance metrics, submitting advance leave applications, reporting attendance discrepancies.
- **Touchpoints:** Personal Dashboard, AI Chat Interface, Attendance Calendar, Leave Application Module.

#### B. Admin Role
HR Managers, Operations Leads, or System Administrators responsible for workforce compliance and governance.
- **Key Responsibilities:** Setting attendance schedules and grace periods, managing employee records and departments, approving leaves, auditing anomalies, reviewing AI agent activity, generating organizational reports.
- **Touchpoints:** Admin Dashboard, Live Presence Monitor, Employee Directory, Department Manager, Policy Settings, Leave Approval Desk, Audit Log Viewer, AI Inspection Log.

### 2.2 Granular Role-Based Access Control (RBAC) Matrix

| Resource / Action | Employee | Admin | System / Cron Worker |
| :--- | :---: | :---: | :---: |
| **Authentication: Login / Logout / Refresh** | Read/Execute | Read/Execute | - |
| **View Own Dashboard & Metrics** | Read | Read | - |
| **AI Chatbot Interaction** | Read/Execute | Read/Execute | - |
| **Mark Own Check-in / Check-out (via UI/Chat)** | Create | Create (Self) | - |
| **View Own Attendance History & Daily Logs** | Read | Read (Self) | - |
| **Submit Attendance Correction Request** | Create | Create (Self) | - |
| **Submit Leave Application** | Create/Cancel | Create (Self) | - |
| **View Own Leave Application Status** | Read | Read | - |
| **Download Personal Attendance Reports** | Read/Export | Read/Export | - |
| **View Organization Real-time Attendance** | Denied | Read | - |
| **View All Employees Attendance History** | Denied | Read/Filter | - |
| **Employee Directory (Add, Edit, Deactivate)** | Denied | Create/Read/Update | - |
| **Department Management (Add, Edit, Assign)** | Denied | Create/Read/Update | - |
| **Configure Office Hours & Grace Periods** | Denied | Read/Update | - |
| **Approve / Reject Leave Applications** | Denied | Update | - |
| **Approve / Reject Attendance Corrections** | Denied | Update | - |
| **Generate & Export Enterprise Reports** | Denied | Read/Export | - |
| **View System Audit Logs** | Denied | Read | Append Only |
| **View AI Agent Activity & Tool Execution Logs** | Denied | Read | Append Only |
| **Run Daily Automated Absence Reconciliation** | Denied | Trigger Manual | Automated Execute |
| **Run Nightly Missing Check-out Reconciliation** | Denied | Trigger Manual | Automated Execute |

---

## 3. Comprehensive Feature Categorization & MoSCoW Prioritization

### 3.1 Categorized Feature Breakdown

#### 1. Core Features
- **Secure Authentication:** Multi-layered JWT authentication with Argon2id password hashing and secure token renewal.
- **Role-Based Portals:** Tailored UI experiences for standard employees and corporate administrators.
- **AI Attendance Agent:** Conversational assistant embedded in the application layout with context preservation.
- **Interactive Check-In / Check-Out:** Direct UI action buttons paired with conversational natural language execution.
- **Historical Timesheets:** Tabular, paginated, and calendar views of past attendance data.
- **Employee Lifecycle Management:** Centralized employee directory supporting status toggling (Active, Suspended, Resigned).

#### 2. Attendance & Timekeeping Features
- **Server-Authoritative Clock:** Real-time UTC timestamp capture synchronized via NTP; local device clock manipulation is entirely ignored.
- **Late Arrival Calculation:** Precision delta calculation between work shift start plus grace period and the server timestamp.
- **Early Departure Detection:** Automated flag for check-outs executed before the designated shift end time.
- **Net Working Hours Calculation:** Automated deduction of standard breaks (e.g., 1-hour lunch) for qualifying daily shifts.
- **Automated Absence Detection:** Daily scheduled job flagging employees without check-ins past the designated cutoff threshold.
- **Duplicate Event Guard:** Idempotency checks preventing multiple check-ins or premature check-outs.
- **Missing Check-Out Remediation:** Automated nightly detection of unclosed attendance sessions with notification dispatch.
- **Attendance Correction Workflow:** Formal dispute mechanism allowing employees to petition for timestamp adjustments with manager approval.

#### 3. AI & Natural Language Features
- **Intent Recognition Engine:** Robust natural language understanding classifying user messages into Check-in, Check-out, Status Inquiry, Historical Summary, or Leave Submission.
- **Conversational Leave Assistant:** Parses unstructured messages (e.g., *"I have a fever and need sick leave tomorrow"*) into structured leave payloads (Type: Sick, Start: YYYY-MM-DD, End: YYYY-MM-DD, Reason).
- **Intelligent Status Inquiries:** Responds contextually to queries like *"How many hours did I log this week?"* or *"Was I marked late on Tuesday?"*.
- **Executive HR Summaries:** Generates natural language summaries of weekly organizational attendance for managers (e.g., *"Late arrivals dropped by 14% this week in Engineering"*).
- **Tool-Call Guardrails:** The AI is strictly constrained to executing validated, backend-enforced Python tools; it cannot generate or run arbitrary database queries.

#### 4. Administrative & Governance Features
- **Live Presence Board:** Real-time metric cards showing Present, Late, Absent, On-Leave, and Total Active Headcount.
- **Department & Shift Management:** Granular assignment of working schedules and department tags to staff.
- **Policy Configuration Engine:** Customizable start times (e.g., 09:00 AM), end times (06:00 PM), grace periods (10 min), and absence cutoffs (11:30 AM).
- **Leave Decision Portal:** Review dashboard with one-click approval, rejection, and commentary capabilities.
- **Comprehensive Audit Trail:** Cryptographically tamper-evident log documenting who performed each action, when, and from what IP/User-Agent.
- **AI Observability Console:** Inspection interface showing user prompts, parsed intents, agent tool calls, latency, and token consumption.

#### 5. Notification & Alert Features
- **In-App Toast Alerts:** Instant visual feedback upon successful check-in, check-out, or request submission.
- **Action Required Notifications:** Alerts dispatched when an employee forgets to check out or when an admin reviews a leave request.
- **Punctuality Warnings:** Courteous warnings delivered via chat when an employee arrives past the grace period.

---

### 3.2 MoSCoW Prioritization Matrix

```
+---------------------------------------------------------------------------------------------------------+
|                                        MOSCOW PRIORITIZATION                                            |
+---------------------------------------------------------------------------------------------------------+
| MUST HAVE (P0 - MVP)                 | SHOULD HAVE (P1 - Phase 2)        | NICE TO HAVE (P2 - Future)   |
+--------------------------------------+-----------------------------------+------------------------------+
| * Secure Email/Password Auth         | * Automated Daily Absence Job     | * Natural Language HR Reports|
| * Argon2id Password Hashing          | * Nightly Missing Checkout Job    | * Overtime Approval Workflow |
| * Role-Based Access Control          | * Attendance Correction Requests  | * Multi-shift / Night Shifts |
| * Conversational Check-in/Check-out  | * Department Management           | * Slack / MS Teams Webhook   |
| * Server-Authoritative Timestamps    | * Leave Management (Apply/Approve)| * Predictive Absence Insights|
| * Late Arrival Detection (10m Grace) | * CSV / Excel Export              | * Push Notifications (PWA)   |
| * Duplicate Punch Prevention         | * AI Observability Logs           | * Dark / Light Mode Theming  |
| * Employee & Admin Dashboards        | * Rate Limiting (Redis)           | * Bulk CSV Employee Import   |
| * Historical Attendance List         | * Email Alerts for Approvals      | * Geofencing IP Range Check  |
+---------------------------------------------------------------------------------------------------------+
```

---

## 4. Attendance Business Logic & Policy Engine

### 4.1 System Defaults & Configurable Parameters

The policy engine operates on parameters configured in the database per department or organization:

```python
DEFAULT_POLICY = {
    "office_start_time": "09:00:00",       # 09:00 AM Local Time
    "office_end_time": "18:00:00",         # 06:00 PM Local Time
    "grace_period_minutes": 10,            # Late threshold: 09:10:01 AM
    "half_day_threshold_hours": 4.0,       # Minimum hours for half-day credit
    "full_day_threshold_hours": 7.5,       # Minimum hours for full-day credit
    "standard_working_hours": 8.0,         # Required net working hours
    "lunch_break_deduction_hours": 1.0,    # Deducted if gross shift >= 5.0 hours
    "absence_cutoff_time": "11:30:00",     # Trigger time for automated absence mark
    "overtime_minimum_minutes": 30,        # Minimum duration beyond shift for OT
    "working_days": [0, 1, 2, 3, 4]        # Monday (0) through Friday (4)
}
```

---

### 4.2 Comprehensive Business Rules & Formulas

```
+-----------------------------------------------------------------------------------------------------------+
|                                    DAILY SHIFT TIMELINE & RULES                                            |
+-----------------------------------------------------------------------------------------------------------+
| 09:00 AM          09:10 AM                        01:00 PM - 02:00 PM       05:30 PM         06:00 PM     |
| [Shift Start]     [Grace Cutoff]                  [Lunch Break Window]      [Early Cutoff]   [Shift End]  |
|       |                  |                                 |                      |               |       |
|       +-- ON-TIME -------+------- LATE ARRIVAL ------------+------ HALF-DAY ------+-- FULL-DAY ---+-- OT -|
+-----------------------------------------------------------------------------------------------------------+
```

#### Rule 1: Check-In Evaluation
- **Condition 1 (Time Stamp Origin):** The timestamp $T_{in}$ is created strictly by the backend server in UTC. Client device times are disregarded.
- **Condition 2 (Duplicate Check):** Verify if an active attendance record already exists for Employee $E_i$ on Date $D_{today}$.
  - If a record exists with $T_{in} \neq \emptyset$: Return HTTP `409 Conflict` (or conversational reply: *"You already checked in today at 08:55 AM"*).
- **Condition 3 (Punctuality Status):**
  $$\text{Status} = \begin{cases} \text{Present (On-Time)}, & \text{if } T_{in} \le \text{office\_start\_time} + \text{grace\_period\_minutes} \\ \text{Present (Late)}, & \text{if } T_{in} > \text{office\_start\_time} + \text{grace\_period\_minutes} \end{cases}$$
  - *Example A:* Check-in at 09:07:32 AM $\rightarrow$ **Present (On-Time)** ($09:07:32 \le 09:10:00$).
  - *Example B:* Check-in at 09:10:45 AM $\rightarrow$ **Present (Late)** ($09:10:45 > 09:10:00$). Late duration logged as 10 minutes 45 seconds.

#### Rule 2: Check-Out & Working Hours Evaluation
- **Condition 1 (Prerequisite):** An existing attendance record for $E_i$ on $D_{today}$ must exist with a valid $T_{in}$.
  - If no record exists: Reject operation (Conversational reply: *"You have not checked in today. Please check in first before checking out."*).
- **Condition 2 (Prior Check-Out State):**
  - If $T_{out} \neq \emptyset$: Depending on company policy, either reject duplicate check-out or allow updating $T_{out}$ to the latest timestamp with an audit log entry. AttendFlow AI default: **Allow checkout timestamp update with an audit trace**, enabling employees who step out and return to update their final departure.
- **Condition 3 (Gross & Net Duration Math):**
  $$\Delta T_{gross} = T_{out} - T_{in} \quad (\text{in hours})$$
  $$\Delta T_{net} = \begin{cases} \Delta T_{gross} - \text{lunch\_break\_deduction\_hours}, & \text{if } \Delta T_{gross} \ge 5.0 \\ \Delta T_{gross}, & \text{if } \Delta T_{gross} < 5.0 \end{cases}$$

#### Rule 3: Early Departure Evaluation
- If $T_{out} < \text{office\_end\_time}$ and $\Delta T_{net} < \text{standard\_working\_hours}$:
  $$\text{Early Departure Flag} = \text{True}$$
  $$\Delta T_{early} = \text{office\_end\_time} - T_{out}$$
  - *Example:* Check-out at 05:15 PM $\rightarrow$ Early departure flagged by 45 minutes.

#### Rule 4: Half-Day vs. Full-Day Attendance Crediting
At checkout (or end-of-day reconciliation):
$$\text{Attendance Final Credit} = \begin{cases} \text{Full Day}, & \text{if } \Delta T_{net} \ge \text{full\_day\_threshold\_hours} \ (7.5 \text{ hrs}) \\ \text{Half Day}, & \text{if } \text{half\_day\_threshold\_hours} \ (4.0 \text{ hrs}) \le \Delta T_{net} < 7.5 \text{ hrs} \\ \text{Under Hours / Short Shift}, & \text{if } \Delta T_{net} < 4.0 \text{ hrs} \end{cases}$$

#### Rule 5: Overtime Evaluation
$$\text{Overtime Duration} = \begin{cases} \Delta T_{net} - \text{standard\_working\_hours}, & \text{if } \Delta T_{net} > 8.0 \text{ hrs} \text{ and } (\Delta T_{net} - 8.0) \ge \frac{30}{60} \\ 0.0, & \text{otherwise} \end{cases}$$
- *Example:* Check-in at 09:00 AM, Check-out at 07:30 PM.
  - Gross = 10.5 hrs. Net = $10.5 - 1.0 = 9.5\text{ hrs}$.
  - Overtime = $9.5 - 8.0 = 1.5\text{ hrs}$ (1 hour 30 mins Overtime logged).

#### Rule 6: Automated Absence Marking
- Scheduled Cron job executes daily at `11:30:00 AM` local time.
- Queries all active employees $E$.
- Filters out:
  1. Employees with an approved leave request on $D_{today}$.
  2. Calendar company holidays or scheduled non-working days (weekends).
  3. Employees who already have a valid $T_{in}$ for $D_{today}$.
- For all remaining employees: Insert attendance record with status `Absent`, $T_{in} = \text{NULL}$, $T_{out} = \text{NULL}$.
- Note: If an employee arrives after 11:30 AM with legitimate authorization, an attendance correction or manager override updates this record.

#### Rule 7: Missing Check-Out Handling
- Scheduled Cron job executes daily at `23:59:00` (11:59 PM).
- Queries attendance records for $D_{today}$ where $T_{in} \neq \emptyset$ and $T_{out} = \text{NULL}$.
- Updates attendance status to `Missing Check-Out` / `Incomplete`.
- Generates an in-app alert for the employee requesting an Attendance Correction submission.

#### Rule 8: Attendance Correction Protocol
- Employee navigates to Dashboard or types in Chat: *"I forgot to check out yesterday, I left at 6:15 PM."*
- System creates an `AttendanceCorrectionRequest` entity with `target_date`, `requested_time`, `reason`, and `status = Pending`.
- Administrator reviews request:
  - If **Approved**: The system updates the original attendance record, recalculates $\Delta T_{net}$, changes status from `Missing Check-Out` to `Present (Corrected)`, and appends a record in the `AuditLog`.
  - If **Rejected**: Record remains `Missing Check-Out`, and rejection notes are transmitted to the employee.

---

## 5. Detailed System Workflows & Architecture Diagrams

### 5.1 End-to-End Chatbot Execution Loop

```mermaid
sequenceDiagram
    autonumber
    actor Employee as Employee (Browser)
    participant UI as Chat Interface (Next.js)
    participant API as FastAPI Backend
    participant Agent as LangGraph Orchestrator
    participant LLM as OpenAI (gpt-4o)
    participant DB as PostgreSQL Database
    participant Audit as Audit Logger

    Employee->>UI: Types "Good morning, checking in!"
    UI->>API: POST /api/v1/chat/message (JWT Cookie + Payload)
    API->>API: Validate JWT & User Session
    API->>Agent: Execute Graph with State(user_id, message, session)
    Agent->>LLM: Prompt + Registered Tools Schema
    LLM-->>Agent: Function Call: execute_check_in(employee_id)
    Agent->>API: Invoke Internal Service: perform_check_in()
    API->>DB: Query existing record for today
    alt Check-in Already Exists
        DB-->>API: Record found (Checked in at 08:58 AM)
        API-->>Agent: Error: ALREADY_CHECKED_IN
        Agent->>LLM: Generate courteous response explaining existing record
        LLM-->>Agent: "You're already checked in for today at 08:58 AM!"
    else Valid Check-in
        API->>API: Generate Server UTC Timestamp
        API->>API: Evaluate Grace Period (09:00 + 10m)
        API->>DB: INSERT into attendance_records
        API->>Audit: INSERT into audit_logs (ACTION_CHECK_IN)
        DB-->>API: Success (ID: rec_123, Status: Present)
        API-->>Agent: Tool Result: Success (Time: 09:04 AM, Status: On-Time)
        Agent->>LLM: Synthesize friendly confirmation
        LLM-->>Agent: "Good morning! You've successfully checked in at 09:04 AM. Have a productive day!"
    end
    Agent-->>API: Final State & Formatted Message
    API-->>UI: 200 OK {reply: "...", event: "CHECK_IN_SUCCESS", updated_status: {...}}
    UI->>UI: Update Dashboard Status Widget Dynamically
    UI-->>Employee: Display Chat Response & Confetti / Status Badge
```

---

### 5.2 Check-Out Workflow Diagram

```mermaid
flowchart TD
    Start([User sends checkout message or clicks Check-Out]) --> AuthCheck{Is User Authenticated?}
    AuthCheck -- No --> AuthFail[Return 401 Unauthorized / Prompt Login]
    AuthCheck -- Yes --> GetToday[Fetch Today's Attendance Record]
    
    GetToday --> HasCheckedIn{Has Checked In Today?}
    HasCheckedIn -- No --> RejectNoCheckin[Return Error: Cannot checkout without prior check-in]
    
    HasCheckedIn -- Yes --> CheckOutExists{Checkout Already Recorded?}
    CheckOutExists -- Yes --> PolicyCheck{Policy: Allow Update?}
    PolicyCheck -- No --> RejectDup[Return Error: Already checked out today]
    PolicyCheck -- Yes --> LogUpdate[Flag as Updated Departure in Audit Log]
    
    CheckOutExists -- No --> GenTime[Generate Server UTC Timestamp]
    PolicyCheck -- Yes --> GenTime
    
    GenTime --> CalcDuration[Compute Gross & Net Working Hours]
    CalcDuration --> EvalEarly{Checkout < 06:00 PM?}
    EvalEarly -- Yes --> FlagEarly[Set is_early_departure = True]
    EvalEarly -- No --> FlagEarlyNo[Set is_early_departure = False]
    
    FlagEarly --> EvalHours{Net Hours >= 7.5?}
    FlagEarlyNo --> EvalHours
    
    EvalHours -- Yes --> SetFullDay[Set credit = Full Day]
    EvalHours -- No --> EvalHalf{Net Hours >= 4.0?}
    EvalHalf -- Yes --> SetHalfDay[Set credit = Half Day]
    EvalHalf -- No --> SetShort[Set credit = Short Shift]
    
    SetFullDay --> CheckOT{Net Hours > 8.0?}
    SetHalfDay --> SaveDB[(Save Attendance to PostgreSQL)]
    SetShort --> SaveDB
    
    CheckOT -- Yes --> LogOT[Calculate & Record Overtime Duration]
    CheckOT -- No --> SaveDB
    LogOT --> SaveDB
    
    SaveDB --> CreateAudit[Write Immutable Audit Log Record]
    CreateAudit --> Respond[Return Success Response & Update UI Status]
    Respond --> End([Done])
```

---

### 5.3 Leave Request Submission & Processing Flow

```mermaid
sequenceDiagram
    autonumber
    actor Emp as Employee
    participant Chat as AI Chatbot (LangGraph)
    participant Backend as FastAPI Leave Service
    participant DB as PostgreSQL
    actor Admin as Administrator

    Emp->>Chat: "I need 2 days casual leave next Monday and Tuesday for personal work"
    Chat->>Chat: NLU: Extract leave_type='CASUAL', start_date='2026-11-09', end_date='2026-11-10', reason='Personal work'
    Chat->>Backend: Tool Call: submit_leave_request(...)
    Backend->>DB: Check Employee Leave Balance & Overlapping Requests
    alt Overlapping Leave Exists
        DB-->>Backend: Conflict Detected
        Backend-->>Chat: Error: Overlapping leave exists
        Chat-->>Emp: "You already have a leave scheduled for those dates."
    else Sufficient Balance & No Conflicts
        Backend->>DB: INSERT into leave_requests (status='PENDING')
        DB-->>Backend: Created Request #LR-842
        Backend-->>Chat: Request Submitted Successfully
        Chat-->>Emp: "Your request for 2 days Casual Leave (Nov 9 - Nov 10) has been submitted for manager approval."
        
        Note over Backend,Admin: Notification dispatched to Admin Portal
        Admin->>Backend: Review Pending Leaves -> Click [Approve]
        Backend->>DB: UPDATE leave_requests SET status='APPROVED', approved_by=admin_id
        Backend->>DB: INSERT into audit_logs (ACTION_LEAVE_APPROVED)
        Backend-->>Emp: In-App Notification: "Your leave request for Nov 9 - Nov 10 has been approved."
    end
```

---

### 5.4 Daily & Nightly Reconciliation Cron Jobs

```mermaid
flowchart LR
    subgraph Daily_11_30_AM [Daily 11:30 AM Cutoff]
        A1[Trigger 11:30 AM Job] --> A2[Query Active Staff]
        A2 --> A3[Exclude Approved Leaves & Holidays]
        A3 --> A4{Has Checked In Today?}
        A4 -- No --> A5[INSERT Status: Absent]
        A4 -- Yes --> A6[Ignore: Employee Present]
    end

    subgraph Nightly_23_59_PM [Nightly 11:59 PM Sweep]
        B1[Trigger 11:59 PM Job] --> B2[Query Today's Records]
        B2 --> B3{Check-in exists AND Checkout is NULL?}
        B3 -- Yes --> B4[UPDATE Status: Missing Check-Out]
        B4 --> B5[Dispatch Remediation Notification]
        B3 -- No --> B6[Shift Completed Normally]
    end
```

---

## 6. Technology Stack Architecture & Justifications

```
+---------------------------------------------------------------------------------------------------------+
|                                      ATTENDFLOW AI TECH STACK                                           |
+---------------------------------------------------------------------------------------------------------+
| LAYER                   | TECHNOLOGY SELECTION             | PURPOSE & JUSTIFICATION                    |
+-------------------------+----------------------------------+--------------------------------------------+
| Frontend Framework      | Next.js 14/15 (App Router, TS)   | SSR/SSG speed, React Server Components,    |
|                         |                                  | type safety, built-in SEO and routing.     |
+-------------------------+----------------------------------+--------------------------------------------+
| Styling & UI Components | Tailwind CSS + shadcn/ui         | Highly accessible, zero-runtime CSS,       |
|                         | + Lucide Icons                   | modern design tokens, enterprise finish.   |
+-------------------------+----------------------------------+--------------------------------------------+
| Backend Framework       | Python 3.11+ with FastAPI        | High-concurrency async ASGI performance,   |
|                         |                                  | automatic OpenAPI docs, Pydantic v2 schemas|
+-------------------------+----------------------------------+--------------------------------------------+
| Database & ORM          | PostgreSQL 16 + SQLAlchemy 2.0   | Robust ACID compliance, time-series data,  |
|                         | + Alembic Migrations             | foreign-key integrity, indexed timestamps. |
+-------------------------+----------------------------------+--------------------------------------------+
| Cache & Task Broker     | Redis 7                          | Sub-millisecond session caching, sliding   |
|                         |                                  | window rate limiting, Celery broker.       |
+-------------------------+----------------------------------+--------------------------------------------+
| Background Processing   | Celery / ARQ                     | Reliable scheduling for 11:30 AM absence   |
|                         |                                  | and 11:59 PM missing checkout sweeps.      |
+-------------------------+----------------------------------+--------------------------------------------+
| AI Agent Orchestrator   | LangGraph                        | Cyclical stateful workflow graphs, memory, |
|                         |                                  | deterministic tool calling, error recovery.|
+-------------------------+----------------------------------+--------------------------------------------+
| Large Language Model    | OpenAI API (gpt-4o-mini / gpt-4o)| Superior structured tool calling, latency/ |
|                         |                                  | cost efficiency with gpt-4o-mini for chat. |
+-------------------------+----------------------------------+--------------------------------------------+
| Authentication & Crypto | Argon2id + HttpOnly JWT          | OWASP gold standard password hashing,      |
|                         |                                  | tamper-proof XSS-resistant secure cookies. |
+-------------------------+----------------------------------+--------------------------------------------+
| Hosting & Deployment    | Vercel (Edge) + Render/AWS ECS   | High-availability edge delivery for Next.js|
|                         | + Supabase/Neon PostgreSQL       | and robust containerized Python services.  |
+-------------------------+----------------------------------+--------------------------------------------+
```

### Deep-Dive Technology Justifications

1. **Next.js & TypeScript:** Next.js App Router allows seamless separation between client-side interactive chat widgets and fast server-rendered analytics dashboards. TypeScript eliminates an entire class of runtime contract mismatches between backend JSON responses and UI components.
2. **FastAPI & Pydantic v2:** FastAPI is among the fastest Python web frameworks, benchmarked near Go and NodeJS. Its native integration with Pydantic v2 ensures strict schema validation for every inbound request and AI tool payload before any logic reaches the database.
3. **LangGraph over Simple Chains:** Attendance management requires stateful decision loops (confirmations, corrections, validations). Linear LLM chains fail when a user changes their mind or inputs ambiguous dates. LangGraph models the conversation as a state machine with cyclic graph execution and deterministic boundary checks.
4. **PostgreSQL Relational Storage:** Attendance data is inherently relational: users belong to departments; departments have policies; attendance records link to audit trails and correction requests. Relational foreign keys and transactional locks prevent race conditions like simultaneous double check-ins.
5. **Argon2id:** Winner of the Password Hashing Competition, Argon2id provides superior resistance against both GPU-accelerated brute force attacks and side-channel timing attacks compared to legacy bcrypt or SHA variants.

---

## 7. Security, Compliance & Data Privacy Architecture

### 7.1 Zero-Biometric Compliance & Identity Verification
- **Explicit Prohibition:** AttendFlow AI does **not** capture, store, or process facial vectors, voiceprints, fingerprints, or iris scans. This eliminates compliance burdens under GDPR Article 9 (Special Category Data), BIPA (Illinois Biometric Information Privacy Act), and CCPA.
- **Session-Based Verification:** Identity is established exclusively via authenticated sessions. Requests originating from the chat UI inherit the authenticated session claims (`user_id`, `role`, `department_id`, `token_version`).

### 7.2 Strict AI Sandboxing & Defense Against Indirect Injection
The AI model is **never** granted direct SQL access, shell access, or raw table permissions.

```
       [User Message in Chat]
                 |
                 v
       +---------------------------------------------+
       |         LangGraph Safety Boundary           |
       |  1. System Prompt Sanitization              |
       |  2. Role Verification                       |
       +---------------------------------------------+
                 |
                 v [Structured Tool Call Schema]
       +---------------------------------------------+
       |        FastAPI Validation Layer             |
       |  1. Pydantic Type & Range Validation        |
       |  2. Session Token Context Injection         |
       |  3. Business Rule Verification              |
       +---------------------------------------------+
                 |
                 v [Authorized ORM Execution]
       +---------------------------------------------+
       |        PostgreSQL Database Engine           |
       +---------------------------------------------+
```

1. **Context Injection:** When the AI invokes `execute_check_in()`, it cannot specify the `employee_id` parameter arbitrarily. The backend automatically injects the authenticated `user_id` extracted from the cryptographically verified JWT cookie. Employee A cannot mark attendance for Employee B through conversational manipulation.
2. **Deterministic Output Schemas:** All tool outputs and LLM intents are validated against strict Pydantic schemas. If the model outputs malformed arguments or hallucinated parameters, the execution is trapped and rejected by the backend.

### 7.3 Multi-Layered Authentication & Token Architecture
- **Access Tokens:** Short-lived JWTs (15-minute expiration) signed with `RS256` or `HS256` containing `sub`, `role`, and `exp`.
- **Refresh Tokens:** Long-lived tokens (7-day expiration) stored in Redis with one-time rotation. Every refresh invalidates the previous refresh token.
- **Cookie Security Flags:**
  - `HttpOnly = True` (Inaccessible to JavaScript; prevents XSS exfiltration).
  - `Secure = True` (Transmitted strictly over TLS/HTTPS).
  - `SameSite = Lax / Strict` (Immune to CSRF exploitation).

### 7.4 Tamper-Proof Audit Logging
Every modification to an attendance state generates an immutable record in the `audit_logs` table:

```sql
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_name VARCHAR(50) NOT NULL,          -- e.g. 'attendance_records'
    entity_id UUID NOT NULL,                    -- Record ID
    action VARCHAR(50) NOT NULL,                 -- 'CHECK_IN', 'CHECK_OUT', 'MANUAL_CORRECTION'
    performed_by UUID NOT NULL REFERENCES users(id),
    previous_state JSONB,
    new_state JSONB,
    ip_address VARCHAR(45) NOT NULL,
    user_agent TEXT NOT NULL,
    server_timestamp TIMESTAMPTZ DEFAULT clock_timestamp()
);
```

### 7.5 API Defense & Rate Limiting
- **Redis Sliding-Window Rate Limiter:**
  - `/api/v1/auth/login`: Maximum 5 attempts per 15-minute window per IP (brute-force defense).
  - `/api/v1/chat/message`: Maximum 20 requests per minute per user (prevents LLM resource exhaustion and denial-of-wallet).
  - General API endpoints: Maximum 120 requests per minute per user.

---

## 8. Relational Data Model (Schema Specification)

```mermaid
erDiagram
    DEPARTMENTS ||--o{ USERS : "belongs to"
    USERS ||--o{ ATTENDANCE_RECORDS : "logs"
    USERS ||--o{ LEAVE_REQUESTS : "applies for"
    USERS ||--o{ CORRECTION_REQUESTS : "submits"
    USERS ||--o{ AUDIT_LOGS : "triggers"
    DEPARTMENTS ||--|| ATTENDANCE_POLICIES : "governed by"

    DEPARTMENTS {
        uuid id PK
        string name
        string code
        uuid manager_id FK
        timestamp created_at
    }

    USERS {
        uuid id PK
        uuid department_id FK
        string email UK
        string password_hash
        string first_name
        string last_name
        string role "EMPLOYEE | ADMIN"
        string status "ACTIVE | SUSPENDED"
        timestamp created_at
    }

    ATTENDANCE_POLICIES {
        uuid id PK
        uuid department_id FK
        time office_start_time
        time office_end_time
        int grace_period_minutes
        float standard_hours
        time absence_cutoff_time
    }

    ATTENDANCE_RECORDS {
        uuid id PK
        uuid user_id FK
        date work_date UK
        timestamptz check_in_time
        timestamptz check_out_time
        string status "ON_TIME | LATE | ABSENT | HALF_DAY"
        float gross_hours
        float net_hours
        float overtime_hours
        boolean is_early_departure
        boolean is_missing_checkout
    }

    LEAVE_REQUESTS {
        uuid id PK
        uuid user_id FK
        string leave_type "CASUAL | SICK | PAID | UNPAID"
        date start_date
        date end_date
        text reason
        string status "PENDING | APPROVED | REJECTED"
        uuid reviewed_by FK
        timestamp reviewed_at
    }

    CORRECTION_REQUESTS {
        uuid id PK
        uuid attendance_record_id FK
        uuid user_id FK
        timestamptz requested_check_in
        timestamptz requested_check_out
        text reason
        string status "PENDING | APPROVED | REJECTED"
        uuid reviewed_by FK
    }

    AUDIT_LOGS {
        uuid id PK
        string entity_name
        uuid entity_id
        string action
        uuid performed_by FK
        jsonb previous_state
        jsonb new_state
        string ip_address
        timestamptz server_timestamp
    }
```

---

## 9. Functional & Non-Functional Requirements

### 9.1 Functional Requirements (FR)

| Req ID | Category | Description | Verification Criterion |
| :--- | :--- | :--- | :--- |
| **FR-01** | Authentication | System authenticates users via email and Argon2id-hashed passwords. | Passwords hashed with memory cost $\ge 64$MB; invalid creds rejected. |
| **FR-02** | Session Mgmt | System issues secure HttpOnly JWTs with refresh token rotation. | Token cannot be read via `document.cookie`; refresh invalidates parent. |
| **FR-03** | Chat Check-In | Employee can initiate check-in via natural language in chatbot. | Intent detected with $>95\%$ confidence; check-in saved with UTC time. |
| **FR-04** | Punctuality Flag | System marks check-ins past 09:10:00 AM as Late Arrival. | Automated calculation matching policy threshold to the millisecond. |
| **FR-05** | Duplicate Guard | System rejects multiple check-ins on the same calendar day. | Database unique constraint on `(user_id, work_date)` prevents duplicate. |
| **FR-06** | Chat Check-Out | Employee can execute check-out via chat; records departure time. | Rejects if check-in missing; computes gross and net duration. |
| **FR-07** | Lunch Deduction | System subtracts 1 hour for shifts with $\ge 5$ hours duration. | Net hours calculation verified against automated unit test suites. |
| **FR-08** | Early Departure | System flags check-outs before 06:00 PM as Early Departure. | Boolean flag `is_early_departure` set to true with duration delta. |
| **FR-09** | Absence Sweeper | Automated 11:30 AM job marks un-checked-in employees as Absent. | Excludes approved leaves and holidays; inserts record automatically. |
| **FR-10** | Nightly Sweeper | Automated 11:59 PM job flags open check-ins as Missing Check-Out. | Status set to `Missing Check-Out`; alerts employee next login. |
| **FR-11** | Leave Assistant | AI chatbot extracts leave type, date range, and reason from chat. | Structured tool invocation matching Pydantic model with validation. |
| **FR-12** | Admin Monitor | Live dashboard showing real-time presence counts and roster. | WebSockets / SWR refresh within 5 seconds of event occurrence. |
| **FR-13** | Corrections | Employee can petition for corrected timestamps; Admin approves. | Approval updates attendance record and writes immutable audit log. |
| **FR-14** | Reporting | Admin can generate and export filtered reports (CSV, PDF). | Exports contain all calculated hours, late counts, and employee IDs. |

### 9.2 Non-Functional Requirements (NFR)

- **Performance & Latency:**
  - Chatbot end-to-end response time $\le 1.8$ seconds (using `gpt-4o-mini` streaming).
  - Standard REST API response latency $\le 120$ milliseconds for $99\%$ of requests (p99).
- **Scalability:**
  - Architecture designed to support 2,500 concurrent active users with horizontal FastAPI worker scaling.
  - Database indexed on `(user_id, work_date)` ensuring $O(\log N)$ query lookup times.
- **Availability & Resilience:**
  - Target system uptime of $99.9\%$ during official working hours.
  - Automated database backup schedule (daily snapshot + continuous WAL archiving).
- **Security & Integrity:**
  - Strict compliance with OWASP Top 10 API Security guidelines.
  - All communication strictly encrypted with TLS 1.3 in transit and AES-256 at rest.
  - Client timestamps strictly rejected; 100% server-authoritative time sources via NTP.

---

## 10. Phased Implementation Roadmap

```
+---------------------------------------------------------------------------------------------------------+
|                                    IMPLEMENTATION ROADMAP PHASES                                        |
+---------------------------------------------------------------------------------------------------------+
| Phase 1: Architecture, Requirements & Schema Design  [CURRENT PHASE - COMPLETED]                       |
| Phase 2: Database Layer, Models, Migrations & Core FastAPI Authentication Services                      |
| Phase 3: Attendance Engine, Business Logic Calculations & Automated Celery Sweepers                   |
| Phase 4: LangGraph AI Agent Orchestration, Tool Calling & Intent Recognition Pipeline                   |
| Phase 5: Next.js Frontend Development (Dashboards, Chat Widget, History Views, Admin Portals)           |
| Phase 6: End-to-End Integration, Security Hardening, Audit Verification & Production Deployment         |
+---------------------------------------------------------------------------------------------------------+
```

---

## 11. Sign-Off & Verification Checklist

- [x] Elimination of biometric and facial recognition dependencies confirmed.
- [x] Server-authoritative timestamp requirement established.
- [x] AI agent sandboxed from direct database execution.
- [x] Role-Permission Matrix fully articulated.
- [x] Configurable grace periods and absence business rules documented.
- [x] Relational schema and state transition diagrams approved.
