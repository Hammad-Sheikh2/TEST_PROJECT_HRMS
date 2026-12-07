import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth-user';
import { employeeScope } from '../common/access';
import { Page, pageOf, pageWindow } from '../common/pagination';
import { addDays, daysBetween, fromDbDate, localDateString, toDbDate } from '../common/dates';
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
  workDate: Date;
  clockIn: Date | null;
  clockOut: Date | null;
  workedMinutes: number | null;
  isCorrected: boolean;
  correctionNote: string | null;
}

function toView(record: RecordLike | null, workDate: Date): AttendanceView {
  return {
    id: record?.id ?? null,
    workDate: fromDbDate(record?.workDate ?? workDate),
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
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    // "Today" for clocking is the calendar date in the office time zone, not the server's.
    this.timeZone = config.getOrThrow<string>('APP_TIMEZONE');
  }

  async today(actor: AuthUser): Promise<AttendanceView> {
    const employeeId = requireEmployeeId(actor);
    const workDate = toDbDate(localDateString(this.timeZone));
    const record = await this.prisma.attendanceRecord.findUnique({
      where: { employeeId_workDate: { employeeId, workDate } },
    });
    return toView(record, workDate);
  }

  async clockIn(actor: AuthUser): Promise<AttendanceView> {
    const employeeId = requireEmployeeId(actor);
    const workDate = toDbDate(localDateString(this.timeZone));
    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.attendanceRecord.findUnique({
        where: { employeeId_workDate: { employeeId, workDate } },
      });
      if (existing?.clockIn) {
        throw new ConflictException(
          existing.clockOut ? 'You have already clocked out today' : 'You are already clocked in',
        );
      }

      const record = existing
        ? await tx.attendanceRecord.update({ where: { id: existing.id }, data: { clockIn: now } })
        : await tx.attendanceRecord.create({ data: { employeeId, workDate, clockIn: now } });

      await this.audit.record(
        {
          action: 'CLOCK_IN',
          entityType: 'AttendanceRecord',
          entityId: record.id,
          actorId: actor.id,
          actorUsername: actor.username,
          changes: { workDate: fromDbDate(workDate), clockIn: now.toISOString() },
        },
        tx,
      );
      return toView(record, workDate);
    });
  }

  async clockOut(actor: AuthUser): Promise<AttendanceView> {
    const employeeId = requireEmployeeId(actor);
    const workDate = toDbDate(localDateString(this.timeZone));
    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      const record = await tx.attendanceRecord.findUnique({
        where: { employeeId_workDate: { employeeId, workDate } },
      });
      if (!record?.clockIn) {
        throw new ConflictException('You are not clocked in');
      }
      if (record.clockOut) {
        throw new ConflictException('You have already clocked out today');
      }

      const updated = await tx.attendanceRecord.update({
        where: { id: record.id },
        data: { clockOut: now, workedMinutes: workedMinutes(record.clockIn, now) },
      });
      await this.audit.record(
        {
          action: 'CLOCK_OUT',
          entityType: 'AttendanceRecord',
          entityId: updated.id,
          actorId: actor.id,
          actorUsername: actor.username,
          changes: { clockOut: now.toISOString(), workedMinutes: updated.workedMinutes },
        },
        tx,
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

    const where: Prisma.AttendanceRecordWhereInput = {
      AND: [
        { employee: employeeScope(actor) },
        { workDate: { gte: toDbDate(from), lte: toDbDate(to) } },
        ...(query.employeeId ? [{ employeeId: query.employeeId }] : []),
      ],
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.attendanceRecord.findMany({
        where,
        include: { employee: { select: { id: true, firstName: true, lastName: true, employeeNumber: true } } },
        orderBy: [{ workDate: 'desc' }, { employeeId: 'asc' }],
        ...pageWindow(query),
      }),
      this.prisma.attendanceRecord.count({ where }),
    ]);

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
    const employee = await this.prisma.employee.findUnique({ where: { id: dto.employeeId }, select: { id: true } });
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    const clockIn = new Date(dto.clockIn);
    const clockOut = new Date(dto.clockOut);
    if (Number.isNaN(clockIn.getTime()) || Number.isNaN(clockOut.getTime()) || clockOut <= clockIn) {
      throw new BadRequestException('clockOut must be after clockIn');
    }

    const workDate = toDbDate(dto.workDate);
    const minutes = workedMinutes(clockIn, clockOut);
    const key = { employeeId_workDate: { employeeId: dto.employeeId, workDate } };

    return this.prisma.$transaction(async (tx) => {
      const previous = await tx.attendanceRecord.findUnique({ where: key });
      const record = await tx.attendanceRecord.upsert({
        where: key,
        create: {
          employeeId: dto.employeeId,
          workDate,
          clockIn,
          clockOut,
          workedMinutes: minutes,
          isCorrected: true,
          correctionNote: dto.note,
        },
        update: {
          clockIn,
          clockOut,
          workedMinutes: minutes,
          isCorrected: true,
          correctionNote: dto.note,
        },
      });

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
        tx,
      );
      return toView(record, workDate);
    });
  }
}
