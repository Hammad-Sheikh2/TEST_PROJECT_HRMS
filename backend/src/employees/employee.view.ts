import type { EntityManager } from 'typeorm';
import { Employee } from '../database/entities/employee.entity';

/**
 * Loads an employee with the summary fields the API shows for department, designation and manager.
 * Columns not listed here, such as the manager's salary, are never selected.
 */
export function employeeQuery(manager: EntityManager) {
  return manager
    .createQueryBuilder(Employee, 'employee')
    .leftJoin('employee.department', 'department')
    .addSelect(['department.id', 'department.name'])
    .leftJoin('employee.designation', 'designation')
    .addSelect(['designation.id', 'designation.title'])
    .leftJoin('employee.manager', 'manager')
    .addSelect(['manager.id', 'manager.firstName', 'manager.lastName', 'manager.employeeNumber']);
}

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
export function toEmployeeView(row: Employee, includeSensitive: boolean): EmployeeView {
  const view: EmployeeView = {
    id: row.id,
    employeeCode: employeeCode(row.employeeNumber),
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    phone: row.phone,
    hireDate: row.hireDate,
    status: row.status,
    // Pick the fields explicitly, so an extra column on a relation never reaches the response
    department: row.department ? { id: row.department.id, name: row.department.name } : null,
    designation: row.designation ? { id: row.designation.id, title: row.designation.title } : null,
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
 * Annual salary as text with two decimal places, for example "75000.00".
 * The database returns numeric values as text, but a value written in this request may still be "75000",
 * so it is normalized here. The result matches what the database stores (scale 2).
 */
function formatSalary(salary: string | null): string | null {
  return salary === null ? null : Number(salary).toFixed(2);
}

/** Plain values of an employee, used for audit diffs. Sensitive fields are redacted by the audit layer. */
export function employeeSnapshot(row: {
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  hireDate: string;
  status: string;
  departmentId: string | null;
  designationId: string | null;
  managerId: string | null;
  nationalId: string | null;
  bankAccount: string | null;
  salary: string | null;
}): Record<string, unknown> {
  return {
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    phone: row.phone,
    hireDate: row.hireDate,
    status: row.status,
    departmentId: row.departmentId,
    designationId: row.designationId,
    managerId: row.managerId,
    nationalId: row.nationalId,
    bankAccount: row.bankAccount,
    salary: formatSalary(row.salary),
  };
}
