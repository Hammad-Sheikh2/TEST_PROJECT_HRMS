// Shapes returned by the HRMS API. Keep in step with the backend DTOs and service return values.

export type Role = 'ADMIN' | 'HR' | 'MANAGER' | 'EMPLOYEE';
export type EmployeeStatus = 'ACTIVE' | 'INACTIVE';
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type AttendanceState = 'NOT_CLOCKED_IN' | 'CLOCKED_IN' | 'CLOCKED_OUT';
export type AuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'DEACTIVATE'
  | 'REACTIVATE'
  | 'DELETE'
  | 'LOGIN'
  | 'PASSWORD_CHANGE'
  | 'CLOCK_IN'
  | 'CLOCK_OUT'
  | 'CORRECTION'
  | 'APPROVE'
  | 'REJECT'
  | 'CANCEL';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  role: Role;
  employeeId: string | null;
}

export interface MeResponse {
  user: AuthUser;
  employee: { id: string; employeeNumber: number; firstName: string; lastName: string; status: EmployeeStatus } | null;
}

export interface LoginResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: unknown;
  user: AuthUser;
}

export interface Page<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface Department {
  id: string;
  name: string;
  description: string | null;
}

export interface Designation {
  id: string;
  title: string;
}

export interface Holiday {
  id: string;
  /** Stored as a calendar date; the API returns it as an ISO timestamp at midnight UTC. */
  date: string;
  name: string;
}

export interface EmployeeView {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  hireDate: string;
  status: EmployeeStatus;
  department: { id: string; name: string } | null;
  designation: { id: string; title: string } | null;
  manager: { id: string; name: string; employeeCode: string } | null;
  /** Present only for HR and Admin callers. */
  sensitive?: { nationalId: string | null; bankAccount: string | null; salary: string | null };
}

export interface AttendanceView {
  id: string | null;
  workDate: string;
  clockIn: string | null;
  clockOut: string | null;
  workedMinutes: number | null;
  isCorrected: boolean;
  correctionNote: string | null;
  state: AttendanceState;
}

export interface AttendanceRow extends AttendanceView {
  employee: { id: string; name: string; employeeCode: string };
}

export interface LeaveType {
  id: string;
  name: string;
  annualAllowance: number | null;
  isActive: boolean;
}

export interface LeaveBalance {
  leaveType: { id: string; name: string };
  annualAllowance: number | null;
  approvedDays: number;
  pendingDays: number;
  remainingDays: number | null;
}

export interface LeaveBalances {
  employeeId: string;
  year: number;
  balances: LeaveBalance[];
}

export interface LeaveRequest {
  id: string;
  employee: { id: string; name: string; employeeCode: string };
  leaveType: { id: string; name: string };
  startDate: string;
  endDate: string;
  workingDays: number;
  reason: string | null;
  status: LeaveStatus;
  decidedAt: string | null;
  decisionNote: string | null;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  action: AuditAction;
  entityType: string;
  entityId: string;
  actorId: string | null;
  actorUsername: string | null;
  changes: unknown;
  createdAt: string;
}

export interface UserAccount {
  id: string;
  username: string;
  email: string;
  role: Role;
  isActive: boolean;
  employeeId: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  employee: { id: string; firstName: string; lastName: string; employeeNumber: number } | null;
}

export interface DashboardSummary {
  date: string;
  headcount: {
    activeEmployees: number;
    byDepartment?: { id: string; name: string; activeEmployees: number }[];
  };
  onLeaveToday: { count: number; people: { employeeId: string; name: string; leaveType: string }[] };
  pendingApprovals: number;
  clockedInNow: number;
  myAttendance: { state: AttendanceState; clockIn: string | null; clockOut: string | null } | null;
}
