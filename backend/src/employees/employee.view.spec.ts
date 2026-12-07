import { EmployeeRow, employeeCode, toEmployeeView } from './employee.view';

// A database row as the employee service loads it, with the salary as a Decimal-like value
const row = {
  id: 'emp-1',
  employeeNumber: 7,
  firstName: 'Ada',
  lastName: 'Lovelace',
  email: 'ada@example.com',
  phone: null,
  hireDate: new Date('2024-01-15T00:00:00.000Z'),
  status: 'ACTIVE',
  department: { id: 'dept-1', name: 'Engineering' },
  designation: null,
  manager: null,
  nationalId: 'NID-SECRET-1',
  bankAccount: 'BANK-SECRET-1',
  // Mirrors Prisma's Decimal: toFixed keeps two decimal places
  salary: { toFixed: (dp: number) => (95000).toFixed(dp) },
} as unknown as EmployeeRow;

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

  it('formats the employee code and the hire date', () => {
    expect(employeeCode(7)).toBe('EMP-0007');
    expect(toEmployeeView(row, false).hireDate).toBe('2024-01-15');
  });
});
