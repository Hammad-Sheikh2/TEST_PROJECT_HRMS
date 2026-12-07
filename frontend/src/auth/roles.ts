import type { Role } from '../api/types';

/** Roles that manage people records, company setup and user accounts. */
export const HR_ROLES: Role[] = ['ADMIN', 'HR'];

/** Roles that may decide leave requests. Managers can decide only for their direct reports; the API enforces that. */
export const DECIDER_ROLES: Role[] = ['ADMIN', 'HR', 'MANAGER'];

export function isHrOrAdmin(role: Role | null | undefined): boolean {
  return role === 'ADMIN' || role === 'HR';
}
