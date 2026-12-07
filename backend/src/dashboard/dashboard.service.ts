import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { AttendanceRecord } from '../database/entities/attendance-record.entity';
import { Department } from '../database/entities/department.entity';
import { Employee } from '../database/entities/employee.entity';
import { LeaveRequest } from '../database/entities/leave-request.entity';
import { EmployeeStatus, LeaveStatus } from '../database/entities/enums';
import type { AuthUser } from '../auth/auth-user';
import { applyEmployeeScope, isHrOrAdmin } from '../common/access';
import { localDateString } from '../common/dates';
import { attendanceState } from '../attendance/work-time';

@Injectable()
export class DashboardService {
  private readonly timeZone: string;

  constructor(
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    @InjectRepository(Department) private readonly departments: Repository<Department>,
    @InjectRepository(LeaveRequest) private readonly leaveRequests: Repository<LeaveRequest>,
    @InjectRepository(AttendanceRecord) private readonly records: Repository<AttendanceRecord>,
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
    const hrView = isHrOrAdmin(actor);

    // Leave that is in progress today, limited to what the caller may see. A new query each call, so callers can add to it.
    const onLeave = () =>
      applyEmployeeScope(
        this.leaveRequests
          .createQueryBuilder('request')
          .where('request.status = :approved', { approved: LeaveStatus.APPROVED })
          .andWhere('request.startDate <= :today', { today })
          .andWhere('request.endDate >= :today', { today }),
        'request.employeeId',
        actor,
      );

    // Who can decide the pending requests counted here: HR and Admin see all, managers see their team
    const pendingQuery = (): SelectQueryBuilder<LeaveRequest> | null => {
      if (hrView) {
        return this.leaveRequests
          .createQueryBuilder('request')
          .where('request.status = :pending', { pending: LeaveStatus.PENDING });
      }
      if (actor.role === 'MANAGER' && actor.employeeId) {
        return this.leaveRequests
          .createQueryBuilder('request')
          .innerJoin('request.employee', 'employee')
          .where('request.status = :pending', { pending: LeaveStatus.PENDING })
          .andWhere('employee.managerId = :managerId', { managerId: actor.employeeId });
      }
      return null;
    };

    const activeEmployees = applyEmployeeScope(
      this.employees.createQueryBuilder('employee').where('employee.status = :active', {
        active: EmployeeStatus.ACTIVE,
      }),
      'employee.id',
      actor,
    );

    const clockedIn = applyEmployeeScope(
      this.records
        .createQueryBuilder('record')
        .where('record.workDate = :today', { today })
        .andWhere('record.clockIn IS NOT NULL')
        .andWhere('record.clockOut IS NULL'),
      'record.employeeId',
      actor,
    );

    const pending = pendingQuery();
    const [activeCount, departments, onLeaveCount, onLeaveRows, pendingApprovals, clockedInNow, myRecord] =
      await Promise.all([
        activeEmployees.getCount(),
        hrView ? this.activeCountByDepartment() : Promise.resolve(null),
        onLeave().getCount(),
        onLeave()
          .innerJoin('request.employee', 'employee')
          .addSelect(['employee.id', 'employee.firstName', 'employee.lastName'])
          .innerJoin('request.leaveType', 'leaveType')
          .addSelect(['leaveType.name'])
          .limit(20)
          .getMany(),
        pending ? pending.getCount() : Promise.resolve(0),
        clockedIn.getCount(),
        actor.employeeId
          ? this.records.findOneBy({ employeeId: actor.employeeId, workDate: today })
          : Promise.resolve(null),
      ]);

    return {
      date: today,
      headcount: {
        activeEmployees: activeCount,
        byDepartment: departments,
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

  /** Active headcount per department, for HR and Admin. Departments with no active staff show 0. */
  private async activeCountByDepartment() {
    const rows = await this.departments
      .createQueryBuilder('department')
      .leftJoin(Employee, 'employee', 'employee.departmentId = department.id AND employee.status = :active', {
        active: EmployeeStatus.ACTIVE,
      })
      .select('department.id', 'id')
      .addSelect('department.name', 'name')
      .addSelect('COUNT(employee.id)', 'activeEmployees')
      .groupBy('department.id')
      .addGroupBy('department.name')
      .orderBy('department.name', 'ASC')
      .getRawMany<{ id: string; name: string; activeEmployees: string }>();

    // COUNT returns a bigint, which the driver sends as text
    return rows.map((row) => ({ id: row.id, name: row.name, activeEmployees: Number(row.activeEmployees) }));
  }
}
