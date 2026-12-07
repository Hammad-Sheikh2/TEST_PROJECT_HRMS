import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthorizationService } from '@nestjs/authorization';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, EntityManager, In, LessThanOrEqual, MoreThanOrEqual, Not, Repository } from 'typeorm';
import { Employee } from '../database/entities/employee.entity';
import { LeaveRequest } from '../database/entities/leave-request.entity';
import { LeaveType } from '../database/entities/leave-type.entity';
import { LeaveStatus } from '../database/entities/enums';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth-user';
import { applyEmployeeScope } from '../common/access';
import { Page, pageOf, pageWindow } from '../common/pagination';
import { diffChanges } from '../common/redact';
import { daysBetween, localDateString } from '../common/dates';
import { patchRow } from '../common/query';
import { employeeCode } from '../employees/employee.view';
import { OrganizationService } from '../organization/organization.service';
import { LeavePolicy } from './leave.policy';
import { countWorkingDays } from './working-days';
import {
  CreateLeaveRequestDto,
  CreateLeaveTypeDto,
  LeaveBalancesQueryDto,
  ListLeaveRequestsQueryDto,
  UpdateLeaveTypeDto,
} from './dto/leave.dto';

// Longest single request, in calendar days. Keeps the holiday lookup bounded.
const MAX_REQUEST_DAYS = 366;

/** Shape returned to clients. Omits the manager id, which is only used for checks. */
function toRequestView(row: LeaveRequest) {
  return {
    id: row.id,
    employee: {
      id: row.employee.id,
      name: `${row.employee.firstName} ${row.employee.lastName}`,
      employeeCode: employeeCode(row.employee.employeeNumber),
    },
    leaveType: { id: row.leaveType.id, name: row.leaveType.name },
    startDate: row.startDate,
    endDate: row.endDate,
    workingDays: row.workingDays,
    reason: row.reason,
    status: row.status,
    decidedAt: row.decidedAt?.toISOString() ?? null,
    decisionNote: row.decisionNote,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * A leave request with the employee and leave type summaries the API returns.
 * Only the listed employee columns are selected, so salary and other sensitive fields are never loaded here.
 */
function requestQuery(manager: EntityManager) {
  return manager
    .createQueryBuilder(LeaveRequest, 'request')
    .innerJoin('request.employee', 'employee')
    .addSelect([
      'employee.id',
      'employee.firstName',
      'employee.lastName',
      'employee.employeeNumber',
      'employee.managerId',
    ])
    .innerJoin('request.leaveType', 'leaveType')
    .addSelect(['leaveType.id', 'leaveType.name', 'leaveType.annualAllowance']);
}

/** Date range for a calendar year. A request counts toward the year its start date falls in. */
function yearRange(year: number) {
  return Between(`${year}-01-01`, `${year}-12-31`);
}

interface Usage {
  approved: number;
  pending: number;
}

function actorFields(actor: AuthUser) {
  return { actorId: actor.id, actorUsername: actor.username };
}

@Injectable()
export class LeaveService {
  private readonly timeZone: string;

  constructor(
    private readonly db: DataSource,
    @InjectRepository(LeaveType) private readonly leaveTypes: Repository<LeaveType>,
    @InjectRepository(LeaveRequest) private readonly leaveRequests: Repository<LeaveRequest>,
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    private readonly audit: AuditService,
    private readonly organization: OrganizationService,
    private readonly authz: AuthorizationService,
    config: ConfigService,
  ) {
    this.timeZone = config.getOrThrow<string>('APP_TIMEZONE');
  }

  // ---- Leave types ----

  listTypes() {
    return this.leaveTypes.find({ order: { name: 'ASC' } });
  }

  createType(actor: AuthUser, dto: CreateLeaveTypeDto) {
    return this.db.transaction(async (em) => {
      const row = await em.save(LeaveType, {
        name: dto.name.trim(),
        annualAllowance: dto.annualAllowance ?? null,
        isActive: dto.isActive ?? true,
      });
      await this.audit.record(
        {
          action: 'CREATE',
          entityType: 'LeaveType',
          entityId: row.id,
          ...actorFields(actor),
          changes: { name: row.name, annualAllowance: row.annualAllowance, isActive: row.isActive },
        },
        em,
      );
      return row;
    });
  }

  async updateType(actor: AuthUser, id: string, dto: UpdateLeaveTypeDto) {
    const before = await this.leaveTypes.findOneBy({ id });
    if (!before) {
      throw new NotFoundException('Leave type not found');
    }
    return this.db.transaction(async (em) => {
      await patchRow(em, LeaveType, id, {
        name: dto.name?.trim(),
        annualAllowance: dto.annualAllowance,
        isActive: dto.isActive,
      });
      const row = await em.findOneByOrFail(LeaveType, { id });
      const diff = diffChanges(
        { name: before.name, annualAllowance: before.annualAllowance, isActive: before.isActive },
        { name: row.name, annualAllowance: row.annualAllowance, isActive: row.isActive },
      );
      if (diff) {
        await this.audit.record(
          { action: 'UPDATE', entityType: 'LeaveType', entityId: id, ...actorFields(actor), changes: diff },
          em,
        );
      }
      return row;
    });
  }

  // ---- Balances ----

  /** Allowance, approved days, pending days and what remains, per active leave type, for one employee and year. */
  async balances(actor: AuthUser, query: LeaveBalancesQueryDto) {
    const employeeId = query.employeeId ?? actor.employeeId;
    if (!employeeId) {
      throw new BadRequestException('Choose an employee, or sign in with an account linked to an employee record');
    }

    const scoped = applyEmployeeScope(
      this.employees.createQueryBuilder('employee').select('employee.id').where('employee.id = :employeeId', {
        employeeId,
      }),
      'employee.id',
      actor,
    );
    if (!(await scoped.getOne())) {
      throw new NotFoundException('Employee not found');
    }

    const year = query.year ?? Number(localDateString(this.timeZone).slice(0, 4));
    const [types, usage] = await Promise.all([
      this.leaveTypes.find({ where: { isActive: true }, order: { name: 'ASC' } }),
      this.usageByType(this.db.manager, employeeId, year),
    ]);

    return {
      employeeId,
      year,
      balances: types.map((type) => {
        const used = usage.get(type.id) ?? { approved: 0, pending: 0 };
        return {
          leaveType: { id: type.id, name: type.name },
          annualAllowance: type.annualAllowance,
          approvedDays: used.approved,
          pendingDays: used.pending,
          remainingDays: type.annualAllowance === null ? null : type.annualAllowance - used.approved - used.pending,
        };
      }),
    };
  }

  // ---- Requests ----

  async list(actor: AuthUser, query: ListLeaveRequestsQueryDto): Promise<Page<ReturnType<typeof toRequestView>>> {
    const { skip, take } = pageWindow(query);
    const qb = requestQuery(this.db.manager).orderBy('request.createdAt', 'DESC').offset(skip).limit(take);
    applyEmployeeScope(qb, 'request.employeeId', actor);
    if (query.status) {
      qb.andWhere('request.status = :status', { status: query.status });
    }
    if (query.employeeId) {
      qb.andWhere('request.employeeId = :employeeId', { employeeId: query.employeeId });
    }

    const [rows, total] = await qb.getManyAndCount();
    return pageOf(rows.map(toRequestView), total, query);
  }

  async findVisible(actor: AuthUser, id: string) {
    return toRequestView(await this.loadVisibleRequest(actor, id));
  }

  /**
   * Submits a request. Checks the dates, counts working days, and rejects overlaps and requests beyond the balance.
   * Runs as a serializable transaction so two concurrent requests cannot both use the same balance.
   */
  async createRequest(actor: AuthUser, dto: CreateLeaveRequestDto) {
    if (!actor.employeeId) {
      throw new ForbiddenException('Your account is not linked to an employee record');
    }
    const employeeId = actor.employeeId;

    if (dto.startDate > dto.endDate) {
      throw new BadRequestException('startDate must be on or before endDate');
    }
    if (daysBetween(dto.startDate, dto.endDate) > MAX_REQUEST_DAYS) {
      throw new BadRequestException(`A single request may cover at most ${MAX_REQUEST_DAYS} days`);
    }

    const type = await this.leaveTypes.findOneBy({ id: dto.leaveTypeId });
    if (!type || !type.isActive) {
      throw new BadRequestException('Leave type not found or inactive');
    }

    const holidays = await this.organization.holidayDatesBetween(dto.startDate, dto.endDate);
    const workingDays = countWorkingDays(dto.startDate, dto.endDate, holidays);
    if (workingDays === 0) {
      throw new BadRequestException('The selected dates contain no working days');
    }

    const year = Number(dto.startDate.slice(0, 4));

    const created = await this.db.transaction('SERIALIZABLE', async (em) => {
      const overlap = await em.findOne(LeaveRequest, {
        where: {
          employeeId,
          status: In([LeaveStatus.PENDING, LeaveStatus.APPROVED]),
          startDate: LessThanOrEqual(dto.endDate),
          endDate: MoreThanOrEqual(dto.startDate),
        },
        select: { id: true },
      });
      if (overlap) {
        throw new ConflictException('You already have a pending or approved leave request for overlapping dates');
      }

      if (type.annualAllowance !== null) {
        const used = (await this.usageByType(em, employeeId, year)).get(type.id) ?? { approved: 0, pending: 0 };
        const remaining = type.annualAllowance - used.approved - used.pending;
        if (workingDays > remaining) {
          throw new BadRequestException(
            `Insufficient ${type.name} balance: ${Math.max(remaining, 0)} day(s) left, ${workingDays} requested`,
          );
        }
      }

      const row = await em.save(LeaveRequest, {
        employeeId,
        leaveTypeId: type.id,
        startDate: dto.startDate,
        endDate: dto.endDate,
        workingDays,
        reason: dto.reason ?? null,
      });
      await this.audit.record(
        {
          action: 'CREATE',
          entityType: 'LeaveRequest',
          entityId: row.id,
          ...actorFields(actor),
          changes: { leaveType: type.name, startDate: dto.startDate, endDate: dto.endDate, workingDays },
        },
        em,
      );
      return requestQuery(em).where('request.id = :id', { id: row.id }).getOneOrFail();
    });
    return toRequestView(created);
  }

  /** Approves or rejects a pending request. The authorization policy decides who may act. */
  async decide(actor: AuthUser, id: string, decision: 'APPROVE' | 'REJECT', note?: string) {
    const row = await this.loadVisibleRequest(actor, id);
    if (
      !(await this.authz.can(LeavePolicy, 'decide', actor, {
        employeeId: row.employeeId,
        managerId: row.employee.managerId,
      }))
    ) {
      throw new ForbiddenException(
        "Only the employee's manager, HR or an Admin can decide this request. Nobody can decide their own.",
      );
    }
    if (row.status !== LeaveStatus.PENDING) {
      throw new ConflictException('Only pending requests can be approved or rejected');
    }

    const nextStatus = decision === 'APPROVE' ? LeaveStatus.APPROVED : LeaveStatus.REJECTED;
    const updated = await this.db.transaction('SERIALIZABLE', async (em) => {
      const allowance = row.leaveType.annualAllowance;
      if (decision === 'APPROVE' && allowance !== null) {
        // Count every other open request, so the balance is checked again at decision time
        const year = Number(row.startDate.slice(0, 4));
        const used = (await this.usageByType(em, row.employeeId, year, row.id)).get(row.leaveTypeId) ?? {
          approved: 0,
          pending: 0,
        };
        const remaining = allowance - used.approved - used.pending;
        if (row.workingDays > remaining) {
          throw new BadRequestException(
            `Approving would exceed the ${row.leaveType.name} balance: ${Math.max(remaining, 0)} day(s) left`,
          );
        }
      }

      // The status condition makes this a compare-and-set: a second decision on the same request changes nothing
      const result = await em.update(
        LeaveRequest,
        { id, status: LeaveStatus.PENDING },
        { status: nextStatus, decidedById: actor.id, decidedAt: new Date(), decisionNote: note ?? null },
      );
      if (result.affected !== 1) {
        throw new ConflictException('This request was already decided');
      }

      await this.audit.record(
        {
          action: decision === 'APPROVE' ? 'APPROVE' : 'REJECT',
          entityType: 'LeaveRequest',
          entityId: id,
          ...actorFields(actor),
          changes: {
            status: nextStatus,
            leaveType: row.leaveType.name,
            workingDays: row.workingDays,
            note: note ?? null,
          },
        },
        em,
      );
      return requestQuery(em).where('request.id = :id', { id }).getOneOrFail();
    });
    return toRequestView(updated);
  }

  /** The requester (or HR and Admin) can cancel a pending request, or an approved one that has not started yet. */
  async cancel(actor: AuthUser, id: string) {
    const row = await this.loadVisibleRequest(actor, id);
    if (!(await this.authz.can(LeavePolicy, 'cancel', actor, { employeeId: row.employeeId }))) {
      throw new ForbiddenException('Only the requester or HR can cancel this request');
    }

    const today = localDateString(this.timeZone);
    const cancellable =
      row.status === LeaveStatus.PENDING || (row.status === LeaveStatus.APPROVED && row.startDate > today);
    if (!cancellable) {
      throw new ConflictException('This request can no longer be cancelled');
    }

    const updated = await this.db.transaction(async (em) => {
      const result = await em.update(LeaveRequest, { id, status: row.status }, { status: LeaveStatus.CANCELLED });
      if (result.affected !== 1) {
        throw new ConflictException('This request changed while you were cancelling it. Reload and try again.');
      }
      await this.audit.record(
        {
          action: 'CANCEL',
          entityType: 'LeaveRequest',
          entityId: id,
          ...actorFields(actor),
          changes: { previousStatus: row.status, workingDays: row.workingDays },
        },
        em,
      );
      return requestQuery(em).where('request.id = :id', { id }).getOneOrFail();
    });
    return toRequestView(updated);
  }

  /** Loads a request the caller may view. Returns 404 otherwise, so the record's existence is not revealed. */
  private async loadVisibleRequest(actor: AuthUser, id: string): Promise<LeaveRequest> {
    const row = await requestQuery(this.db.manager).where('request.id = :id', { id }).getOne();
    const visible =
      row !== null &&
      (await this.authz.can(LeavePolicy, 'viewRequest', actor, {
        employeeId: row.employeeId,
        managerId: row.employee.managerId,
      }));
    if (!row || !visible) {
      throw new NotFoundException('Leave request not found');
    }
    return row;
  }

  /** Approved and pending days per leave type for one employee and year. Rejected and cancelled requests are excluded. */
  private async usageByType(
    manager: EntityManager,
    employeeId: string,
    year: number,
    excludeRequestId?: string,
  ): Promise<Map<string, Usage>> {
    const rows = await manager.find(LeaveRequest, {
      where: {
        employeeId,
        status: In([LeaveStatus.PENDING, LeaveStatus.APPROVED]),
        startDate: yearRange(year),
        ...(excludeRequestId ? { id: Not(excludeRequestId) } : {}),
      },
      select: { leaveTypeId: true, status: true, workingDays: true },
    });

    const usage = new Map<string, Usage>();
    for (const row of rows) {
      const entry = usage.get(row.leaveTypeId) ?? { approved: 0, pending: 0 };
      if (row.status === LeaveStatus.APPROVED) {
        entry.approved += row.workingDays;
      } else {
        entry.pending += row.workingDays;
      }
      usage.set(row.leaveTypeId, entry);
    }
    return usage;
  }
}
