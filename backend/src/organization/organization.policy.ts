import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth-user';
import { isHrOrAdmin } from '../common/access';

@Policy()
export class OrganizationPolicy {
  /** Create, edit and delete departments, designations and holidays: HR and Admin. Anyone signed in can read them. */
  manage(user: AuthUser | null): boolean {
    return isHrOrAdmin(user);
  }
}
