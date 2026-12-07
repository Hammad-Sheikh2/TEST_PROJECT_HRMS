import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthorizationService } from '@nestjs/authorization';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Department } from '../database/entities/department.entity';
import { Designation } from '../database/entities/designation.entity';
import { Employee } from '../database/entities/employee.entity';
import { EmployeeStatus } from '../database/entities/enums';
import { User } from '../database/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth-user';
import { applyEmployeeScope } from '../common/access';
import { Page, pageOf, pageWindow } from '../common/pagination';
import { diffChanges } from '../common/redact';
import { likeContains, patchRow } from '../common/query';
import { EmployeePolicy } from './employee.policy';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { ListEmployeesQueryDto } from './dto/list-employees.query';
import { EmployeeView, employeeQuery, employeeSnapshot, toEmployeeView } from './employee.view';

// Guards the manager-chain walk against corrupted data.
const MAX_MANAGER_CHAIN = 100;

@Injectable()
export class EmployeesService {
  constructor(
    private readonly db: DataSource,
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    @InjectRepository(Department) private readonly departments: Repository<Department>,
    @InjectRepository(Designation) private readonly designations: Repository<Designation>,
    private readonly audit: AuditService,
    private readonly authz: AuthorizationService,
  ) {}

  /** Employees the caller may see: everyone for HR and Admin, otherwise self and direct reports. */
  async list(actor: AuthUser, query: ListEmployeesQueryDto): Promise<Page<EmployeeView>> {
    const { skip, take } = pageWindow(query);
    const qb = employeeQuery(this.db.manager).orderBy('employee.employeeNumber', 'ASC').offset(skip).limit(take);
    applyEmployeeScope(qb, 'employee.id', actor);

    const term = query.search?.trim();
    if (term) {
      qb.andWhere(
        '(employee.firstName ILIKE :pattern OR employee.lastName ILIKE :pattern OR employee.email ILIKE :pattern)',
        { pattern: likeContains(term) },
      );
    }
    if (query.departmentId) {
      qb.andWhere('employee.departmentId = :departmentId', { departmentId: query.departmentId });
    }
    if (query.status) {
      qb.andWhere('employee.status = :status', { status: query.status });
    }

    const [rows, total] = await qb.getManyAndCount();
    const includeSensitive = await this.canViewSensitive(actor);
    return pageOf(
      rows.map((row) => toEmployeeView(row, includeSensitive)),
      total,
      query,
    );
  }

  /** One employee, if the caller may view that record. */
  async findVisible(actor: AuthUser, id: string): Promise<EmployeeView> {
    const row = await this.loadEmployee(id);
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

    const row = await this.db.transaction(async (em) => {
      const created = await em.save(Employee, {
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        email: dto.email.toLowerCase(),
        phone: dto.phone ?? null,
        hireDate: dto.hireDate,
        departmentId: dto.departmentId ?? null,
        designationId: dto.designationId ?? null,
        managerId: dto.managerId ?? null,
        nationalId: dto.nationalId ?? null,
        bankAccount: dto.bankAccount ?? null,
        salary: dto.salary ?? null,
      });
      // Reload with the summary relations, so the audit snapshot and the response carry the database values
      const saved = await employeeQuery(em).where('employee.id = :id', { id: created.id }).getOneOrFail();
      await this.audit.record(
        {
          action: 'CREATE',
          entityType: 'Employee',
          entityId: saved.id,
          actorId: actor.id,
          actorUsername: actor.username,
          changes: employeeSnapshot(saved),
        },
        em,
      );
      return saved;
    });

    return toEmployeeView(row, await this.canViewSensitive(actor));
  }

  async update(actor: AuthUser, id: string, dto: UpdateEmployeeDto): Promise<EmployeeView> {
    const existing = await this.loadEmployee(id);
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

    const row = await this.db.transaction(async (em) => {
      await patchRow(em, Employee, id, this.updateData(dto));
      const updated = await employeeQuery(em).where('employee.id = :id', { id }).getOneOrFail();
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
          em,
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
    const existing = await this.employees.findOne({ where: { id }, select: { id: true, status: true } });
    if (!existing) {
      throw new NotFoundException('Employee not found');
    }
    if (existing.status === status) {
      throw new ConflictException(`Employee is already ${status === 'ACTIVE' ? 'active' : 'inactive'}`);
    }

    await this.db.transaction(async (em) => {
      await em.update(Employee, id, { status });
      await em.update(User, { employeeId: id }, { isActive: status === 'ACTIVE' });
      await this.audit.record(
        {
          action: status === 'ACTIVE' ? 'REACTIVATE' : 'DEACTIVATE',
          entityType: 'Employee',
          entityId: id,
          actorId: actor.id,
          actorUsername: actor.username,
          changes: { status },
        },
        em,
      );
    });

    const row = await this.loadEmployee(id);
    if (!row) {
      throw new NotFoundException('Employee not found');
    }
    return toEmployeeView(row, await this.canViewSensitive(actor));
  }

  private loadEmployee(id: string) {
    return employeeQuery(this.db.manager).where('employee.id = :id', { id }).getOne();
  }

  private canViewSensitive(actor: AuthUser): Promise<boolean> {
    return this.authz.can(EmployeePolicy, 'viewSensitive', actor);
  }

  /** Builds an update payload from the fields that were sent. An explicit null clears a field. */
  private updateData(dto: UpdateEmployeeDto): Partial<Employee> {
    return {
      firstName: dto.firstName?.trim(),
      lastName: dto.lastName?.trim(),
      email: dto.email?.toLowerCase(),
      phone: dto.phone,
      hireDate: dto.hireDate,
      departmentId: dto.departmentId,
      designationId: dto.designationId,
      managerId: dto.managerId,
      nationalId: dto.nationalId,
      bankAccount: dto.bankAccount,
      salary: dto.salary,
    };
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
      const next = await this.employees.findOne({ where: { id: cursor }, select: { managerId: true } });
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
    if (refs.departmentId && !(await this.departments.existsBy({ id: refs.departmentId }))) {
      throw new BadRequestException('Department not found');
    }
    if (refs.designationId && !(await this.designations.existsBy({ id: refs.designationId }))) {
      throw new BadRequestException('Designation not found');
    }
    if (refs.managerId && !(await this.employees.existsBy({ id: refs.managerId }))) {
      throw new BadRequestException('Manager not found');
    }
  }
}
