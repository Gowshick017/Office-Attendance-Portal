# AttendFlow AI – UI/UX Design System & Frontend Architecture Specification (Phase 2)
## Enterprise AI-Powered Attendance Monitoring Platform

---

## 1. Executive Summary & Design System

The frontend architecture of **AttendFlow AI** is built on a clean, modern, enterprise SaaS design system utilizing **Next.js 14+ (App Router)**, **TypeScript**, **Tailwind CSS**, and **Lucide Icons**.

### Design Philosophy
- **Clean & Minimal:** Uncluttered layouts with whitespace hierarchy, avoiding over-dense widgets.
- **Role-Separated Spaces:** Visually distinct atmospheres for Employee Portal (friendly, encouraging indigo/emerald) vs. Admin Portal (authoritative slate-900 / indigo).
- **Zero-Biometric Trust Assurance:** Prominent security badges assuring staff that no facial or fingerprint vectors are ever gathered.
- **Conversational-First:** Embedded AI chat assistant capable of receiving natural language instructions with visual confirmation status badges.

### Color Tokens & Semantic Hierarchy

| Token Name | Hex Code | Purpose |
| :--- | :--- | :--- |
| `brand-50` | `#eef2ff` | Subtle background tints & badge fills |
| `brand-500` | `#6366f1` | Primary interactive highlights |
| `brand-600` | `#4f46e5` | Primary buttons, active tabs, brand icons |
| `brand-700` | `#4338ca` | Button hover states |
| `emerald-600` | `#059669` | On-time attendance confirmations, approved leaves |
| `amber-600` | `#d97706` | Late arrival warnings, pending approvals |
| `rose-600` | `#e11d48` | Absence indicators, rejected requests |
| `slate-900` | `#0f172a` | Admin sidebar background, high-contrast headings |
| `slate-50` | `#f8fafc` | General page canvas background |

---

## 2. Implemented Route Directory & Map

| Route URL | Title | Persona | Key Features |
| :--- | :--- | :--- | :--- |
| `/` | Landing Page | Public | Hero, Features, 5-Step Workflow, Benefits Comparison, CTAs |
| `/login` | Unified Login Portal | All | Role-switcher tab (Employee / Admin) with 1-click test personas |
| `/login/employee` | Employee Sign-In | Employee | Password toggle, remember-me, forgot-password modal, demo autofill |
| `/login/admin` | Admin Sign-In | Admin | Enterprise security styling, TOTP token preview, Argon2id encryption |
| `/employee/dashboard` | Employee Overview | Employee | Summary stat cards, 1-click punches, embedded AI chat, timesheets |
| `/employee/attendance`| Daily Attendance | Employee | Real-time active shift punch card, policy thresholds, hours counter |
| `/employee/history` | Timesheet History | Employee | Filterable historical audit records, gross/net hour calculations |
| `/employee/leave` | Leave Applications | Employee | Casual/Sick/Paid balance cards, new request form, approval timeline |
| `/employee/profile` | Personal Profile | Employee | Verified account details, assigned shift, zero-biometric compliance badge |
| `/chatbot` | Full AI Chatbot | Employee | Conversation sidebar, suggested prompts, formatted attendance confirmations |
| `/admin/dashboard` | Command Center | Admin | Real-time presence roster, 6 KPI cards, pending leave approvals, AI logs |
| `/admin/employees` | Employee Directory | Admin | Active/Suspended staff directory, search, Add Employee modal |
| `/admin/attendance` | Live Attendance | Admin | Complete attendance ledger with filter by department and status |
| `/admin/leave` | Leave Review Desk | Admin | One-click Approve/Reject actions, leave history audit |
| `/admin/reports` | Compliance Reports | Admin | One-click downloads for CSV, XLSX, and PDF executive summaries |
| `/admin/settings` | Attendance Policies| Admin | Office schedule editor, grace period slider, 11:30 AM absence sweeper |

---

## 3. Component Architecture & Design Patterns

### 3.1 Authentication Components (`AuthCard`)
- Located in `components/common/AuthCard.tsx`.
- Centers cards with backdrop blur (`backdrop-blur-sm`), subtle borders (`border-slate-200/90`), and ambient glow shadows.
- Enforces zero-biometric trust badge on every authentication form.

### 3.2 Layout Components
- **Employee Sidebar (`components/employee/EmployeeSidebar.tsx`):** Vertical navigation with active link highlighting, pulse indicator for AI assistant, and user profile drawer.
- **Employee Header (`components/employee/EmployeeHeader.tsx`):** Real-time clock updating every second, human-friendly date formatting, active session badge, and notifications bell.
- **Admin Sidebar (`components/admin/AdminSidebar.tsx`):** Dark enterprise aesthetic (`bg-slate-900`), role badge, distinct iconography, and sign-out handler.
- **Admin Header (`components/admin/AdminHeader.tsx`):** Global search bar for instant employee lookup, active policy indicators, and notification drawer.

### 3.3 Visual Confirmation Distinction in Chatbot
The conversational AI interface in `app/chatbot/page.tsx` strictly distinguishes:
1. **Employee Messages:** Right-aligned, primary brand colored bubbles with user avatar.
2. **AI Text Responses:** Left-aligned, white bubble with assistant bot icon.
3. **Attendance Confirmations:** Emerald green border and background (`bg-emerald-50 border-emerald-300`), checkmark icon, and structured metadata box showing action name, server UTC timestamp, and attendance status credit.
