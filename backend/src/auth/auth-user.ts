import type { Role } from '../generated/prisma/client';

/**
 * The signed-in account as the API sees it.
 * It is loaded from the database on every request, so deactivation and role changes apply at once.
 */
export interface AuthUser {
  id: string;
  username: string;
  email: string;
  role: Role;
  employeeId: string | null;
}
