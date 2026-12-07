import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthorizationService } from '@nestjs/authorization';
import { PasswordHasher } from '@nestjs/authentication';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth-user';
import { Page, pageOf, pageWindow } from '../common/pagination';
import { diffChanges } from '../common/redact';
import { UserAccountPolicy } from './user-account.policy';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { ListUsersQueryDto } from './dto/list-users.query';

const USER_SELECT = {
  id: true,
  username: true,
  email: true,
  role: true,
  isActive: true,
  employeeId: true,
  lastLoginAt: true,
  createdAt: true,
  employee: { select: { id: true, firstName: true, lastName: true, employeeNumber: true } },
} satisfies Prisma.UserSelect;

/** The account fields that can change, used for audit diffs. The password hash is never included. */
function accountSnapshot(account: {
  username: string;
  email: string;
  role: string;
  isActive: boolean;
  employeeId: string | null;
}): Record<string, unknown> {
  return {
    username: account.username,
    email: account.email,
    role: account.role,
    isActive: account.isActive,
    employeeId: account.employeeId,
  };
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly audit: AuditService,
    private readonly authz: AuthorizationService,
  ) {}

  async list(query: ListUsersQueryDto): Promise<Page<unknown>> {
    const term = query.search?.trim();
    const where: Prisma.UserWhereInput = term
      ? {
          OR: [
            { username: { contains: term, mode: 'insensitive' } },
            { email: { contains: term, mode: 'insensitive' } },
          ],
        }
      : {};

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({ where, select: USER_SELECT, orderBy: { username: 'asc' }, ...pageWindow(query) }),
      this.prisma.user.count({ where }),
    ]);
    return pageOf(rows, total, query);
  }

  async create(actor: AuthUser, dto: CreateUserDto) {
    if (dto.role === 'ADMIN' && !(await this.authz.can(UserAccountPolicy, 'changeAdmin', actor))) {
      throw new ForbiddenException('Only an Admin can create an Admin account');
    }
    if (dto.employeeId) {
      await this.requireEmployee(dto.employeeId);
    }

    const passwordHash = await this.hasher.hash(dto.password);
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          username: dto.username.toLowerCase(),
          email: dto.email.toLowerCase(),
          passwordHash,
          role: dto.role,
          employeeId: dto.employeeId ?? null,
        },
        select: USER_SELECT,
      });
      await this.audit.record(
        {
          action: 'CREATE',
          entityType: 'User',
          entityId: created.id,
          actorId: actor.id,
          actorUsername: actor.username,
          changes: accountSnapshot(created),
        },
        tx,
      );
      return created;
    });
  }

  async update(actor: AuthUser, id: string, dto: UpdateUserDto) {
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) {
      throw new NotFoundException('User not found');
    }
    const touchesAdmin = target.role === 'ADMIN' || dto.role === 'ADMIN';
    if (touchesAdmin && !(await this.authz.can(UserAccountPolicy, 'changeAdmin', actor))) {
      throw new ForbiddenException('Only an Admin can change an Admin account');
    }
    if (target.id === actor.id && dto.isActive === false) {
      throw new BadRequestException('You cannot deactivate your own account');
    }
    if (dto.employeeId) {
      await this.requireEmployee(dto.employeeId);
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: { role: dto.role, isActive: dto.isActive, employeeId: dto.employeeId },
        select: USER_SELECT,
      });
      const diff = diffChanges(accountSnapshot(target), accountSnapshot(updated));
      if (diff) {
        await this.audit.record(
          {
            action: 'UPDATE',
            entityType: 'User',
            entityId: id,
            actorId: actor.id,
            actorUsername: actor.username,
            changes: diff,
          },
          tx,
        );
      }
      return updated;
    });
  }

  async resetPassword(actor: AuthUser, id: string, dto: ResetPasswordDto) {
    const target = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true, username: true },
    });
    if (!target) {
      throw new NotFoundException('User not found');
    }
    if (target.role === 'ADMIN' && !(await this.authz.can(UserAccountPolicy, 'changeAdmin', actor))) {
      throw new ForbiddenException('Only an Admin can reset the password of an Admin account');
    }

    const passwordHash = await this.hasher.hash(dto.newPassword);
    await this.prisma.$transaction(async (tx) => {
      // Setting passwordChangedAt signs the user out everywhere, because earlier tokens are refused
      await tx.user.update({ where: { id }, data: { passwordHash, passwordChangedAt: new Date() } });
      await this.audit.record(
        {
          action: 'PASSWORD_CHANGE',
          entityType: 'User',
          entityId: id,
          actorId: actor.id,
          actorUsername: actor.username,
        },
        tx,
      );
    });
    return { id: target.id, username: target.username, message: 'Password reset. The user must sign in again.' };
  }

  private async requireEmployee(employeeId: string): Promise<void> {
    const employee = await this.prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true } });
    if (!employee) {
      throw new BadRequestException('Employee not found');
    }
  }
}
