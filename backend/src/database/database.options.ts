import type { DataSourceOptions } from 'typeorm';
import { AttendanceRecord } from './entities/attendance-record.entity';
import { AuditLog } from './entities/audit-log.entity';
import { Department } from './entities/department.entity';
import { Designation } from './entities/designation.entity';
import { Employee } from './entities/employee.entity';
import { Holiday } from './entities/holiday.entity';
import { LeaveRequest } from './entities/leave-request.entity';
import { LeaveType } from './entities/leave-type.entity';
import { User } from './entities/user.entity';
import { InitialSchema1796601600000 } from './migrations/1796601600000-InitialSchema';

/** Every entity the app maps. A new table needs its entity added here. */
export const ENTITIES = [
  User,
  Department,
  Designation,
  Holiday,
  Employee,
  AttendanceRecord,
  LeaveType,
  LeaveRequest,
  AuditLog,
];

/**
 * Connection settings shared by the app, the migration CLI and the seed script.
 * The schema changes only through migrations. TypeORM never alters tables on its own.
 */
export function databaseOptions(url: string): DataSourceOptions {
  return {
    type: 'postgres',
    url,
    entities: ENTITIES,
    migrations: [InitialSchema1796601600000],
    synchronize: false,
    // The app does not migrate on startup. Run `npm run db:migrate` as a separate step.
    migrationsRun: false,
    // Generates UUID primary keys with gen_random_uuid() from the pgcrypto extension
    uuidExtension: 'pgcrypto',
  };
}
