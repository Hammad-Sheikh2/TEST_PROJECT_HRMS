import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from './auth-user';

// One message for unknown account, wrong password and inactive account, so responses do not reveal which accounts exist.
const LOGIN_FAILED_MESSAGE = 'Invalid username/email or password';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
  ) {}

  /** Signs in with a username or an email address plus password. */
  async login(identifier: string, password: string) {
    const key = identifier.trim().toLowerCase();
    const account = await this.prisma.user.findFirst({
      where: { OR: [{ username: key }, { email: key }] },
    });

    // With no account, verify() still checks a dummy hash, so response time does not reveal whether the account exists.
    const passwordMatches = await this.hasher.verify(password, account?.passwordHash);
    if (!account || !passwordMatches || !account.isActive) {
      // The identifier is not logged, to keep personal data out of server logs.
      this.logger.warn('Failed sign-in attempt');
      throw new UnauthorizedException(LOGIN_FAILED_MESSAGE);
    }

    const { accessToken, expiresIn } = await this.tokens.issue(account.id);
    await this.prisma.user.update({ where: { id: account.id }, data: { lastLoginAt: new Date() } });
    await this.audit.record({
      action: 'LOGIN',
      entityType: 'User',
      entityId: account.id,
      actorId: account.id,
      actorUsername: account.username,
    });

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn,
      user: toAuthUser(account),
    };
  }

  /** The signed-in account with its linked employee summary. */
  async me(user: AuthUser) {
    const employee = user.employeeId
      ? await this.prisma.employee.findUnique({
          where: { id: user.employeeId },
          select: { id: true, employeeNumber: true, firstName: true, lastName: true, status: true },
        })
      : null;
    return { user, employee };
  }

  /**
   * Changes the caller's password. Earlier tokens stop working, and a fresh token is returned for this session.
   */
  async changePassword(user: AuthUser, currentPassword: string, newPassword: string) {
    const account = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!(await this.hasher.verify(currentPassword, account.passwordHash))) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    if (currentPassword === newPassword) {
      throw new BadRequestException('The new password must be different from the current one');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash: await this.hasher.hash(newPassword), passwordChangedAt: new Date() },
      });
      await this.audit.record(
        {
          action: 'PASSWORD_CHANGE',
          entityType: 'User',
          entityId: user.id,
          actorId: user.id,
          actorUsername: user.username,
        },
        tx,
      );
    });

    const { accessToken, expiresIn } = await this.tokens.issue(user.id);
    return { accessToken, tokenType: 'Bearer', expiresIn };
  }
}

/** Maps a database account to the signed-in user shape. Never includes the password hash. */
export function toAuthUser(account: {
  id: string;
  username: string;
  email: string;
  role: AuthUser['role'];
  employeeId: string | null;
}): AuthUser {
  return {
    id: account.id,
    username: account.username,
    email: account.email,
    role: account.role,
    employeeId: account.employeeId,
  };
}
