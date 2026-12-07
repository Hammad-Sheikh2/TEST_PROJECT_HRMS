import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth-user';
import { isDirectManagerOf, isHrOrAdmin } from '../common/access';

@Policy()
export class LeavePolicy {
  /** Request leave: only accounts linked to an employee record. */
  request(user: AuthUser | null): boolean {
    return !!user?.employeeId;
  }

  /** Read one request: HR and Admin, the requester, or the requester's direct manager. */
  viewRequest(user: AuthUser | null, req: { employeeId: string; managerId: string | null }): boolean {
    if (!user) {
      return false;
    }
    return isHrOrAdmin(user) || user.employeeId === req.employeeId || isDirectManagerOf(user, req.managerId);
  }

  /**
   * Approve or reject: HR and Admin, or the requester's direct manager acting in the MANAGER role.
   * Nobody decides their own request, including HR and Admin.
   */
  decide(user: AuthUser | null, req: { employeeId: string; managerId: string | null }): boolean {
    if (!user || user.employeeId === req.employeeId) {
      return false;
    }
    return isHrOrAdmin(user) || (user.role === 'MANAGER' && isDirectManagerOf(user, req.managerId));
  }

  /** Cancel a request: the requester, or HR and Admin. */
  cancel(user: AuthUser | null, req: { employeeId: string }): boolean {
    if (!user) {
      return false;
    }
    return user.employeeId === req.employeeId || isHrOrAdmin(user);
  }

  /** Create or edit leave types: HR and Admin. */
  manageTypes(user: AuthUser | null): boolean {
    return isHrOrAdmin(user);
  }
}
