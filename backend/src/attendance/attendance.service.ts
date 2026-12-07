import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AttendanceRecord } from '../database/entities/attendance-record.entity';
import { Employee } from '../database/entities/employee.entity';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth-user';
import { applyEmployeeScope } from '../common/access';
import { Page, pageOf, pageWindow } from '../common/pagination';
import { addDays, daysBetween, localDateString } from '../common/dates';
import { employeeCode } from '../employees/employee.view';
import { CorrectAttendanceDto, ListAttendanceQueryDto } from './dto/attendance.dto';
import { AttendanceState, attendanceState, workedMinutes } from './work-time';

// Longest range one list request may cover. Keeps queries bounded.
const MAX_RANGE_DAYS = 366;

export interface AttendanceView {
  id: string | null;
  workDate: string;
  clockIn: string | null;
  clockOut: string | null;
  workedMinutes: number | null;
  isCorrected: boolean;
  correctionNote: string | null;
  state: AttendanceState;
}

interface RecordLike {
  id: string;
  workDate: string;
  clockIn: Date | null;
  clockOut: Date | null;
  workedMinutes: number | null;
  isCorrected: boolean;
  correctionNote: string | null;
}

function toView(record: RecordLike | null, workDate: string): AttendanceView {
  return {
    id: record?.id ?? null,
    workDate: record?.workDate ?? workDate,
    clockIn: record?.clockIn?.toISOString() ?? null,
    clockOut: record?.clockOut?.toISOString() ?? null,
    workedMinutes: record?.workedMinutes ?? null,
    isCorrected: record?.isCorrected ?? false,
    correctionNote: record?.correctionNote ?? null,
    state: attendanceState(record),
  };
}

/** Clock actions need an employee record. An account without one has no attendance to record. */
function requireEmployeeId(actor: AuthUser): string {
  if (!actor.employeeId) {
    throw new ForbiddenException('Your account is not linked to an employee record');
  }
  return actor.employeeId;
}

@Injectable()
export class AttendanceService {
  private readonly timeZone: string;

  constructor(
    private readonly db: DataSource,
    @InjectRepository(AttendanceRecord) private readonly records: Repository<AttendanceRecord>,
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    // "Today" for clocking is the calendar date in the office time zone, not the server's.
    this.timeZone = config.getOrThrow<string>('APP_TIMEZONE');
  }

  async today(actor: AuthUser): Promise<AttendanceView> {
    const employeeId = requireEmployeeId(actor);
    const workDate = localDateString(this.timeZone);
    const record = await this.records.findOneBy({ employeeId, workDate });
    return toView(record, workDate);
  }

  async clockIn(actor: AuthUser): Promise<AttendanceView> {
    const employeeId = requireEmployeeId(actor);
    const workDate = localDateString(this.timeZone);
    const now = new Date();

    return this.db.transaction(async (em) => {
      const existing = await em.findOneBy(AttendanceRecord, { employeeId, workDate });
      if (existing?.clockIn) {
        throw new ConflictException(
          existing.clockOut ? 'You have already clocked out today' : 'You are already clocked in',
        );
      }

      const record = existing
        ? await em.save(Object.assign(existing, { clockIn: now }))
        : await em.save(AttendanceRecord, { employeeId, workDate, clockIn: now });

      await this.audit.record(
        {
          action: 'CLOCK_IN',
          entityType: 'AttendanceRecord',
          entityId: record.id,
          actorId: actor.id,
          actorUsername: actor.username,
          changes: { workDate, clockIn: now.toISOString() },
        },
        em,
      );
      return toView(record, workDate);
    });
  }

  async clockOut(actor: AuthUser): Promise<AttendanceView> {
    const employeeId = requireEmployeeId(actor);
    const workDate = localDateString(this.timeZone);
    const now = new Date();

    return this.db.transaction(async (em) => {
      const record = await em.findOneBy(AttendanceRecord, { employeeId, workDate });
      if (!record?.clockIn) {
        throw new ConflictException('You are not clocked in');
      }
      if (record.clockOut) {
        throw new ConflictException('You have already clocked out today');
      }

      const updated = await em.save(
        Object.assign(record, { clockOut: now, workedMinutes: workedMinutes(record.clockIn, now) }),
      );
      await this.audit.record(
        {
          action: 'CLOCK_OUT',
          entityType: 'AttendanceRecord',
          entityId: updated.id,
          actorId: actor.id,
          actorUsername: actor.username,
          changes: { clockOut: now.toISOString(), workedMinutes: updated.workedMinutes },
        },
        em,
      );
      return toView(updated, workDate);
    });
  }

  /** Attendance the caller may see: their own, and their direct reports' for managers, everyone's for HR and Admin. */
  async list(
    actor: AuthUser,
    query: ListAttendanceQueryDto,
  ): Promise<Page<AttendanceView & { employee: { id: string; name: string; employeeCode: string } }>> {
    const to = query.to ?? localDateString(this.timeZone);
    const from = query.from ?? addDays(to, -30);
    if (from > to) {
      throw new BadRequestException('"from" must be on or before "to"');
    }
    if (daysBetween(from, to) > MAX_RANGE_DAYS) {
      throw new BadRequestException(`The date range may cover at most ${MAX_RANGE_DAYS} days`);
    }

    const { skip, take } = pageWindow(query);
    const qb = this.records
      .createQueryBuilder('record')
      .innerJoin('record.employee', 'employee')
      .addSelect(['employee.id', 'employee.firstName', 'employee.lastName', 'employee.employeeNumber'])
      .where('record.workDate BETWEEN :from AND :to', { from, to })
      .orderBy('record.workDate', 'DESC')
      .addOrderBy('record.employeeId', 'ASC')
      .offset(skip)
      .limit(take);
    applyEmployeeScope(qb, 'record.employeeId', actor);
    if (query.employeeId) {
      qb.andWhere('record.employeeId = :employeeId', { employeeId: query.employeeId });
    }

    const [rows, total] = await qb.getManyAndCount();
    return pageOf(
      rows.map((row) => ({
        ...toView(row, row.workDate),
        employee: {
          id: row.employee.id,
          name: `${row.employee.firstName} ${row.employee.lastName}`,
          employeeCode: employeeCode(row.employee.employeeNumber),
        },
      })),
      total,
      query,
    );
  }

  /** HR and Admin: create or correct one employee's record for a day. Every correction is audited. */
  async correct(actor: AuthUser, dto: CorrectAttendanceDto): Promise<AttendanceView> {
    if (!(await this.employees.existsBy({ id: dto.employeeId }))) {
      throw new NotFoundException('Employee not found');
    }

    const clockIn = new Date(dto.clockIn);
    const clockOut = new Date(dto.clockOut);
    if (Number.isNaN(clockIn.getTime()) || Number.isNaN(clockOut.getTime()) || clockOut <= clockIn) {
      throw new BadRequestException('clockOut must be after clockIn');
    }

    const minutes = workedMinutes(clockIn, clockOut);
    const values = {
      clockIn,
      clockOut,
      workedMinutes: minutes,
      isCorrected: true,
      correctionNote: dto.note,
    };
    const key = { employeeId: dto.employeeId, workDate: dto.workDate };

    return this.db.transaction(async (em) => {
      // Update the day's record if it exists, otherwise create it (the unique key on employee and day prevents duplicates)
      const previous = await em.findOneBy(AttendanceRecord, key);
      const record = await em.save(
        AttendanceRecord,
        previous ? Object.assign(previous, values) : { ...key, ...values },
      );

      await this.audit.record(
        {
          action: 'CORRECTION',
          entityType: 'AttendanceRecord',
          entityId: record.id,
          actorId: actor.id,
          actorUsername: actor.username,
          changes: {
            employeeId: dto.employeeId,
            workDate: dto.workDate,
            previousClockIn: previous?.clockIn?.toISOString() ?? null,
            previousClockOut: previous?.clockOut?.toISOString() ?? null,
            clockIn: clockIn.toISOString(),
            clockOut: clockOut.toISOString(),
            note: dto.note,
          },
        },
        em,
      );
      return toView(record, dto.workDate);
    });
  }
}
