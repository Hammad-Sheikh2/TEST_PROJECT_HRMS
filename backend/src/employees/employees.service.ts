import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthorizationService } from '@nestjs/authorization';
import type { EmployeeStatus, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth-user';
import { employeeScope } from '../common/access';
import { Page, pageOf, pageWindow } from '../common/pagination';
import { diffChanges } from '../common/redact';
import { toDbDate } from '../common/dates';
import { EmployeePolicy } from './employee.policy';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { ListEmployeesQueryDto } from './dto/list-employees.query';
import { EmployeeView, employeeInclude, employeeSnapshot, toEmployeeView } from './employee.view';

// Guards the manager-chain walk against corrupted data.
const MAX_MANAGER_CHAIN = 100;

@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly authz: AuthorizationService,
  ) {}

  /** Employees the caller may see: everyone for HR and Admin, otherwise self and direct reports. */
  async list(actor: AuthUser, query: ListEmployeesQueryDto): Promise<Page<EmployeeView>> {
    const filters: Prisma.EmployeeWhereInput[] = [employeeScope(actor)];

    const term = query.search?.trim();
    if (term) {
      filters.push({
        OR: [
          { firstName: { contains: term, mode: 'insensitive' } },
          { lastName: { contains: term, mode: 'insensitive' } },
          { email: { contains: term, mode: 'insensitive' } },
        ],
      });
    }
    if (query.departmentId) {
      filters.push({ departmentId: query.departmentId });
    }
    if (query.status) {
      filters.push({ status: query.status });
    }

    const where: Prisma.EmployeeWhereInput = { AND: filters };
    const includeSensitive = await this.canViewSensitive(actor);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.employee.findMany({
        where,
        include: employeeInclude,
        orderBy: { employeeNumber: 'asc' },
        ...pageWindow(query),
      }),
      this.prisma.employee.count({ where }),
    ]);
    return pageOf(
      rows.map((row) => toEmployeeView(row, includeSensitive)),
      total,
      query,
    );
  }

  /** One employee, if the caller may view that record. */
  async findVisible(actor: AuthUser, id: string): Promise<EmployeeView> {
    const row = await this.prisma.employee.findUnique({ where: { id }, include: employeeInclude });
    const allowed =
      row !== null &&
      (await this.authz.can(EmployeePolicy, 'viewRecord', actor, { id: row.id, managerId: row.managerId }));
    if (!row || !allowed) {
      // Not found rather than forbidden: people outside a team cannot tell that the record exists.
      throw new NotFoundException('Employee not found');
    }
    return toEmployeeView(row, await this.canViewSensitive(actor));
  }

  async create(actor: AuthUser, dto: CreateEmployeeDto): Promise<EmployeeView> {
    await this.assertReferences(dto);

    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.employee.create({
        data: {
          firstName: dto.firstName.trim(),
          lastName: dto.lastName.trim(),
          email: dto.email.toLowerCase(),
          phone: dto.phone ?? null,
          hireDate: toDbDate(dto.hireDate),
          departmentId: dto.departmentId ?? null,
          designationId: dto.designationId ?? null,
          managerId: dto.managerId ?? null,
          nationalId: dto.nationalId ?? null,
          bankAccount: dto.bankAccount ?? null,
          salary: dto.salary ?? null,
        },
        include: employeeInclude,
      });
      await this.audit.record(
        {
          action: 'CREATE',
          entityType: 'Employee',
          entityId: created.id,
          actorId: actor.id,
          actorUsername: actor.username,
          changes: employeeSnapshot(created),
        },
        tx,
      );
      return created;
    });

    return toEmployeeView(row, await this.canViewSensitive(actor));
  }

  async update(actor: AuthUser, id: string, dto: UpdateEmployeeDto): Promise<EmployeeView> {
    const existing = await this.prisma.employee.findUnique({ where: { id }, include: employeeInclude });
    if (!existing) {
      throw new NotFoundException('Employee not found');
    }
    await this.assertReferences(dto);

    if (dto.managerId) {
      if (dto.managerId === id) {
        throw new BadRequestException('An employee cannot be their own manager');
      }
      if (await this.wouldCreateReportingLoop(id, dto.managerId)) {
        throw new BadRequestException('This manager assignment would create a reporting loop');
      }
    }

    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.employee.update({ where: { id }, data: this.updateData(dto), include: employeeInclude });
      const diff = diffChanges(employeeSnapshot(existing), employeeSnapshot(updated));
      if (diff) {
        await this.audit.record(
          {
            action: 'UPDATE',
            entityType: 'Employee',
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

    return toEmployeeView(row, await this.canViewSensitive(actor));
  }

  /**
   * Deactivates the employee and disables their login in one transaction.
   * Records are kept, never deleted, so attendance and leave history stay intact.
   */
  async setStatus(actor: AuthUser, id: string, status: EmployeeStatus): Promise<EmployeeView> {
    const existing = await this.prisma.employee.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!existing) {
      throw new NotFoundException('Employee not found');
    }
    if (existing.status === status) {
      throw new ConflictException(`Employee is already ${status === 'ACTIVE' ? 'active' : 'inactive'}`);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.employee.update({ where: { id }, data: { status } });
      await tx.user.updateMany({ where: { employeeId: id }, data: { isActive: status === 'ACTIVE' } });
      await this.audit.record(
        {
          action: status === 'ACTIVE' ? 'REACTIVATE' : 'DEACTIVATE',
          entityType: 'Employee',
          entityId: id,
          actorId: actor.id,
          actorUsername: actor.username,
          changes: { status },
        },
        tx,
      );
    });

    const row = await this.prisma.employee.findUniqueOrThrow({ where: { id }, include: employeeInclude });
    return toEmployeeView(row, await this.canViewSensitive(actor));
  }

  private canViewSensitive(actor: AuthUser): Promise<boolean> {
    return this.authz.can(EmployeePolicy, 'viewSensitive', actor);
  }

  /** Builds an update payload from the fields that were sent. An explicit null clears a field. */
  private updateData(dto: UpdateEmployeeDto): Prisma.EmployeeUncheckedUpdateInput {
    const data: Prisma.EmployeeUncheckedUpdateInput = {};
    if (dto.firstName !== undefined) data.firstName = dto.firstName.trim();
    if (dto.lastName !== undefined) data.lastName = dto.lastName.trim();
    if (dto.email !== undefined) data.email = dto.email.toLowerCase();
    if (dto.phone !== undefined) data.phone = dto.phone;
    if (dto.hireDate !== undefined) data.hireDate = toDbDate(dto.hireDate);
    if (dto.departmentId !== undefined) data.departmentId = dto.departmentId;
    if (dto.designationId !== undefined) data.designationId = dto.designationId;
    if (dto.managerId !== undefined) data.managerId = dto.managerId;
    if (dto.nationalId !== undefined) data.nationalId = dto.nationalId;
    if (dto.bankAccount !== undefined) data.bankAccount = dto.bankAccount;
    if (dto.salary !== undefined) data.salary = dto.salary;
    return data;
  }

  /** Walks up the manager chain from the proposed manager. A loop exists if the chain returns to the employee. */
  private async wouldCreateReportingLoop(employeeId: string, managerId: string): Promise<boolean> {
    let cursor: string | null = managerId;
    for (let depth = 0; cursor !== null; depth++) {
      if (cursor === employeeId) {
        return true;
      }
      if (depth >= MAX_MANAGER_CHAIN) {
        return true;
      }
      const next: { managerId: string | null } | null = await this.prisma.employee.findUnique({
        where: { id: cursor },
        select: { managerId: true },
      });
      cursor = next?.managerId ?? null;
    }
    return false;
  }

  /** Rejects references to departments, designations or managers that do not exist. */
  private async assertReferences(refs: {
    departmentId?: string | null;
    designationId?: string | null;
    managerId?: string | null;
  }): Promise<void> {
    if (refs.departmentId) {
      const found = await this.prisma.department.findUnique({ where: { id: refs.departmentId }, select: { id: true } });
      if (!found) throw new BadRequestException('Department not found');
    }
    if (refs.designationId) {
      const found = await this.prisma.designation.findUnique({
        where: { id: refs.designationId },
        select: { id: true },
      });
      if (!found) throw new BadRequestException('Designation not found');
    }
    if (refs.managerId) {
      const found = await this.prisma.employee.findUnique({ where: { id: refs.managerId }, select: { id: true } });
      if (!found) throw new BadRequestException('Manager not found');
    }
  }
}
