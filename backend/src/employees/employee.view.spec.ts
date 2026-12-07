import { Employee } from '../database/entities/employee.entity';
import { employeeCode, toEmployeeView } from './employee.view';

// An employee row as the employee service loads it. The database returns numeric salaries as text with two decimals.
const row = {
  id: 'emp-1',
  employeeNumber: 7,
  firstName: 'Ada',
  lastName: 'Lovelace',
  email: 'ada@example.com',
  phone: null,
  hireDate: '2024-01-15',
  status: 'ACTIVE',
  departmentId: 'dept-1',
  designationId: null,
  managerId: null,
  department: { id: 'dept-1', name: 'Engineering', description: 'Not shown in the API' },
  designation: null,
  manager: null,
  nationalId: 'NID-SECRET-1',
  bankAccount: 'BANK-SECRET-1',
  salary: '95000.00',
} as unknown as Employee;

describe('toEmployeeView', () => {
  it('leaves out salary, national ID and bank details for callers who may not see them', () => {
    const view = toEmployeeView(row, false);
    expect(view).not.toHaveProperty('sensitive');
    const serialized = JSON.stringify(view);
    expect(serialized).not.toContain('95000');
    expect(serialized).not.toContain('NID-SECRET-1');
    expect(serialized).not.toContain('BANK-SECRET-1');
  });

  it('includes the sensitive fields for HR and Admin', () => {
    const view = toEmployeeView(row, true);
    expect(view.sensitive).toEqual({ nationalId: 'NID-SECRET-1', bankAccount: 'BANK-SECRET-1', salary: '95000.00' });
  });

  it('keeps only the department fields the API documents', () => {
    expect(toEmployeeView(row, false).department).toEqual({ id: 'dept-1', name: 'Engineering' });
  });

  it('keeps two decimal places for a salary written without them', () => {
    const view = toEmployeeView(Object.assign({}, row, { salary: '75000' }) as Employee, true);
    expect(view.sensitive?.salary).toBe('75000.00');
  });

  it('formats the employee code and the hire date', () => {
    expect(employeeCode(7)).toBe('EMP-0007');
    expect(toEmployeeView(row, false).hireDate).toBe('2024-01-15');
  });
});
