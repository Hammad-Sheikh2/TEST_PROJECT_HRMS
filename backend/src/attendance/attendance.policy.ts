import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth-user';
import { isDirectManagerOf, isHrOrAdmin } from '../common/access';

@Policy()
export class AttendancePolicy {
  /** Clock in and out, and read today's status: only accounts linked to an employee record. */
  clock(user: AuthUser | null): boolean {
    return !!user?.employeeId;
  }

  /** Read one attendance record: HR and Admin, the employee, or their direct manager. */
  viewRecord(user: AuthUser | null, record: { employeeId: string; managerId: string | null }): boolean {
    if (!user) {
      return false;
    }
    return isHrOrAdmin(user) || user.employeeId === record.employeeId || isDirectManagerOf(user, record.managerId);
  }

  /** Create or correct a day's attendance: HR and Admin. */
  correct(user: AuthUser | null): boolean {
    return isHrOrAdmin(user);
  }
}
