import type { AuthUser } from '../auth/auth-user';
import { employeeScope, isDirectManagerOf, isHrOrAdmin } from './access';

function user(overrides: Partial<AuthUser>): AuthUser {
  return {
    id: 'user-1',
    username: 'user1',
    email: 'user1@example.com',
    role: 'EMPLOYEE',
    employeeId: null,
    ...overrides,
  };
}

describe('employeeScope', () => {
  it('gives HR and Admin no filter, so they see every employee', () => {
    expect(employeeScope(user({ role: 'HR', employeeId: 'emp-1' }))).toEqual({});
    expect(employeeScope(user({ role: 'ADMIN' }))).toEqual({});
  });

  it('limits everyone else to themself and their direct reports', () => {
    expect(employeeScope(user({ role: 'MANAGER', employeeId: 'emp-1' }))).toEqual({
      OR: [{ id: 'emp-1' }, { managerId: 'emp-1' }],
    });
  });

  it('matches nothing for an account with no employee record', () => {
    expect(employeeScope(user({ role: 'EMPLOYEE', employeeId: null }))).toEqual({ id: { in: [] } });
  });
});

describe('role helpers', () => {
  it('treats only HR and Admin as privileged', () => {
    expect(isHrOrAdmin(user({ role: 'HR' }))).toBe(true);
    expect(isHrOrAdmin(user({ role: 'ADMIN' }))).toBe(true);
    expect(isHrOrAdmin(user({ role: 'MANAGER' }))).toBe(false);
    expect(isHrOrAdmin(null)).toBe(false);
  });

  it('never treats an account without an employee record as a manager', () => {
    expect(isDirectManagerOf(user({ employeeId: null }), null)).toBe(false);
    expect(isDirectManagerOf(user({ employeeId: 'emp-1' }), 'emp-1')).toBe(true);
    expect(isDirectManagerOf(user({ employeeId: 'emp-2' }), 'emp-1')).toBe(false);
  });
});
