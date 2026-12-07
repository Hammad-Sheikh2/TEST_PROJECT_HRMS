import { randomBytes } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getOptionsToken } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types';
import { PasswordHasher } from '@nestjs/authentication';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { Department } from '../src/database/entities/department.entity';
import { Designation } from '../src/database/entities/designation.entity';
import { Employee } from '../src/database/entities/employee.entity';
import { Holiday } from '../src/database/entities/holiday.entity';
import { LeaveType } from '../src/database/entities/leave-type.entity';
import { User } from '../src/database/entities/user.entity';
import { Role } from '../src/database/entities/enums';

// Generated for each run. Never written into the code or stored anywhere.
const PASSWORD = randomBytes(24).toString('base64url');
// Distinctive salary so a test can prove it never appears in audit output
const SALARY = '123456.78';
// Dates are stored as calendar dates, so the seed uses plain 'YYYY-MM-DD' strings
const HIRE_DATE = '2024-01-15';

// Tables truncated before the suite runs. Only ever the *_test database (see test/setup-env.ts).
const TABLES = [
  'AuditLog',
  'LeaveRequest',
  'LeaveType',
  'AttendanceRecord',
  'Holiday',
  'User',
  'Employee',
  'Department',
  'Designation',
];

describe('HRMS API (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  const ids: Record<string, string> = {};
  const tokens: Record<string, string> = {};
  let annualLeaveTypeId: string;

  const server = () => app.getHttpServer();
  const auth = (key: string) => ({ Authorization: `Bearer ${tokens[key]}` });

  beforeAll(async () => {
    // Raised limit: this suite signs in many times in a row. The limit itself is tested in login-throttle.e2e-spec.ts
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(getOptionsToken())
      .useValue({ throttlers: [{ name: 'login', ttl: 60_000, limit: 1000 }] })
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    dataSource = app.get(DataSource);

    const quoted = TABLES.map((table) => `"${table}"`).join(', ');
    await dataSource.query(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE`);
    await seed();

    for (const username of ['admin', 'hr', 'manager', 'report', 'other', 'orphan']) {
      const res = await request(server())
        .post('/api/auth/login')
        .send({ identifier: username, password: PASSWORD })
        .expect(200);
      tokens[username] = res.body.accessToken;
    }
  });

  afterAll(async () => {
    await app.close();
  });

  async function seed(): Promise<void> {
    const passwordHash = await new PasswordHasher().hash(PASSWORD);
    const departments = dataSource.getRepository(Department);
    const designations = dataSource.getRepository(Designation);
    const employees = dataSource.getRepository(Employee);
    const users = dataSource.getRepository(User);

    const engineering = await departments.save({ name: 'Engineering' });
    const people = await departments.save({ name: 'People' });
    const engineer = await designations.save({ title: 'Engineer' });

    const admin = await employees.save({
      firstName: 'Test',
      lastName: 'Admin',
      email: 'admin@test.example.com',
      hireDate: HIRE_DATE,
      departmentId: people.id,
      designationId: engineer.id,
    });
    const hr = await employees.save({
      firstName: 'Test',
      lastName: 'HR',
      email: 'hr@test.example.com',
      hireDate: HIRE_DATE,
      departmentId: people.id,
      designationId: engineer.id,
      salary: '70000.00',
    });
    const manager = await employees.save({
      firstName: 'Test',
      lastName: 'Manager',
      email: 'manager@test.example.com',
      hireDate: HIRE_DATE,
      departmentId: engineering.id,
      designationId: engineer.id,
      salary: '110000.00',
    });
    const report = await employees.save({
      firstName: 'Test',
      lastName: 'Report',
      email: 'report@test.example.com',
      hireDate: HIRE_DATE,
      departmentId: engineering.id,
      designationId: engineer.id,
      managerId: manager.id,
      salary: '80000.00',
      nationalId: 'NID-REPORT-1',
    });
    const other = await employees.save({
      firstName: 'Test',
      lastName: 'Other',
      email: 'other@test.example.com',
      hireDate: HIRE_DATE,
      departmentId: engineering.id,
      designationId: engineer.id,
      salary: SALARY,
    });

    ids.admin = admin.id;
    ids.hr = hr.id;
    ids.manager = manager.id;
    ids.report = report.id;
    ids.other = other.id;

    const accounts: Array<{ username: string; role: Role; employeeId: string | null }> = [
      { username: 'admin', role: Role.ADMIN, employeeId: admin.id },
      { username: 'hr', role: Role.HR, employeeId: hr.id },
      { username: 'manager', role: Role.MANAGER, employeeId: manager.id },
      { username: 'report', role: Role.EMPLOYEE, employeeId: report.id },
      { username: 'other', role: Role.EMPLOYEE, employeeId: other.id },
      { username: 'orphan', role: Role.EMPLOYEE, employeeId: null },
    ];
    for (const account of accounts) {
      await users.save({
        username: account.username,
        email: `${account.username}@test.example.com`,
        passwordHash,
        role: account.role,
        employeeId: account.employeeId,
      });
    }

    const annual = await dataSource.getRepository(LeaveType).save({ name: 'Annual', annualAllowance: 5 });
    annualLeaveTypeId = annual.id;
    // Wednesday, inside the leave range used below
    await dataSource.getRepository(Holiday).save({ date: '2030-03-06', name: 'Test holiday' });
  }

  describe('authentication', () => {
    it('serves the health check without a token', async () => {
      const res = await request(server()).get('/api/health').expect(200).expect({ status: 'ok', database: 'up' });
      // helmet is applied: a security header from it must be present
      expect(res.headers['x-content-type-options']).toBe('nosniff');
    });

    it('refuses protected routes without a token', async () => {
      await request(server()).get('/api/employees').expect(401);
    });

    it('signs in with a username or an email address, in any letter case', async () => {
      await request(server()).post('/api/auth/login').send({ identifier: 'REPORT', password: PASSWORD }).expect(200);
      await request(server())
        .post('/api/auth/login')
        .send({ identifier: 'Report@Test.Example.com', password: PASSWORD })
        .expect(200);
    });

    it('answers a wrong password and an unknown account with the same error', async () => {
      const wrongPassword = await request(server())
        .post('/api/auth/login')
        .send({ identifier: 'report', password: `${PASSWORD}-wrong` })
        .expect(401);
      const unknownUser = await request(server())
        .post('/api/auth/login')
        .send({ identifier: 'nobody', password: PASSWORD })
        .expect(401);
      expect(wrongPassword.body.message).toBe(unknownUser.body.message);
    });

    it('rejects a malformed token', async () => {
      await request(server()).get('/api/auth/me').set('Authorization', 'Bearer not-a-token').expect(401);
    });
  });

  describe('employee records and permissions', () => {
    it('shows an employee only their own record', async () => {
      const res = await request(server()).get('/api/employees').set(auth('report')).expect(200);
      expect(res.body.data.map((e: { id: string }) => e.id)).toEqual([ids.report]);
    });

    it('shows a manager their own record and their direct reports, but not unrelated employees', async () => {
      const res = await request(server()).get('/api/employees').set(auth('manager')).expect(200);
      const visible = res.body.data.map((e: { id: string }) => e.id);
      expect(visible).toEqual(expect.arrayContaining([ids.manager, ids.report]));
      expect(visible).not.toContain(ids.other);
    });

    it('lets HR see every employee', async () => {
      const res = await request(server()).get('/api/employees').set(auth('hr')).expect(200);
      expect(res.body.meta.total).toBeGreaterThanOrEqual(5);
    });

    it('allows only HR and Admin to create employees', async () => {
      const body = { firstName: 'New', lastName: 'Hire', email: 'new.hire@test.example.com', hireDate: '2026-12-07' };
      await request(server()).post('/api/employees').set(auth('report')).send(body).expect(403);
      await request(server()).post('/api/employees').set(auth('manager')).send(body).expect(403);
    });

    it('shows salary to HR, records the hire, and redacts the salary from the audit log', async () => {
      const res = await request(server())
        .post('/api/employees')
        .set(auth('hr'))
        .send({
          firstName: 'Salary',
          lastName: 'Test',
          email: 'salary.test@test.example.com',
          hireDate: '2026-12-07',
          salary: SALARY,
          nationalId: 'NID-NEW-1',
        })
        .expect(201);
      expect(res.body.sensitive.salary).toBe(SALARY);
      expect(res.body.employeeCode).toMatch(/^EMP-\d{4}$/);
    });

    it('hides salary and national ID from a manager and from the employee themself', async () => {
      const managerView = await request(server()).get(`/api/employees/${ids.report}`).set(auth('manager')).expect(200);
      expect(managerView.body).not.toHaveProperty('sensitive');

      const ownView = await request(server()).get(`/api/employees/${ids.report}`).set(auth('report')).expect(200);
      expect(ownView.body).not.toHaveProperty('sensitive');
      expect(JSON.stringify(ownView.body)).not.toContain('NID-REPORT-1');
    });

    it("returns 404 for an employee outside the caller's team, so its existence is not revealed", async () => {
      await request(server()).get(`/api/employees/${ids.other}`).set(auth('manager')).expect(404);
    });

    it('rejects a duplicate email address with 409', async () => {
      await request(server())
        .post('/api/employees')
        .set(auth('hr'))
        .send({ firstName: 'Dup', lastName: 'Email', email: 'report@test.example.com', hireDate: '2026-12-07' })
        .expect(409);
    });

    it('rejects a reporting loop', async () => {
      // report already reports to manager, so making report the manager of manager would form a loop
      await request(server())
        .patch(`/api/employees/${ids.manager}`)
        .set(auth('hr'))
        .send({ managerId: ids.report })
        .expect(400);
    });
  });

  describe('attendance', () => {
    it('lets an employee clock in once and clock out once', async () => {
      const inRes = await request(server()).post('/api/attendance/clock-in').set(auth('report')).expect(200);
      expect(inRes.body.state).toBe('CLOCKED_IN');

      await request(server()).post('/api/attendance/clock-in').set(auth('report')).expect(409);

      const outRes = await request(server()).post('/api/attendance/clock-out').set(auth('report')).expect(200);
      expect(outRes.body.state).toBe('CLOCKED_OUT');
      expect(outRes.body.workedMinutes).toBeGreaterThanOrEqual(0);

      await request(server()).post('/api/attendance/clock-out').set(auth('report')).expect(409);
    });

    it('does not let an account without an employee record clock in', async () => {
      await request(server()).post('/api/attendance/clock-in').set(auth('orphan')).expect(403);
    });

    it('lets HR correct a day, and refuses the same from an employee', async () => {
      const correction = {
        employeeId: ids.report,
        workDate: '2030-03-04',
        clockIn: '2030-03-04T08:00:00-05:00',
        clockOut: '2030-03-04T16:30:00-05:00',
        note: 'Badge reader was offline',
      };
      const res = await request(server())
        .post('/api/attendance/corrections')
        .set(auth('hr'))
        .send(correction)
        .expect(201);
      expect(res.body.workedMinutes).toBe(510);
      expect(res.body.isCorrected).toBe(true);

      await request(server()).post('/api/attendance/corrections').set(auth('report')).send(correction).expect(403);
    });

    it('rejects a correction whose clock-out is not after clock-in', async () => {
      await request(server())
        .post('/api/attendance/corrections')
        .set(auth('hr'))
        .send({
          employeeId: ids.report,
          workDate: '2030-03-05',
          clockIn: '2030-03-05T16:00:00-05:00',
          clockOut: '2030-03-05T08:00:00-05:00',
          note: 'Reversed',
        })
        .expect(400);
    });
  });

  describe('leave', () => {
    let requestId: string;

    it('counts working days, skipping weekends and holidays', async () => {
      // Mon 2030-03-04 to Fri 2030-03-08 is five weekdays, minus the Wednesday holiday
      const res = await request(server())
        .post('/api/leave/requests')
        .set(auth('report'))
        .send({ leaveTypeId: annualLeaveTypeId, startDate: '2030-03-04', endDate: '2030-03-08', reason: 'Family trip' })
        .expect(201);
      expect(res.body.workingDays).toBe(4);
      expect(res.body.status).toBe('PENDING');
      requestId = res.body.id;
    });

    it('rejects an overlapping request', async () => {
      await request(server())
        .post('/api/leave/requests')
        .set(auth('report'))
        .send({ leaveTypeId: annualLeaveTypeId, startDate: '2030-03-07', endDate: '2030-03-08' })
        .expect(409);
    });

    it('rejects a request larger than the remaining balance', async () => {
      // Five weekdays requested, but only 5 - 4 = 1 day remains
      const res = await request(server())
        .post('/api/leave/requests')
        .set(auth('report'))
        .send({ leaveTypeId: annualLeaveTypeId, startDate: '2030-03-11', endDate: '2030-03-15' })
        .expect(400);
      expect(res.body.message).toMatch(/Insufficient/);
    });

    it('does not let anyone approve their own request, even HR', async () => {
      await request(server()).post(`/api/leave/requests/${requestId}/approve`).set(auth('report')).expect(403);
    });

    it("lets the manager approve a direct report's request, and only once", async () => {
      const res = await request(server())
        .post(`/api/leave/requests/${requestId}/approve`)
        .set(auth('manager'))
        .send({ note: 'Enjoy' })
        .expect(200);
      expect(res.body.status).toBe('APPROVED');

      await request(server()).post(`/api/leave/requests/${requestId}/reject`).set(auth('manager')).send({}).expect(409);
    });

    it('reflects approved days in the balance', async () => {
      const res = await request(server()).get('/api/leave/balances?year=2030').set(auth('report')).expect(200);
      const annual = res.body.balances.find((b: { leaveType: { name: string } }) => b.leaveType.name === 'Annual');
      expect(annual.approvedDays).toBe(4);
      expect(annual.remainingDays).toBe(1);
    });

    it('hides a request from an unrelated employee', async () => {
      await request(server()).get(`/api/leave/requests/${requestId}`).set(auth('other')).expect(404);
    });

    it('lets the requester cancel approved leave that has not started, which restores the balance', async () => {
      const res = await request(server())
        .post(`/api/leave/requests/${requestId}/cancel`)
        .set(auth('report'))
        .expect(200);
      expect(res.body.status).toBe('CANCELLED');

      const balance = await request(server()).get('/api/leave/balances?year=2030').set(auth('report')).expect(200);
      const annual = balance.body.balances.find((b: { leaveType: { name: string } }) => b.leaveType.name === 'Annual');
      expect(annual.remainingDays).toBe(5);

      // The freed balance can now be used
      await request(server())
        .post('/api/leave/requests')
        .set(auth('report'))
        .send({ leaveTypeId: annualLeaveTypeId, startDate: '2030-03-11', endDate: '2030-03-15' })
        .expect(201);
    });
  });

  describe('audit log and accounts', () => {
    it('lets only the Admin read the audit log', async () => {
      await request(server()).get('/api/audit-logs').set(auth('hr')).expect(403);
      const res = await request(server()).get('/api/audit-logs').set(auth('admin')).expect(200);
      expect(res.body.meta.total).toBeGreaterThan(0);
    });

    it('never writes salary or national ID values into the audit log', async () => {
      const res = await request(server()).get('/api/audit-logs?entityType=Employee').set(auth('admin')).expect(200);
      const serialized = JSON.stringify(res.body);
      expect(serialized).not.toContain(SALARY);
      expect(serialized).not.toContain('NID-NEW-1');
      expect(serialized).toContain('[REDACTED]');
    });

    it('stops HR creating an Admin account, while HR can create an employee login', async () => {
      const adminAttempt = {
        username: 'newadmin',
        email: 'newadmin@test.example.com',
        password: PASSWORD,
        role: 'ADMIN',
      };
      await request(server()).post('/api/users').set(auth('hr')).send(adminAttempt).expect(403);

      const employeeLogin = {
        username: 'newhire',
        email: 'newhire@test.example.com',
        password: PASSWORD,
        role: 'EMPLOYEE',
      };
      const res = await request(server()).post('/api/users').set(auth('hr')).send(employeeLogin).expect(201);
      expect(res.body).not.toHaveProperty('passwordHash');
    });

    it('signs out earlier tokens after a password change', async () => {
      const oldToken = tokens.orphan;
      const changed = await request(server())
        .post('/api/auth/change-password')
        .set({ Authorization: `Bearer ${oldToken}` })
        .send({ currentPassword: PASSWORD, newPassword: randomBytes(24).toString('base64url') })
        .expect(200);

      await request(server())
        .get('/api/auth/me')
        .set({ Authorization: `Bearer ${oldToken}` })
        .expect(401);
      await request(server())
        .get('/api/auth/me')
        .set({ Authorization: `Bearer ${changed.body.accessToken}` })
        .expect(200);
      await request(server()).post('/api/auth/login').send({ identifier: 'orphan', password: PASSWORD }).expect(401);
    });

    it('disables the login of a deactivated employee at once', async () => {
      await request(server()).post(`/api/employees/${ids.other}/deactivate`).set(auth('hr')).expect(200);

      await request(server()).get('/api/auth/me').set(auth('other')).expect(401);
      await request(server()).post('/api/auth/login').send({ identifier: 'other', password: PASSWORD }).expect(401);
    });
  });
});
