import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, FindOptionsWhere, Repository } from 'typeorm';
import { Department } from '../database/entities/department.entity';
import { Designation } from '../database/entities/designation.entity';
import { Holiday } from '../database/entities/holiday.entity';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth-user';
import { diffChanges } from '../common/redact';
import { patchRow } from '../common/query';
import { CreateDepartmentDto, UpdateDepartmentDto } from './dto/department.dto';
import { CreateDesignationDto, UpdateDesignationDto } from './dto/designation.dto';
import { CreateHolidayDto, ListHolidaysQueryDto } from './dto/holiday.dto';

/** Who did it, for audit rows. */
function actorFields(actor: AuthUser) {
  return { actorId: actor.id, actorUsername: actor.username };
}

@Injectable()
export class OrganizationService {
  constructor(
    private readonly db: DataSource,
    @InjectRepository(Department) private readonly departments: Repository<Department>,
    @InjectRepository(Designation) private readonly designations: Repository<Designation>,
    @InjectRepository(Holiday) private readonly holidays: Repository<Holiday>,
    private readonly audit: AuditService,
  ) {}

  // ---- Departments ----

  listDepartments() {
    return this.departments.find({ order: { name: 'ASC' } });
  }

  createDepartment(actor: AuthUser, dto: CreateDepartmentDto) {
    return this.db.transaction(async (em) => {
      const row = await em.save(Department, { name: dto.name.trim(), description: dto.description ?? null });
      await this.audit.record(
        {
          action: 'CREATE',
          entityType: 'Department',
          entityId: row.id,
          ...actorFields(actor),
          changes: { name: row.name },
        },
        em,
      );
      return row;
    });
  }

  async updateDepartment(actor: AuthUser, id: string, dto: UpdateDepartmentDto) {
    const before = await this.departments.findOneBy({ id });
    if (!before) {
      throw new NotFoundException('Department not found');
    }
    return this.db.transaction(async (em) => {
      await patchRow(em, Department, id, { name: dto.name?.trim(), description: dto.description });
      const row = await em.findOneByOrFail(Department, { id });
      const diff = diffChanges(
        { name: before.name, description: before.description },
        { name: row.name, description: row.description },
      );
      if (diff) {
        await this.audit.record(
          { action: 'UPDATE', entityType: 'Department', entityId: id, ...actorFields(actor), changes: diff },
          em,
        );
      }
      return row;
    });
  }

  // ---- Designations ----

  listDesignations() {
    return this.designations.find({ order: { title: 'ASC' } });
  }

  createDesignation(actor: AuthUser, dto: CreateDesignationDto) {
    return this.db.transaction(async (em) => {
      const row = await em.save(Designation, { title: dto.title.trim() });
      await this.audit.record(
        {
          action: 'CREATE',
          entityType: 'Designation',
          entityId: row.id,
          ...actorFields(actor),
          changes: { title: row.title },
        },
        em,
      );
      return row;
    });
  }

  async updateDesignation(actor: AuthUser, id: string, dto: UpdateDesignationDto) {
    const before = await this.designations.findOneBy({ id });
    if (!before) {
      throw new NotFoundException('Designation not found');
    }
    return this.db.transaction(async (em) => {
      await patchRow(em, Designation, id, { title: dto.title?.trim() });
      const row = await em.findOneByOrFail(Designation, { id });
      const diff = diffChanges({ title: before.title }, { title: row.title });
      if (diff) {
        await this.audit.record(
          { action: 'UPDATE', entityType: 'Designation', entityId: id, ...actorFields(actor), changes: diff },
          em,
        );
      }
      return row;
    });
  }

  // ---- Holidays ----

  listHolidays(query: ListHolidaysQueryDto) {
    const where: FindOptionsWhere<Holiday> = query.year
      ? { date: Between(`${query.year}-01-01`, `${query.year}-12-31`) }
      : {};
    return this.holidays.find({ where, order: { date: 'ASC' } });
  }

  async createHoliday(actor: AuthUser, dto: CreateHolidayDto) {
    if (await this.holidays.existsBy({ date: dto.date })) {
      throw new ConflictException(`A holiday is already set for ${dto.date}`);
    }
    return this.db.transaction(async (em) => {
      const row = await em.save(Holiday, { date: dto.date, name: dto.name.trim() });
      await this.audit.record(
        {
          action: 'CREATE',
          entityType: 'Holiday',
          entityId: row.id,
          ...actorFields(actor),
          changes: { date: dto.date, name: row.name },
        },
        em,
      );
      return row;
    });
  }

  async deleteHoliday(actor: AuthUser, id: string): Promise<void> {
    const row = await this.holidays.findOneBy({ id });
    if (!row) {
      throw new NotFoundException('Holiday not found');
    }
    await this.db.transaction(async (em) => {
      await em.delete(Holiday, { id });
      await this.audit.record(
        {
          action: 'DELETE',
          entityType: 'Holiday',
          entityId: id,
          ...actorFields(actor),
          changes: { date: row.date, name: row.name },
        },
        em,
      );
    });
  }

  /** Holiday dates between two days (inclusive), as a set of 'YYYY-MM-DD' strings. Used when counting leave days. */
  async holidayDatesBetween(start: string, end: string): Promise<Set<string>> {
    const rows = await this.holidays.find({
      where: { date: Between(start, end) },
      select: { date: true },
    });
    return new Set(rows.map((row) => row.date));
  }
}
