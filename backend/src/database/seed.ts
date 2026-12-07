// Seeds a demo dataset for local development and manual testing.
// Every person, email address and holiday here is synthetic or a sample. Do not seed real employee data.
// Safe to run more than once: rows are matched by natural keys and updated in place.
// Run with: npm run db:seed
import { PasswordHasher } from '@nestjs/authentication';
import type { DataSource, DeepPartial, FindOptionsWhere, ObjectLiteral, Repository } from 'typeorm';
import dataSource from './data-source';
import { Department } from './entities/department.entity';
import { Designation } from './entities/designation.entity';
import { Employee } from './entities/employee.entity';
import { Holiday } from './entities/holiday.entity';
import { LeaveType } from './entities/leave-type.entity';
import { Role } from './entities/enums';
import { User } from './entities/user.entity';

const seedPassword = process.env.SEED_PASSWORD;
if (!seedPassword || seedPassword.length < 12) {
  throw new Error('SEED_PASSWORD must be set to at least 12 characters (see the README)');
}

interface DemoPerson {
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  department: string;
  designation: string;
  /** Username of the direct manager, if any. */
  manager?: string;
  /** Demo salary only. Visible to HR and Admin. */
  salary: string;
  /** False for an employee record with no login. */
  hasLogin: boolean;
}

const DEMO_PEOPLE: DemoPerson[] = [
  {
    username: 'admin',
    firstName: 'Demo',
    lastName: 'Admin',
    email: 'demo.admin@example.com',
    role: Role.ADMIN,
    department: 'Human Resources',
    designation: 'HR Generalist',
    salary: '120000.00',
    hasLogin: true,
  },
  {
    username: 'hr',
    firstName: 'Demo',
    lastName: 'HR',
    email: 'demo.hr@example.com',
    role: Role.HR,
    department: 'Human Resources',
    designation: 'HR Generalist',
    salary: '85000.00',
    hasLogin: true,
  },
  {
    username: 'manager',
    firstName: 'Demo',
    lastName: 'Manager',
    email: 'demo.manager@example.com',
    role: Role.MANAGER,
    department: 'Engineering',
    designation: 'Engineering Manager',
    salary: '140000.00',
    hasLogin: true,
  },
  {
    username: 'engineer',
    firstName: 'Demo',
    lastName: 'Engineer',
    email: 'demo.engineer@example.com',
    role: Role.EMPLOYEE,
    department: 'Engineering',
    designation: 'Software Engineer',
    manager: 'manager',
    salary: '95000.00',
    hasLogin: true,
  },
  {
    username: 'analyst',
    firstName: 'Demo',
    lastName: 'Analyst',
    email: 'demo.analyst@example.com',
    role: Role.EMPLOYEE,
    department: 'Engineering',
    designation: 'Software Engineer',
    manager: 'manager',
    salary: '90000.00',
    hasLogin: true,
  },
  {
    username: 'ops',
    firstName: 'Demo',
    lastName: 'Operations',
    email: 'demo.ops@example.com',
    role: Role.EMPLOYEE,
    department: 'Operations',
    designation: 'Operations Associate',
    salary: '62000.00',
    hasLogin: true,
  },
  {
    username: 'no-login',
    firstName: 'Sample',
    lastName: 'Contractor',
    email: 'sample.contractor@example.com',
    role: Role.EMPLOYEE,
    department: 'Operations',
    designation: 'Operations Associate',
    salary: '55000.00',
    hasLogin: false,
  },
];

// Sample holiday calendar (US federal dates, observed where a weekend falls). Confirm the company calendar with HR.
const SAMPLE_HOLIDAYS: Array<[string, string]> = [
  ['2026-01-01', "New Year's Day"],
  ['2026-05-25', 'Memorial Day'],
  ['2026-07-03', 'Independence Day (observed)'],
  ['2026-09-07', 'Labor Day'],
  ['2026-11-26', 'Thanksgiving'],
  ['2026-12-25', 'Christmas Day'],
  ['2027-01-01', "New Year's Day"],
  ['2027-05-31', 'Memorial Day'],
  ['2027-07-05', 'Independence Day (observed)'],
  ['2027-09-06', 'Labor Day'],
  ['2027-11-25', 'Thanksgiving'],
  ['2027-12-24', 'Christmas Day (observed)'],
];

/**
 * Finds the row matching the natural key and updates it, or creates it when missing.
 */
async function upsert<T extends ObjectLiteral>(
  repo: Repository<T>,
  key: FindOptionsWhere<T>,
  values: DeepPartial<T>,
): Promise<T> {
  const existing = await repo.findOneBy(key);
  if (existing) {
    return repo.save(repo.merge(existing, values));
  }
  return repo.save(repo.create(Object.assign({}, key, values) as DeepPartial<T>));
}

async function seed(db: DataSource): Promise<void> {
  const passwordHash = await new PasswordHasher().hash(seedPassword!);

  const departments = db.getRepository(Department);
  const designations = db.getRepository(Designation);
  const leaveTypes = db.getRepository(LeaveType);
  const holidays = db.getRepository(Holiday);
  const employees = db.getRepository(Employee);
  const users = db.getRepository(User);

  // Reference data first
  for (const name of ['Human Resources', 'Engineering', 'Operations']) {
    await upsert(departments, { name }, { name });
  }
  for (const title of ['HR Generalist', 'Engineering Manager', 'Software Engineer', 'Operations Associate']) {
    await upsert(designations, { title }, { title });
  }
  for (const [name, annualAllowance] of [
    ['Annual Leave', 15],
    ['Sick Leave', 10],
    ['Unpaid Leave', null],
  ] as const) {
    await upsert(leaveTypes, { name }, { name, annualAllowance });
  }
  for (const [date, name] of SAMPLE_HOLIDAYS) {
    await upsert(holidays, { date }, { date, name });
  }

  // Employees and login accounts
  const employeeIdByUsername = new Map<string, string>();
  for (const person of DEMO_PEOPLE) {
    const department = await departments.findOneByOrFail({ name: person.department });
    const designation = await designations.findOneByOrFail({ title: person.designation });

    const employee = await upsert(
      employees,
      { email: person.email },
      {
        email: person.email,
        firstName: person.firstName,
        lastName: person.lastName,
        hireDate: '2024-01-15',
        departmentId: department.id,
        designationId: designation.id,
        salary: person.salary,
      },
    );
    employeeIdByUsername.set(person.username, employee.id);

    if (person.hasLogin) {
      await upsert(
        users,
        { username: person.username },
        {
          username: person.username,
          email: person.email,
          passwordHash,
          role: person.role,
          isActive: true,
          employeeId: employee.id,
        },
      );
    }
  }

  // Reporting lines are set once every employee exists
  for (const person of DEMO_PEOPLE) {
    if (!person.manager) continue;
    await employees.update(employeeIdByUsername.get(person.username)!, {
      managerId: employeeIdByUsername.get(person.manager)!,
    });
  }

  const usernames = DEMO_PEOPLE.filter((p) => p.hasLogin).map((p) => p.username);
  console.log(
    `Seeded ${DEMO_PEOPLE.length} demo employees, ${usernames.length} login accounts, leave types and sample holidays.`,
  );
  console.log(`Login usernames: ${usernames.join(', ')}`);
  console.log('All demo accounts use the password in SEED_PASSWORD (backend/.env).');
}

async function main(): Promise<void> {
  await dataSource.initialize();
  try {
    await seed(dataSource);
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
