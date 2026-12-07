import type { Prisma } from '../generated/prisma/client';
import { fromDbDate } from '../common/dates';

/** Relations loaded with every employee read. */
export const employeeInclude = {
  department: { select: { id: true, name: true } },
  designation: { select: { id: true, title: true } },
  manager: { select: { id: true, firstName: true, lastName: true, employeeNumber: true } },
} satisfies Prisma.EmployeeInclude;

export type EmployeeRow = Prisma.EmployeeGetPayload<{ include: typeof employeeInclude }>;

export interface EmployeeView {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  hireDate: string;
  status: string;
  department: { id: string; name: string } | null;
  designation: { id: string; title: string } | null;
  manager: { id: string; name: string; employeeCode: string } | null;
  /** Present only for HR and Admin callers. */
  sensitive?: { nationalId: string | null; bankAccount: string | null; salary: string | null };
}

/** EMP-0007 style code, built from the number the database assigns. */
export function employeeCode(employeeNumber: number): string {
  return `EMP-${String(employeeNumber).padStart(4, '0')}`;
}

/**
 * Maps a database row to the API shape.
 * Sensitive fields are added only when the caller is allowed to see them, so they never reach other callers.
 */
export function toEmployeeView(row: EmployeeRow, includeSensitive: boolean): EmployeeView {
  const view: EmployeeView = {
    id: row.id,
    employeeCode: employeeCode(row.employeeNumber),
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    phone: row.phone,
    hireDate: fromDbDate(row.hireDate),
    status: row.status,
    department: row.department,
    designation: row.designation,
    manager: row.manager
      ? {
          id: row.manager.id,
          name: `${row.manager.firstName} ${row.manager.lastName}`,
          employeeCode: employeeCode(row.manager.employeeNumber),
        }
      : null,
  };

  if (includeSensitive) {
    view.sensitive = {
      nationalId: row.nationalId,
      bankAccount: row.bankAccount,
      salary: formatSalary(row.salary),
    };
  }
  return view;
}

/**
 * Annual salary as text with two decimal places. Decimal.toString() drops trailing zeros
 * (75000.00 becomes "75000"), so toFixed(2) keeps the scale the database stores.
 */
function formatSalary(salary: { toFixed(dp: number): string } | null): string | null {
  return salary?.toFixed(2) ?? null;
}

/** Plain values of an employee, used for audit diffs. Sensitive fields are redacted by the audit layer. */
export function employeeSnapshot(row: {
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  hireDate: Date;
  status: string;
  departmentId: string | null;
  designationId: string | null;
  managerId: string | null;
  nationalId: string | null;
  bankAccount: string | null;
  salary: { toFixed(dp: number): string } | null;
}): Record<string, unknown> {
  return {
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    phone: row.phone,
    hireDate: fromDbDate(row.hireDate),
    status: row.status,
    departmentId: row.departmentId,
    designationId: row.designationId,
    managerId: row.managerId,
    nationalId: row.nationalId,
    bankAccount: row.bankAccount,
    salary: formatSalary(row.salary),
  };
}
