import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth-user';
import { isDirectManagerOf, isHrOrAdmin } from '../common/access';

@Policy()
export class EmployeePolicy {
  /** Create, edit, deactivate and reactivate employees: HR and Admin. */
  manage(user: AuthUser | null): boolean {
    return isHrOrAdmin(user);
  }

  /** See salary, national ID and bank details: HR and Admin only. */
  viewSensitive(user: AuthUser | null): boolean {
    return isHrOrAdmin(user);
  }

  /** Open one record: HR and Admin, the employee themself, or their direct manager. */
  viewRecord(user: AuthUser | null, employee: { id: string; managerId: string | null }): boolean {
    if (!user) {
      return false;
    }
    return isHrOrAdmin(user) || user.employeeId === employee.id || isDirectManagerOf(user, employee.managerId);
  }
}
