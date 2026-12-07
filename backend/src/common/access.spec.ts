import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import type { AuthUser } from '../auth/auth-user';
import { applyEmployeeScope, isDirectManagerOf, isHrOrAdmin } from './access';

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

/** Records the conditions applyEmployeeScope adds, without a database. */
function recordingQuery() {
  const conditions: Array<{ sql: string; params?: ObjectLiteral }> = [];
  const query = {
    andWhere: (sql: string, params?: ObjectLiteral) => {
      conditions.push({ sql, params });
      return query;
    },
  } as unknown as SelectQueryBuilder<ObjectLiteral>;
  return { query, conditions };
}

describe('applyEmployeeScope', () => {
  it('adds no condition for HR and Admin, so they see every employee', () => {
    for (const role of ['HR', 'ADMIN'] as const) {
      const { query, conditions } = recordingQuery();
      applyEmployeeScope(query, 'employee.id', user({ role, employeeId: 'emp-1' }));
      expect(conditions).toHaveLength(0);
    }
  });

  it('limits everyone else to themself and their direct reports', () => {
    const { query, conditions } = recordingQuery();
    applyEmployeeScope(query, 'request.employeeId', user({ role: 'MANAGER', employeeId: 'emp-1' }));

    expect(conditions).toHaveLength(1);
    expect(conditions[0].sql).toContain('request.employeeId IN');
    expect(conditions[0].sql).toContain('visible.id = :scopeEmployeeId OR visible."managerId" = :scopeEmployeeId');
    expect(conditions[0].params).toEqual({ scopeEmployeeId: 'emp-1' });
  });

  it('matches nothing for an account with no employee record', () => {
    const { query, conditions } = recordingQuery();
    applyEmployeeScope(query, 'employee.id', user({ role: 'EMPLOYEE', employeeId: null }));
    expect(conditions).toEqual([{ sql: '1 = 0', params: undefined }]);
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
