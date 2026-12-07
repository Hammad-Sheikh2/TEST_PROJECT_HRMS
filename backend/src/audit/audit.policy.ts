import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth-user';
import { isAdmin } from '../common/access';

@Policy()
export class AuditPolicy {
  /** The audit trail is visible to Admin accounts only. */
  read(user: AuthUser | null): boolean {
    return isAdmin(user);
  }
}
