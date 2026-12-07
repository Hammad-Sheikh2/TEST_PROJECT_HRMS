import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthorizationService } from '@nestjs/authorization';
import { PasswordHasher } from '@nestjs/authentication';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { Employee } from '../database/entities/employee.entity';
import { User } from '../database/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth-user';
import { Page, pageOf, pageWindow } from '../common/pagination';
import { diffChanges } from '../common/redact';
import { likeContains, patchRow } from '../common/query';
import { UserAccountPolicy } from './user-account.policy';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { ListUsersQueryDto } from './dto/list-users.query';

/**
 * The account fields the API returns, with the linked employee summary.
 * The password hash is never selected, so it cannot leak into a response.
 */
function accountQuery(manager: EntityManager) {
  return manager
    .createQueryBuilder(User, 'account')
    .select([
      'account.id',
      'account.username',
      'account.email',
      'account.role',
      'account.isActive',
      'account.employeeId',
      'account.lastLoginAt',
      'account.createdAt',
    ])
    .leftJoin('account.employee', 'employee')
    .addSelect(['employee.id', 'employee.firstName', 'employee.lastName', 'employee.employeeNumber']);
}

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
    private readonly db: DataSource,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    private readonly hasher: PasswordHasher,
    private readonly audit: AuditService,
    private readonly authz: AuthorizationService,
  ) {}

  async list(query: ListUsersQueryDto): Promise<Page<unknown>> {
    const { skip, take } = pageWindow(query);
    const qb = accountQuery(this.db.manager).orderBy('account.username', 'ASC').offset(skip).limit(take);

    const term = query.search?.trim();
    if (term) {
      qb.andWhere('(account.username ILIKE :pattern OR account.email ILIKE :pattern)', {
        pattern: likeContains(term),
      });
    }

    const [rows, total] = await qb.getManyAndCount();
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
    return this.db.transaction(async (em) => {
      const created = await em.save(User, {
        username: dto.username.toLowerCase(),
        email: dto.email.toLowerCase(),
        passwordHash,
        role: dto.role,
        employeeId: dto.employeeId ?? null,
      });
      const account = await accountQuery(em).where('account.id = :id', { id: created.id }).getOneOrFail();
      await this.audit.record(
        {
          action: 'CREATE',
          entityType: 'User',
          entityId: account.id,
          actorId: actor.id,
          actorUsername: actor.username,
          changes: accountSnapshot(account),
        },
        em,
      );
      return account;
    });
  }

  async update(actor: AuthUser, id: string, dto: UpdateUserDto) {
    const target = await this.users.findOneBy({ id });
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

    return this.db.transaction(async (em) => {
      await patchRow(em, User, id, { role: dto.role, isActive: dto.isActive, employeeId: dto.employeeId });
      const updated = await accountQuery(em).where('account.id = :id', { id }).getOneOrFail();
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
          em,
        );
      }
      return updated;
    });
  }

  async resetPassword(actor: AuthUser, id: string, dto: ResetPasswordDto) {
    const target = await this.users.findOne({ where: { id }, select: { id: true, role: true, username: true } });
    if (!target) {
      throw new NotFoundException('User not found');
    }
    if (target.role === 'ADMIN' && !(await this.authz.can(UserAccountPolicy, 'changeAdmin', actor))) {
      throw new ForbiddenException('Only an Admin can reset the password of an Admin account');
    }

    const passwordHash = await this.hasher.hash(dto.newPassword);
    await this.db.transaction(async (em) => {
      // Setting passwordChangedAt signs the user out everywhere, because earlier tokens are refused
      await em.update(User, id, { passwordHash, passwordChangedAt: new Date() });
      await this.audit.record(
        {
          action: 'PASSWORD_CHANGE',
          entityType: 'User',
          entityId: id,
          actorId: actor.id,
          actorUsername: actor.username,
        },
        em,
      );
    });
    return { id: target.id, username: target.username, message: 'Password reset. The user must sign in again.' };
  }

  private async requireEmployee(employeeId: string): Promise<void> {
    if (!(await this.employees.existsBy({ id: employeeId }))) {
      throw new BadRequestException('Employee not found');
    }
  }
}
