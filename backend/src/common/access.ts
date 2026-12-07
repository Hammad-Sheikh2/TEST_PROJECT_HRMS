import type { Prisma } from '../generated/prisma/client';
import type { AuthUser } from '../auth/auth-user';

/** True for HR and Admin accounts, which can see and change every employee. */
export function isHrOrAdmin(user: AuthUser | null): boolean {
  return user !== null && (user.role === 'ADMIN' || user.role === 'HR');
}

/** True only for Admin accounts. */
export function isAdmin(user: AuthUser | null): boolean {
  return user !== null && user.role === 'ADMIN';
}

/**
 * True when the user's employee record is the given manager.
 * A user without an employee record is never anyone's manager.
 */
export function isDirectManagerOf(user: AuthUser | null, managerId: string | null): boolean {
  return user !== null && user.employeeId !== null && user.employeeId === managerId;
}

/**
 * Which employee records a user may see in lists.
 * HR and Admin see everyone. Everyone else sees themself and their direct reports.
 * An account with no employee record sees nothing.
 */
export function employeeScope(user: AuthUser): Prisma.EmployeeWhereInput {
  if (isHrOrAdmin(user)) {
    return {};
  }
  if (!user.employeeId) {
    return { id: { in: [] } };
  }
  return { OR: [{ id: user.employeeId }, { managerId: user.employeeId }] };
}
