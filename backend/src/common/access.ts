import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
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
 * Limits a query to the employee records the caller may see.
 * `employeeIdColumn` names the column that holds an employee id, for example 'request.employeeId'.
 * HR and Admin see everyone. Everyone else sees themself and their direct reports.
 * An account with no employee record sees nothing.
 */
export function applyEmployeeScope<T extends ObjectLiteral>(
  query: SelectQueryBuilder<T>,
  employeeIdColumn: string,
  user: AuthUser,
): SelectQueryBuilder<T> {
  if (isHrOrAdmin(user)) {
    return query;
  }
  if (!user.employeeId) {
    return query.andWhere('1 = 0');
  }
  // The column must be one of: the caller's own id, or an employee whose manager is the caller
  return query.andWhere(
    `${employeeIdColumn} IN (SELECT visible.id FROM "Employee" visible WHERE visible.id = :scopeEmployeeId OR visible."managerId" = :scopeEmployeeId)`,
    { scopeEmployeeId: user.employeeId },
  );
}
