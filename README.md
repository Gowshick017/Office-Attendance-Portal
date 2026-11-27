# AttendFlow AI™ — Zero-Touch Autonomous Biometric Attendance & Workplace Management System

[![TRIVIK Technologies](https://img.shields.io/badge/Enterprise-TRIVIK%20Technologies-0052CC.svg?style=for-the-badge)](https://triviktech.com)
[![Next.js 14](https://img.shields.io/badge/Next.js-14.2-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![Python 3.10+](https://img.shields.io/badge/Python-3.10+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://python.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![InsightFace ArcFace](https://img.shields.io/badge/InsightFace-ArcFace%20512--D-FF6F00?style=for-the-badge)](https://github.com/deepinsight/insightface)
[![MySQL 8.0](https://img.shields.io/badge/MySQL-8.0%20Workbench-4479A1?style=for-the-badge&logo=mysql&logoColor=white)](https://mysql.com)
[![SQLite Dual-Layer](https://img.shields.io/badge/SQLite-Resilient%20Fallback-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://sqlite.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com)
[![Windows 10/11](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?style=for-the-badge&logo=windows&logoColor=white)](https://microsoft.com)

---

## 📌 Table of Contents

1. [Executive Summary & System Overview](#-executive-summary--system-overview)
2. [Key Features & Capabilities](#-key-features--capabilities)
3. [Technologies, Languages & Frameworks](#-technologies-languages--frameworks)
4. [System Architecture](#-system-architecture)
5. [End-to-End System Workflows](#-end-to-end-system-workflows)
   - [Workflow 1: Autonomous Laptop Startup Attendance](#workflow-1-autonomous-laptop-startup-attendance)
   - [Workflow 2: Web Authentication & Dashboard Redirection](#workflow-2-web-authentication--dashboard-redirection)
   - [Workflow 3: AI Attendance Assistant & Half-Day Enforcement](#workflow-3-ai-attendance-assistant--half-day-enforcement)
6. [Database Architecture & Schema](#-database-architecture--schema)
7. [Project Directory Layout](#-project-directory-layout)
8. [Prerequisites & System Requirements](#-prerequisites--system-requirements)
9. [Step-by-Step Installation & Setup](#-step-by-step-installation--setup)
10. [Execution & Operational Guide](#-execution--operational-guide)
11. [REST API Reference](#-rest-api-reference)
12. [Default Seed Data & Test Credentials](#-default-seed-data--test-credentials)
13. [Security, Privacy & Anti-Spoofing Policies](#-security-privacy--anti-spoofing-policies)
14. [Troubleshooting & Frequently Asked Questions](#-troubleshooting--frequently-asked-questions)
15. [Company & License](#-company--license)

---

## 📖 Executive Summary & System Overview

**AttendFlow AI™** is an enterprise-grade, zero-touch biometric attendance and workforce management ecosystem developed by **TRIVIK TECHNOLOGIES**. The platform completely eliminates physical fingerprint scanners, RFID cards, manual timesheets, and manual login check-ins by orchestrating an **autonomous facial recognition engine** that runs silently when an employee powers on their corporate workstation.

### The Paradigm Shift
Traditional attendance systems require manual intervention (opening an app, scanning an ID badge, or punching a fingerprint reader). AttendFlow AI automates this entirely:
1. **Zero-Touch Startup Trigger**: When an employee boots their laptop and logs into Windows, the background agent wakes up.
2. **Instant Pre-Flight Deduplication**: The agent verifies if attendance has already been recorded today for this device or employee. If already recorded, the camera **remains strictly OFF**, preserving privacy and power.
3. **512-D Facial Biometric Vectorization**: If not checked in, the system turns on the laptop webcam, verifies liveness and anti-spoofing, extracts a 512-dimensional ArcFace vector embedding, matches it against enrolled profiles in `< 1.2` seconds, and immediately turns off the camera hardware.
4. **Physical Geofencing & Work Location Telemetry**: The system evaluates physical GPS/Wi-Fi positioning against authorized office geofences (Brigade Rubix, Bengaluru), categorizing the day's record as **Work From Office (WFO)** or **Work From Home (WFH)**.
5. **Desktop Toast & Automatic Dashboard Launch**: A native Windows notification chiming success appears, and the employee's personal dashboard opens automatically in their web browser (`http://localhost:3000/employee/dashboard?emp=TT-xxxx`).
6. **Next-Day Re-Login Lockdown Policy**: Employees requesting early checkout or half-day leave have their web session safely terminated and re-login locked until the next working day, in accordance with company policy.

---

## ⚡ Key Features & Capabilities

- **Autonomous Background Execution**: Silent execution mode (`mode: silent`) via Windows Task Scheduler or Windows Startup folder using VBScript (`run_laptop_attendance_silent.vbs`) without flashing command prompts.
- **Deep Learning Biometric Engine**: Powered by InsightFace (`buffalo_s` ArcFace ONNX model) producing 512-dimensional L2-normalized vectors with 99.8%+ accuracy and cosine distance verification (`threshold: >= 70%`).
- **Anti-Spoofing & Liveness Detection**: Real-time multi-frame eye-blink, face-angle variation, and liveness scoring prevents spoofing from printed photos or mobile screens.
- **Camera Privacy Protection**: Hardware webcam tracks are immediately deallocated (`cap.release()`) after capture. If attendance is already marked today, the camera is never turned on.
- **Dynamic Geofence Verification**: Physical Windows Geolocation API integration (`System.Device.Location.GeoCoordinateWatcher`) with Haversine formula calculation against Brigade Rubix corporate headquarters (`lat: 13.03754`, `lon: 77.53582`, `radius: 200m`).
- **Multi-Port Auto-Discovery**: Automatically queries and adapts across ports `3000`, `3001`, and `3002` if port 3000 is occupied by another development server, eliminating developer port collisions.
- **Dual-Layer Database Resilience**:
  - **Primary**: MySQL 8.0 (MySQL Workbench) with connection pooling and relational integrity.
  - **Secondary / Auto-Healing Fallback**: Embedded SQLite (`attendflow.db`) with Write-Ahead Logging (WAL) and foreign key enforcement.
  - **Marker Files**: Daily completion JSON markers ensuring pre-flight checks function even if SQL engines are offline.
- **Employee ID & Corporate Email Dual-Authentication**: Login supports both Employee IDs (`TT-7821`, `TT-4692`) and Corporate Emails (`@triviktech.com`).
- **Cross-Session Employee Isolation**: Strictly isolates session cookies (`trivik_session`), tokens, and local cache. Prevents employee identity leakage on shared machines.
- **Interactive AI Attendance Chatbot**: Embedded natural language conversational assistant for conversational check-ins, check-outs, leave balance inquiries, Karnataka holiday lookups, and ambiguous vs. definite half-day leave handling.
- **Admin Management Console**: Real-time workforce dashboard with live check-in counters, department filters, employee master directory, leave approvals, audit trails, and timesheet exports (CSV / Excel).

---

## 🛠 Technologies, Languages & Frameworks

| Domain / Layer | Technology / Tool | Version / Spec | Purpose & Responsibility |
| :--- | :--- | :--- | :--- |
| **Programming Language** | **Python** | `3.10.x` / `3.11.x` | Laptop startup agent, face recognition engine, database seeding, background daemons. |
| **Programming Language** | **TypeScript** | `5.0+` | Full-stack type-safe Next.js frontend pages, API routes, and database abstraction. |
| **Programming Language** | **SQL** | MySQL 8.0 & SQLite 3 | Relational schema definitions, constraints, triggers, and indices. |
| **Web Framework** | **Next.js (App Router)** | `14.2.x` | React full-stack framework powering server components, API endpoints, and client pages. |
| **UI Library & Styling** | **React & Tailwind CSS** | `React 18`, `Tailwind 3.4` | Responsive, high-performance UI components with glassmorphism dark/light design. |
| **Icons & Design** | **Lucide React** | `^0.453.0` | Production icon set for dashboard widgets, status badges, and action controls. |
| **Face Recognition Engine**| **InsightFace (ArcFace)** | `0.7.3` | State-of-the-art 512-dimensional facial embedding generation via deep convolutional networks. |
| **Inference Runtime** | **ONNX Runtime** | `1.20.1` | Hardware-optimized execution provider (`CPUExecutionProvider`) for ArcFace model. |
| **Computer Vision** | **OpenCV (cv2)** | `4.10.0.84` | Webcam frame capture, face landmark localization, image preprocessing, and HUD overlay. |
| **Scientific Computing** | **NumPy** | `1.26.4` | L2-normalization, cosine similarity calculations, vector distance evaluation. |
| **Primary Database** | **MySQL 8.0** | `8.0.x` (Workbench) | Authoritative enterprise SQL storage for employees, biometrics, logs, and leaves. |
| **Secondary Database** | **SQLite 3** | `3.x` (WAL Mode) | Zero-configuration local database providing offline resilience and fast startup reads. |
| **Python Database Driver** | **PyMySQL & mysql-connector**| `^1.1.0` / `^8.0.0` | Native connection drivers for MySQL executing transactional attendance queries. |
| **Authentication & Tokens**| **JWT (Jose / jsonwebtoken)**| HMAC-SHA256 | Secure session tokens stored in HTTP-only cookies (`trivik_session`). |
| **Password Security** | **Bcrypt** | Salt rounds: 10 | Cryptographic password hashing and timing-safe authentication comparisons. |
| **OS Telemetry & Geo** | **Windows Geolocation API** | PowerShell WinRT | High-accuracy latitude, longitude, and horizontal accuracy without third-party GPS dongles. |
| **OS Notifications** | **Windows Toast (WinRT/PS)** | Native Windows 10/11 | Toast popups notifying employee of check-in status, late arrival, or WFH/WFO state. |
| **Automation & Daemon** | **Windows Task Scheduler** | XML / VBScript | Trigger on user logon executing silent attendance script in background. |

---

## 🏛 System Architecture

The following diagram illustrates the decoupled multi-tier architecture connecting hardware sensors, Python AI engines, the Next.js REST API layer, and dual databases:

```mermaid
flowchart TD
    subgraph ClientLayer["🖥️ Workstation & Browser Tier"]
        Cam["📷 Integrated Laptop Webcam"]
        WinGPS["🛰️ Windows Geolocation (GPS/Wi-Fi)"]
        WinToast["🔔 Windows Native Toast Subsystem"]
        Browser["🌐 Next.js Portal (Employee & Admin UI)"]
    end

    subgraph BiometricLayer["🧠 Python AI & Startup Daemon"]
        PreFlight["🔍 Pre-Flight Daily Check"]
        OpenCV["🎥 OpenCV Frame Acquisition & Anti-Spoof"]
        InsightFace["📐 InsightFace ArcFace (512-D Vectors)"]
        VectorMatch["⚖️ Cosine Similarity Matcher (>= 70%)"]
        GeoCalc["📏 Geofence Evaluator (Haversine Formula)"]
    end

    subgraph AppLayer["🚀 Next.js 14 API Gateway (Port 3000 / 3001)"]
        AuthRouter["🔐 /api/auth/* (Login, Active Session, Me)"]
        FaceRouter["👤 /api/face-attendance (Biometric Verify)"]
        ChatbotRouter["🤖 /api/chatbot (NLP Attendance Agent)"]
        AdminRouter["📊 /api/admin/* (Directory, Reports, Leave)"]
    end

    subgraph DataLayer["💾 Resilient Dual-Layer Persistence"]
        MySQL[("🐬 MySQL 8.0 (attendance_flow)\nPrimary Production DB")]
        SQLite[("📁 SQLite 3 (attendflow.db)\nLocal Auto-Healing Fallback")]
        MarkerFiles["📄 JSON Markers & Active Session Cache"]
    end

    Cam --> OpenCV
    WinGPS --> GeoCalc
    PreFlight -- "Already Checked In" --> WinToast
    PreFlight -- "Not Checked In" --> OpenCV
    OpenCV --> InsightFace --> VectorMatch
    VectorMatch --> GeoCalc
    GeoCalc --> DataLayer
    GeoCalc --> WinToast
    GeoCalc -- "Launch Browser with ?emp=" --> Browser

    Browser <--> AppLayer
    AppLayer <--> DataLayer
```

---

## 🔄 End-to-End System Workflows

### Workflow 1: Autonomous Laptop Startup Attendance

When the employee opens their laptop and signs into Windows:

```mermaid
sequenceDiagram
    autonumber
    actor Employee as 🧑‍💼 Employee
    participant OS as 🪟 Windows OS (Startup)
    participant Agent as 🤖 Startup Agent (Python)
    participant DB as 💾 Database (MySQL/SQLite)
    participant Cam as 📷 Webcam
    participant Toast as 🔔 Windows Toast
    participant Web as 🌐 Web Browser

    Employee->>OS: Boots laptop and logs in
    OS->>Agent: Triggers run_laptop_attendance_silent.vbs
    Agent->>DB: Pre-flight: Has attendance been marked today?
    alt Already Marked Today
        DB-->>Agent: Record Found (e.g. 11:33:45 AM, WFH, Late Arrival)
        Agent->>Toast: Display "Already Recorded Today" Notification
        Note over Agent,Cam: Camera remains strictly OFF
        Agent->>Web: Launch browser: /employee/dashboard?emp=TT-7821
    else Not Marked Today
        Agent->>Cam: Initialize camera & capture frames
        Cam-->>Agent: Video frames (Liveness & Landmark checks)
        Agent->>Agent: Extract 512-D ArcFace biometric vector
        Agent->>DB: Query enrolled face vectors (1:N search)
        DB-->>Agent: Matched: T S Gowshick (TT-7821) [sim: 93.7%]
        Agent->>Cam: Immediately release camera hardware
        Agent->>OS: Query GPS coordinates via GeoCoordinateWatcher
        OS-->>Agent: Lat: 12.9986, Lon: 77.5547, Acc: 100m
        Agent->>Agent: Compute distance from office (Haversine: 4.78 km -> WFH)
        Agent->>Agent: Compute punch time (11:33 AM > 09:30 AM -> Late Arrival)
        Agent->>DB: INSERT into attendance_records & wfh_attendance_records
        Agent->>DB: Write active_session.json (User + Attendance payload)
        Agent->>Toast: Display "Attendance Marked Successfully" + Audio Chime
        Agent->>Web: Launch browser: /employee/dashboard?emp=TT-7821
    end
    Web->>Employee: Displays personal dashboard with live metrics
```

---

### Workflow 2: Web Authentication & Dashboard Redirection

When visiting the web portal manually or via startup redirect:

```mermaid
sequenceDiagram
    autonumber
    actor Employee as 🧑‍💼 Employee
    participant Browser as 💻 Client Browser
    participant API as 🚀 /api/auth/active-session
    participant Login as 🔑 /api/auth/login
    participant DB as 💾 Database

    Employee->>Browser: Enters Employee ID (TT-7821) or Email & Password
    Browser->>Login: POST /api/auth/login
    Login->>DB: Verify credentials (Bcrypt timing-safe)
    DB-->>Login: User Validated
    Login->>Login: Issue signed JWT (HMAC-SHA256)
    Login->>Browser: Set HTTP-only cookie (trivik_session) & return user info
    Browser->>Browser: Redirect to /employee/dashboard?emp=TT-7821
    
    Browser->>API: GET /api/auth/active-session?emp=TT-7821
    API->>API: Validate ?emp parameter & cookie token
    API->>DB: Fetch today's attendance strictly for TT-7821
    DB-->>API: Today's Record (11:33:45 AM, WFH, Late Arrival)
    Note over API: Strict attendance isolation ensures no other employee's record is returned
    API-->>Browser: JSON { authenticated: true, employee, todayRecord }
    Browser->>Employee: Render customized dashboard for T S Gowshick
```

---

### Workflow 3: AI Attendance Assistant & Half-Day Enforcement

Employees can interact with the natural language AI Assistant:

```mermaid
sequenceDiagram
    autonumber
    actor Employee as 🧑‍💼 Employee
    participant UI as 💬 AI Chatbot Interface
    participant NLP as 🧠 /api/chatbot NLP Classifier
    participant DB as 💾 Database
    participant Session as 🔒 Session Manager

    Employee->>UI: Types: "I have to leave early today"
    UI->>NLP: POST /api/chatbot { message: "I have to leave early today" }
    NLP->>NLP: Classify intent: Ambiguous Early Leaving Query
    NLP-->>UI: "Are you planning to take Half-Day leave now? Please confirm by saying 'Yes, confirm half-day'."
    
    Employee->>UI: Types: "Yes, confirm half-day"
    UI->>NLP: POST /api/chatbot { message: "Yes, confirm half-day" }
    NLP->>NLP: Classify intent: DEFINITE Half-Day Logout
    NLP->>DB: UPDATE attendance_records SET status='Half-Day', check_out_time='02:30 PM'
    NLP->>Session: Invalidate active_session.json { authenticated: false, halfDay: true }
    NLP->>Session: Clear trivik_session cookie
    NLP-->>UI: "Your Half-Day Leave is recorded (Check-out: 02:30 PM). Session terminated."
    UI->>Employee: Redirect to login with Next-Day Lock Notice: "Re-login is restricted for the remainder of today."
```

---

## 🗄 Database Architecture & Schema

AttendFlow AI operates on an **authoritative MySQL schema (`attendance_flow`)** synchronized with a resilient local **SQLite store (`attendflow.db`)**.

```mermaid
erDiagram
    DEPARTMENTS ||--o{ POSITIONS : contains
    DEPARTMENTS ||--o{ USERS : assigns
    POSITIONS ||--o{ USERS : assigns
    USERS ||--|| FACE_BIOMETRICS : owns
    USERS ||--o{ ATTENDANCE_RECORDS : logs
    USERS ||--o{ LEAVE_BALANCES : tracks
    USERS ||--o{ LEAVE_REQUESTS : submits
    USERS ||--o{ DEVICES : registers
    USERS ||--o{ AUDIT_LOGS : records
    LEAVE_CATEGORIES ||--o{ LEAVE_BALANCES : classifies
    LEAVE_CATEGORIES ||--o{ LEAVE_REQUESTS : classifies
    ATTENDANCE_RECORDS ||--o| WFO_ATTENDANCE_RECORDS : details
    ATTENDANCE_RECORDS ||--o| WFH_ATTENDANCE_RECORDS : details

    USERS {
        string id PK
        string employee_id UK
        string name
        string email UK
        string password_hash
        string department_name
        string position_title
        string role
        longtext avatar
        boolean is_active
        string created_at
    }

    FACE_BIOMETRICS {
        string id PK
        string user_id FK
        string employee_id
        longtext embedding
        int embedding_dimension
        longtext face_snapshot
        double confidence_baseline
        boolean is_primary
    }

    ATTENDANCE_RECORDS {
        string id PK
        string user_id FK
        string employee_id
        string employee_name
        string employee_email
        string date UK
        string check_in_time
        string check_out_time
        bigint check_in_timestamp
        bigint check_out_timestamp
        string gross_hours
        string net_hours
        string status
        string work_location
        double latitude
        double longitude
        double distance_from_office_meters
        string geofence_status
        string verification_token UK
        double confidence_score
        boolean anti_spoofing_passed
        string source
    }

    OFFICE_LOCATIONS {
        string id PK
        string name
        text address
        double latitude
        double longitude
        double radius_meters
        boolean is_authorized
    }
```

### Table Descriptions
- `departments`: Functional organizational divisions (`Software Engineering`, `AI Research`, `Human Resources`, `Product Management`).
- `positions`: Standard designations with career levels (`Lead Software Engineer`, `Software Engineer`, `HR Admin`).
- `users`: Core employee master profiles including encrypted credentials, corporate emails, and roles (`EMPLOYEE`, `ADMIN`).
- `face_biometrics`: 512-dimensional vector arrays serialized as JSON with primary facial snapshot images.
- `attendance_records`: Authoritative daily log tracking punch times, location, coordinates, punctuality status (`On-Time`, `Late Arrival`, `Half-Day`), and unique verification tokens (`FACE-AI-XXXXXX`).
- `wfo_attendance_records` & `wfh_attendance_records`: Specialized relational subsets maintaining granular geolocation telemetry.
- `leave_categories`, `leave_balances`, `leave_requests`: Leave quota management (`Casual Leave`, `Sick Leave`, `Earned Leave`) with approval audit workflows.
- `office_locations`: Geofencing boundary parameters (Brigade Rubix corporate office, 200m radius).
- `audit_logs`: Immutable security log tracking all login attempts, check-ins, biometric verifications, rate-limit triggers, and administrative overrides.

---

## 📂 Project Directory Layout

```text
Office Attendence/
├── backend/                              # Python Biometric Core & Server Services
│   ├── app/                              # Extended backend modules
│   ├── database/                         # Relational schemas, SQLite db, & migration scripts
│   │   ├── attendflow.db                 # Primary local resilient SQLite database
│   │   ├── schema_mysql.sql              # Production MySQL 8.0 schema script
│   │   ├── schema.sql                    # SQLite schema initialization script
│   │   ├── connection.py                 # Multi-engine database connection manager
│   │   ├── init_db.py                    # Database initialization & employee seeding script
│   │   ├── inspect_db.py                 # CLI diagnostic utility to inspect records
│   │   ├── reset_attendance_data.py      # Resets attendance for fresh test runs
│   │   └── active_session.json           # Live active session snapshot
│   ├── models/                           # Pre-trained deep learning weights
│   │   └── buffalo_s/                    # InsightFace detection & recognition ONNX models
│   ├── scripts/                          # Autonomous background agents & CLI utilities
│   │   ├── laptop_startup_attendance.py  # Primary startup face recognition engine
│   │   ├── face_engine.py                # 512-D ArcFace extractor & vector comparator
│   │   ├── desktop_toast.py              # Windows native notification dispatcher
│   │   ├── reset_today.py                # Clears today's attendance for instant re-testing
│   │   ├── biometric_diagnostic.py       # Camera & face detection diagnostic tester
│   │   ├── setup_startup.ps1             # PowerShell script to register Windows Task Scheduler
│   │   ├── run_laptop_attendance_silent.vbs # Silent VBScript wrapper for Windows Startup
│   │   └── config.json                   # Startup engine parameters & office coordinates
│   ├── tests/                            # Comprehensive Automated Unit & Acceptance Tests
│   │   ├── test_biometric_face_sync.py   # Vector sync & 512-D embedding tests
│   │   ├── test_duplicate_prevention.py  # Single-check-in daily policy tests
│   │   ├── test_employee_identification_e2e.py # End-to-end employee onboarding & check-in
│   │   └── test_gowshick_identification.py # Specific regression & identity isolation tests
│   ├── .env                              # Backend configuration file
│   ├── .env.example                      # Template for backend environment variables
│   ├── requirements.txt                  # Python runtime package dependencies
│   ├── setup_laptop_startup.bat          # One-click Windows startup installer
│   ├── remove_laptop_startup.bat         # Uninstaller for startup task
│   ├── debug_camera_hud.bat              # Launches camera with live visual HUD
│   ├── inspect_database.bat              # Runs database inspector
│   ├── reset_today_attendance.bat        # Resets today's record for instant testing
│   ├── setup_mysql.bat                   # Initializes MySQL tables & seeds data
│   ├── test_mysql_connection.bat         # Validates MySQL connectivity
│   └── test_face_recognition.bat         # Runs biometric test suite
│
├── frontend/                             # Next.js 14 Enterprise Web Portal
│   ├── app/                              # Next.js App Router Pages & API Endpoints
│   │   ├── page.tsx                      # Root page with intelligent active-session routing
│   │   ├── layout.tsx                    # Global HTML root layout & providers
│   │   ├── globals.css                   # Tailwind CSS global design system
│   │   ├── login/                        # Authentication gateway
│   │   │   ├── page.tsx                  # Dual login (Email / Employee ID)
│   │   │   ├── employee/page.tsx         # Employee-specific login entry
│   │   │   └── admin/page.tsx            # Administrator console login
│   │   ├── signup/page.tsx               # Employee registration & face enrollment
│   │   ├── chatbot/page.tsx              # Fullscreen AI Attendance Assistant
│   │   ├── employee/                     # Employee Portal
│   │   │   ├── dashboard/page.tsx        # Personal dashboard & live attendance card
│   │   │   ├── attendance/page.tsx       # Detailed timesheet & punch history
│   │   │   ├── leave/page.tsx            # Leave balance & application form
│   │   │   └── profile/page.tsx          # Employee profile & biometric credentials
│   │   ├── admin/                        # Administrative Portal
│   │   │   ├── dashboard/page.tsx        # Executive analytics & live check-in feed
│   │   │   ├── attendance/page.tsx       # Company-wide attendance records
│   │   │   ├── employees/page.tsx        # Employee directory & profile management
│   │   │   ├── leave/page.tsx            # Leave requests approval queue
│   │   │   ├── reports/page.tsx          # Timesheet export (Excel/CSV) & audit logs
│   │   │   └── settings/page.tsx         # Geofencing & system preferences
│   │   └── api/                          # REST API Endpoints
│   │       ├── auth/                     # Login, logout, active-session, domain verify
│   │       ├── face-attendance/          # Biometric check-in & vector extraction
│   │       ├── attendance/               # Attendance CRUD & timesheet sync
│   │       ├── chatbot/                  # AI Chatbot NLP processor
│   │       ├── geofence/                 # Geofence location evaluator
│   │       ├── leave/                    # Leave balances & requests
│   │       └── reports/export/           # Report generator
│   ├── components/                       # Reusable React UI Components
│   │   ├── attendance-portal.tsx         # Main entry portal & quick-access controls
│   │   ├── employee/                     # EmployeeHeader, EmployeeSidebar
│   │   └── admin/                        # AdminHeader, AdminSidebar
│   ├── lib/                              # Client & Server Helper Libraries
│   │   ├── server/                       # db.ts, auth.ts, mysql.ts, paths.ts, security.ts
│   │   ├── attendanceStorage.ts          # LocalStorage sync & state persistence
│   │   ├── geolocation.ts                # Client-side HTML5 geofencing helper
│   │   └── holidays.ts                   # Official Karnataka state holiday calendar
│   ├── data/                             # Backup JSON records & active session mirror
│   ├── .env.local                        # Frontend local environment configuration
│   ├── package.json                      # Node.js dependencies & scripts
│   ├── tailwind.config.ts                # Tailwind design configuration
│   └── tsconfig.json                     # TypeScript compiler options
│
├── reset_today_attendance.bat            # Root convenience batch script to reset today's check-in
├── .gitignore                            # Git exclusion rules
└── README.md                             # Comprehensive Project Documentation
```

---

## 💻 Prerequisites & System Requirements

Before setting up AttendFlow AI, ensure your development or host machine meets the following criteria:

- **Operating System**: **Windows 10 / Windows 11 (64-bit)** recommended to take full advantage of native Windows Geolocation (`GeoCoordinateWatcher`) and Windows Toast Notifications. *(Linux and macOS support core web features with IP-based geolocation fallback).*
- **Python**: **Python 3.10.x** or **3.11.x** (64-bit). *Ensure `pip` and "Add Python to PATH" are selected during installation.*
- **Node.js**: **Node.js 18.x** or **20.x LTS** with `npm` package manager.
- **Hardware**: Integrated laptop webcam or external USB webcam (`cv2.VideoCapture(0)`).
- **Database (Optional for Advanced Setup)**: **MySQL 8.0** / MySQL Workbench. *(If MySQL is not installed, the system automatically runs on the integrated SQLite auto-healing engine without any setup).*

---

## 🚀 Step-by-Step Installation & Setup

### Step 1: Open the Project Directory
Open PowerShell or Command Prompt in the project folder:
```powershell
cd "C:\Users\gowshick\OneDrive\Desktop\Office Attendence"
```

### Step 2: Configure the Backend Python Environment
1. Navigate to the `backend` directory:
   ```powershell
   cd backend
   ```
2. Create and activate a Python virtual environment:
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\activate
   ```
3. Install required Python packages:
   ```powershell
   pip install --upgrade pip
   pip install -r requirements.txt
   ```

### Step 3: Configure Environment Variables
1. Backend `.env`: Verify `backend/.env` exists. If configuring a fresh instance:
   ```powershell
   cp .env.example .env
   ```
   *Key variables in `backend/.env`:*
   ```ini
   PORT=3000
   API_URL="http://localhost:3000"
   DB_TYPE="mysql"
   DB_HOST="localhost"
   DB_PORT=3306
   DB_USER="root"
   DB_PASSWORD="YourPasswordHere"
   DB_NAME="attendance_flow"
   DB_PATH="database/attendflow.db"
   CONFIDENCE_THRESHOLD=0.70
   ```
2. Frontend `.env.local`: Verify `frontend/.env.local`:
   ```ini
   NEXT_TELEMETRY_DISABLED=1
   DB_TYPE=mysql
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=YourPasswordHere
   DB_NAME=attendance_flow
   ```

### Step 4: Initialize the Database
Initialize tables and seed default employee profiles (`T S Gowshick`, `Mani Maran`, `Admin`):
```powershell
python database\init_db.py
```
*(If MySQL is not running, the script seamlessly initializes `backend/database/attendflow.db` and synchronizes all biometric records).*

### Step 5: Install Frontend Node Dependencies
In a new terminal window or from the project root:
```powershell
cd frontend
npm install
```

---

## 🏃 Execution & Operational Guide

### 1. Starting the Next.js Web Portal
From the project root:
```powershell
npm run dev --prefix frontend
```
The portal will launch on **`http://localhost:3000`** *(or `http://localhost:3001` if port 3000 is occupied by another local project)*.

To run Next.js in optimized production mode:
```powershell
npm run build --prefix frontend
npm run start --prefix frontend
```

---

### 2. Running Autonomous Facial Attendance Manually

You can test the face recognition engine directly using three execution modes:

#### A. Silent Background Mode (Default Production Mode)
Runs headlessly, checks pre-flight status, scans your face, marks attendance, issues toast, and exits:
```powershell
python backend\scripts\laptop_startup_attendance.py
```

#### B. Visual Camera HUD Mode (Debugging / Interactive Mode)
Opens a live webcam feed displaying detected face bounding boxes, facial landmarks, eye-blink liveness status, and real-time confidence scores:
```powershell
backend\debug_camera_hud.bat
# Or via python directly:
python backend\scripts\laptop_startup_attendance.py --gui
```

#### C. Simulation Mode (Runs without Camera Hardware)
Simulates a successful check-in for verification on headless servers:
```powershell
python backend\scripts\laptop_startup_attendance.py --simulate
```

---

### 3. Enabling Automatic Laptop Startup Attendance

To make attendance mark **automatically every time you turn on your laptop and log in**:
1. Double-click or run:
   ```powershell
   backend\setup_laptop_startup.bat
   ```
2. This creates a Windows Task Scheduler task (`AttendFlow_LaptopStartupAttendance`) and a Windows Startup folder shortcut linking to `run_laptop_attendance_silent.vbs`.
3. To disable automatic startup at any time, run:
   ```powershell
   backend\remove_laptop_startup.bat
   ```

---

### 4. Resetting Today's Attendance (For Quick Testing)

Because AttendFlow enforces a strict **Single Daily Check-In Policy**, attempting to scan your face a second time on the same day will trigger the pre-flight notice and keep the camera off.

To clear today's attendance so you can test facial recognition again:
```powershell
.\reset_today_attendance.bat
```
*(This cleans today's row in MySQL, SQLite, and removes completion markers).*

---

### 5. Inspecting Database Records
To print a formatted table of all registered employees and today's clock-in records:
```powershell
backend\inspect_database.bat
```

---

### 6. Running the Automated Test Suite
AttendFlow AI includes 26 automated unit and acceptance tests covering ArcFace embeddings, duplicate rejection, identity isolation, and geofencing:
```powershell
python -m unittest discover -s backend/tests -p "test_*.py"
```
**Expected Output**:
```text
Ran 26 tests in 16.820s

OK
```

---

## 📡 REST API Reference

| Endpoint | Method | Description | Request Body / Parameters | Response Status |
| :--- | :---: | :--- | :--- | :---: |
| `/api/auth/active-session` | `GET` | Resolves authoritative active employee session & today's attendance. | `?emp=TT-7821` *(optional query)* | `200 OK` |
| `/api/auth/login` | `POST` | Authenticates employee via Corporate Email or Employee ID. | `{ "email": "TT-7821", "password": "..." }` | `200 OK`, `401 Unauthorized` |
| `/api/auth/logout` | `POST` | Terminates active session and clears auth cookies. | None | `200 OK` |
| `/api/auth/register` | `POST` | Onboards new employee with facial snapshot & 512-D vector. | `{ "name": "...", "email": "...", "snapshot": "base64" }` | `201 Created`, `400 Bad Request` |
| `/api/face-attendance` | `POST` | Processes biometric check-in from webcam embedding. | `{ "embedding": [...512 floats...], "latitude": 13.0 }` | `200 OK`, `404 Not Found` |
| `/api/face-attendance` | `GET` | Pre-flight duplicate check & today's company log. | `?email=gowshick@triviktech.com` | `200 OK` |
| `/api/attendance` | `GET` | Retrieves attendance history for the authenticated user. | Bearer Token / Cookie | `200 OK` |
| `/api/chatbot` | `POST` | NLP Conversational agent for punch, leave, status queries. | `{ "message": "mark my attendance" }` | `200 OK` |
| `/api/geofence` | `POST` | Evaluates latitude & longitude against office perimeter. | `{ "latitude": 13.0375, "longitude": 77.5358 }` | `200 OK` |
| `/api/leave` | `GET` / `POST`| Queries leave balance or submits leave request. | `{ "categoryCode": "SICK", "days": 1 }` | `200 OK`, `201 Created` |
| `/api/reports/export` | `GET` | Exports company timesheets in CSV format. | `?month=11&year=2026` | `200 OK (text/csv)` |

---

## 👥 Default Seed Data & Test Credentials

The database comes pre-seeded with the following employee and administrator profiles for testing:

| Employee Name | Employee ID | Corporate Email | Default Role | Testing Password | Position |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **T S Gowshick** | `TT-7821` | `gowshick@triviktech.com` | `EMPLOYEE` | `Password@123` *(or `Gowshick@123`)* | Lead Software Engineer |
| **Mani Maran** | `TT-4692` | `mani@triviktech.com` | `EMPLOYEE` | `Password@123` *(or `Mani@123`)* | Software Engineer |
| **T S Gowshi** | `TT-6005` | `gowshi@triviktech.com` | `EMPLOYEE` | `Password@123` | Software Engineer |
| **Akaram** | `TT-4258` | `akaram@triviktech.com` | `EMPLOYEE` | `Password@123` | Senior Engineer |
| **TRIVIK HR Admin** | `TT-0001` | `admin@triviktech.com` | `ADMIN` | `Admin@123` *(or `Password@123`)* | System Administrator |

> [!TIP]
> **Dual Authentication**: On the web login portal, you can type **either** the corporate email (e.g. `gowshick@triviktech.com`) **or** the Employee ID (e.g. `TT-7821`).

---

## 🛡️ Security, Privacy & Anti-Spoofing Policies

1. **Biometric Privacy & Vector Storage**: Raw video feeds are never saved to disk. Frames captured by OpenCV are converted in-memory into 512-dimensional floating-point vectors (`ArcFace`). Reconstructing a face image from these vectors is mathematically infeasible.
2. **Camera Hardware Protection**: The webcam is activated strictly during the face-matching window (`< 2 seconds`) and immediately deactivated. When pre-flight check detects attendance is already marked today, the camera is **never opened**.
3. **Session Cookie Isolation**: All authentication cookies (`trivik_session`) are signed using HMAC-SHA256 with `HttpOnly` and `SameSite=Lax` flags, preventing XSS and cross-employee session adoption.
4. **Anti-Spoofing Liveness**: Requires multi-frame temporal landmark validation, rejecting static photos, cutouts, and tablet screens.
5. **Geofence Cryptographic Tokens**: Every attendance record generates a tamper-proof verification token (`FACE-AI-XXXXXX`) incorporating punch time, employee ID, and office distance.
6. **Rate Limiting & Audit Logging**: Brute-force attacks against authentication endpoints trigger automated rate limiting (`10 requests / minute / IP`), logging a security alert to the `audit_logs` table.

---

## ❓ Troubleshooting & Frequently Asked Questions

### 1. The camera doesn't turn on during startup. Why?
- **Expected Behavior**: If your attendance has **already been recorded today**, the pre-flight check deliberately keeps the camera **OFF** to respect your privacy and save power. A toast notification will say: *"Your attendance has already been recorded today."*
- To test the camera again, run `.\reset_today_attendance.bat` to clear today's record.

### 2. Next.js fails to start with "Port 3000 in use".
- AttendFlow includes **dynamic multi-port discovery**. If port 3000 is occupied by another application (e.g. Portfolio), start AttendFlow on port 3001:
  ```powershell
  npm run dev --prefix frontend -- -p 3001
  ```
  The Python startup agent will automatically detect that port 3001 is active and redirect there.

### 3. What if MySQL is offline or not installed?
- AttendFlow features an **auto-healing database architecture**. If MySQL connection fails, the system immediately switches to `backend/database/attendflow.db` (SQLite) with zero data loss or downtime.

### 4. How do I adjust the corporate office coordinates?
- Open `backend/scripts/config.json` and update the `geofencing` block:
  ```json
  "geofencing": {
    "officeName": "Brigade Rubix - Corporate Office",
    "officeLatitude": 13.03754,
    "officeLongitude": 77.53582,
    "geofenceRadiusMeters": 200
  }
  ```

---

## 🏢 Company & License

**AttendFlow AI™** is proprietary software designed and maintained by:

**TRIVIK TECHNOLOGIES PVT. LTD.**  
*602, Block C, 6th Floor, Brigade Rubix, HMT Main Road, Bengaluru – 560 013, Karnataka, India*  
Official Website: [https://triviktech.com](https://triviktech.com)  
Support Contact: `support@triviktech.com` / `admin@triviktech.com`

---
*Copyright © 2026 TRIVIK Technologies. All rights reserved. Confidential and proprietary.*
