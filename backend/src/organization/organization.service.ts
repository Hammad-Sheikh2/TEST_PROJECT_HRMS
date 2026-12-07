import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth-user';
import { diffChanges } from '../common/redact';
import { fromDbDate, toDbDate } from '../common/dates';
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
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ---- Departments ----

  listDepartments() {
    return this.prisma.department.findMany({ orderBy: { name: 'asc' } });
  }

  createDepartment(actor: AuthUser, dto: CreateDepartmentDto) {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.department.create({
        data: { name: dto.name.trim(), description: dto.description ?? null },
      });
      await this.audit.record(
        {
          action: 'CREATE',
          entityType: 'Department',
          entityId: row.id,
          ...actorFields(actor),
          changes: { name: row.name },
        },
        tx,
      );
      return row;
    });
  }

  async updateDepartment(actor: AuthUser, id: string, dto: UpdateDepartmentDto) {
    const before = await this.prisma.department.findUnique({ where: { id } });
    if (!before) {
      throw new NotFoundException('Department not found');
    }
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.department.update({
        where: { id },
        data: { name: dto.name?.trim(), description: dto.description },
      });
      const diff = diffChanges(
        { name: before.name, description: before.description },
        { name: row.name, description: row.description },
      );
      if (diff) {
        await this.audit.record(
          { action: 'UPDATE', entityType: 'Department', entityId: id, ...actorFields(actor), changes: diff },
          tx,
        );
      }
      return row;
    });
  }

  // ---- Designations ----

  listDesignations() {
    return this.prisma.designation.findMany({ orderBy: { title: 'asc' } });
  }

  createDesignation(actor: AuthUser, dto: CreateDesignationDto) {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.designation.create({ data: { title: dto.title.trim() } });
      await this.audit.record(
        {
          action: 'CREATE',
          entityType: 'Designation',
          entityId: row.id,
          ...actorFields(actor),
          changes: { title: row.title },
        },
        tx,
      );
      return row;
    });
  }

  async updateDesignation(actor: AuthUser, id: string, dto: UpdateDesignationDto) {
    const before = await this.prisma.designation.findUnique({ where: { id } });
    if (!before) {
      throw new NotFoundException('Designation not found');
    }
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.designation.update({ where: { id }, data: { title: dto.title?.trim() } });
      const diff = diffChanges({ title: before.title }, { title: row.title });
      if (diff) {
        await this.audit.record(
          { action: 'UPDATE', entityType: 'Designation', entityId: id, ...actorFields(actor), changes: diff },
          tx,
        );
      }
      return row;
    });
  }

  // ---- Holidays ----

  listHolidays(query: ListHolidaysQueryDto) {
    const where = query.year
      ? { date: { gte: toDbDate(`${query.year}-01-01`), lte: toDbDate(`${query.year}-12-31`) } }
      : {};
    return this.prisma.holiday.findMany({ where, orderBy: { date: 'asc' } });
  }

  async createHoliday(actor: AuthUser, dto: CreateHolidayDto) {
    const date = toDbDate(dto.date);
    const existing = await this.prisma.holiday.findUnique({ where: { date } });
    if (existing) {
      throw new ConflictException(`A holiday is already set for ${dto.date}`);
    }
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.holiday.create({ data: { date, name: dto.name.trim() } });
      await this.audit.record(
        {
          action: 'CREATE',
          entityType: 'Holiday',
          entityId: row.id,
          ...actorFields(actor),
          changes: { date: dto.date, name: row.name },
        },
        tx,
      );
      return row;
    });
  }

  async deleteHoliday(actor: AuthUser, id: string): Promise<void> {
    const row = await this.prisma.holiday.findUnique({ where: { id } });
    if (!row) {
      throw new NotFoundException('Holiday not found');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.holiday.delete({ where: { id } });
      await this.audit.record(
        {
          action: 'DELETE',
          entityType: 'Holiday',
          entityId: id,
          ...actorFields(actor),
          changes: { date: fromDbDate(row.date), name: row.name },
        },
        tx,
      );
    });
  }

  /** Holiday dates between two days (inclusive), as a set of 'YYYY-MM-DD' strings. Used when counting leave days. */
  async holidayDatesBetween(start: string, end: string): Promise<Set<string>> {
    const rows = await this.prisma.holiday.findMany({
      where: { date: { gte: toDbDate(start), lte: toDbDate(end) } },
      select: { date: true },
    });
    return new Set(rows.map((row) => fromDbDate(row.date)));
  }
}
