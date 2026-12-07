import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth-user';
import { isAdmin, isHrOrAdmin } from '../common/access';

@Policy()
export class UserAccountPolicy {
  /** Create, edit and reset login accounts: HR and Admin. */
  manage(user: AuthUser | null): boolean {
    return isHrOrAdmin(user);
  }

  /** Grant the Admin role, or change an existing Admin account: Admin only. */
  changeAdmin(user: AuthUser | null): boolean {
    return isAdmin(user);
  }
}
