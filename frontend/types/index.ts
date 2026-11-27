export type UserRole = "EMPLOYEE" | "ADMIN";

export type AttendanceStatus =
  | "PRESENT_ON_TIME"
  | "PRESENT_LATE"
  | "ABSENT"
  | "HALF_DAY"
  | "EARLY_DEPARTURE"
  | "MISSING_CHECKOUT"
  | "ON_LEAVE";

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  employeeId: string;
  department: string;
  role: UserRole;
  avatarUrl?: string;
  status: "ACTIVE" | "SUSPENDED";
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  employeeName: string;
  employeeId: string;
  department: string;
  workDate: string; // YYYY-MM-DD
  checkInTime: string | null; // HH:MM:SS
  checkOutTime: string | null; // HH:MM:SS
  grossHours: number;
  netHours: number;
  overtimeHours: number;
  status: AttendanceStatus;
  workLocation?: "WFO" | "WFH" | "LOCATION_NOT_VERIFIED" | "LOCATION_UNAVAILABLE";
  latitude?: number | null;
  longitude?: number | null;
  distanceFromOfficeMeters?: number | null;
  geofenceStatus?: "INSIDE" | "OUTSIDE" | "UNVERIFIED" | "UNAVAILABLE";
  isLate: boolean;
  lateMinutes: number;
  isEarlyDeparture: boolean;
  earlyMinutes: number;
  isMissingCheckout: boolean;
}

export interface LeaveRequest {
  id: string;
  userId: string;
  employeeName: string;
  employeeId: string;
  department: string;
  leaveType: "CASUAL" | "SICK" | "PAID" | "UNPAID";
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  appliedAt: string;
  reviewedBy?: string;
  reviewComment?: string;
}

export interface ChatMessage {
  id: string;
  sender: "USER" | "AI";
  text: string;
  timestamp: string;
  intent?: "CHECK_IN" | "CHECK_OUT" | "QUERY_HOURS" | "LEAVE_REQUEST" | "GENERAL";
  statusType?: "SUCCESS" | "WARNING" | "ERROR" | "INFO";
  actionPayload?: any;
}
