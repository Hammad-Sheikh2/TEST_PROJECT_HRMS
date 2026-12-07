import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from '../auth/auth-user';
import { employeeScope, isHrOrAdmin } from '../common/access';
import { localDateString, toDbDate } from '../common/dates';
import { attendanceState } from '../attendance/work-time';

@Injectable()
export class DashboardService {
  private readonly timeZone: string;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.timeZone = config.getOrThrow<string>('APP_TIMEZONE');
  }

  /**
   * Headline numbers for the caller's view.
   * HR and Admin see the whole company. Managers see their team. Other employees see their own status.
   */
  async summary(actor: AuthUser) {
    const today = localDateString(this.timeZone);
    const todayDb = toDbDate(today);
    const scope = employeeScope(actor);
    const hrView = isHrOrAdmin(actor);

    // Who can decide the pending requests counted here: HR and Admin see all, managers see their team
    let pendingWhere: Prisma.LeaveRequestWhereInput | null = null;
    if (hrView) {
      pendingWhere = {};
    } else if (actor.role === 'MANAGER' && actor.employeeId) {
      pendingWhere = { employee: { managerId: actor.employeeId } };
    }

    const onLeaveWhere: Prisma.LeaveRequestWhereInput = {
      status: 'APPROVED',
      startDate: { lte: todayDb },
      endDate: { gte: todayDb },
      employee: scope,
    };

    const [activeEmployees, departments, onLeaveCount, onLeaveRows, pendingApprovals, clockedInNow, myRecord] =
      await Promise.all([
        this.prisma.employee.count({ where: { AND: [scope, { status: 'ACTIVE' }] } }),
        hrView
          ? this.prisma.department.findMany({
              select: { id: true, name: true, _count: { select: { employees: { where: { status: 'ACTIVE' } } } } },
              orderBy: { name: 'asc' },
            })
          : Promise.resolve(null),
        this.prisma.leaveRequest.count({ where: onLeaveWhere }),
        this.prisma.leaveRequest.findMany({
          where: onLeaveWhere,
          select: {
            employee: { select: { id: true, firstName: true, lastName: true } },
            leaveType: { select: { name: true } },
          },
          take: 20,
        }),
        pendingWhere
          ? this.prisma.leaveRequest.count({ where: { AND: [{ status: 'PENDING' }, pendingWhere] } })
          : Promise.resolve(0),
        this.prisma.attendanceRecord.count({
          where: { workDate: todayDb, clockIn: { not: null }, clockOut: null, employee: scope },
        }),
        actor.employeeId
          ? this.prisma.attendanceRecord.findUnique({
              where: { employeeId_workDate: { employeeId: actor.employeeId, workDate: todayDb } },
            })
          : Promise.resolve(null),
      ]);

    return {
      date: today,
      headcount: {
        activeEmployees,
        byDepartment:
          departments?.map((department) => ({
            id: department.id,
            name: department.name,
            activeEmployees: department._count.employees,
          })) ?? null,
      },
      onLeaveToday: {
        count: onLeaveCount,
        people: onLeaveRows.map((row) => ({
          employeeId: row.employee.id,
          name: `${row.employee.firstName} ${row.employee.lastName}`,
          leaveType: row.leaveType.name,
        })),
      },
      pendingApprovals,
      clockedInNow,
      myAttendance: actor.employeeId
        ? {
            state: attendanceState(myRecord),
            clockIn: myRecord?.clockIn?.toISOString() ?? null,
            clockOut: myRecord?.clockOut?.toISOString() ?? null,
          }
        : null,
    };
  }
}
