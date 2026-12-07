import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api/client';
import type { Department, EmployeeStatus, EmployeeView, Page } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { isHrOrAdmin } from '../auth/roles';
import { Empty, Field, Loading, Notice, Pager, Panel, StatusBadge } from '../components/ui';
import { useLoad } from '../hooks/useLoad';

const PAGE_SIZE = 20;

export function EmployeesPage() {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [status, setStatus] = useState<EmployeeStatus | ''>('');
  const [page, setPage] = useState(1);

  const departments = useLoad(() => api<Department[]>('/organization/departments'), []);
  const employees = useLoad(
    () =>
      api<Page<EmployeeView>>('/employees', {
        query: { search, departmentId, status, page, pageSize: PAGE_SIZE },
      }),
    [search, departmentId, status, page],
  );

  function changeFilter(update: () => void) {
    update();
    setPage(1);
  }

  return (
    <>
      <div className="panel-header">
        <h1>Employees</h1>
        {isHrOrAdmin(user?.role) ? (
          <Link className="button" to="/employees/new">
            Add employee
          </Link>
        ) : null}
      </div>

      <Panel title="Find people">
        <div className="form-grid">
          <Field label="Search name, email or code">
            <input
              className="input"
              value={search}
              onChange={(event) => changeFilter(() => setSearch(event.target.value))}
            />
          </Field>
          <Field label="Department">
            <select
              className="select"
              value={departmentId}
              onChange={(event) => changeFilter(() => setDepartmentId(event.target.value))}
            >
              <option value="">All departments</option>
              {(departments.data ?? []).map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Status">
            <select
              className="select"
              value={status}
              onChange={(event) => changeFilter(() => setStatus(event.target.value as EmployeeStatus | ''))}
            >
              <option value="">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </Field>
        </div>
      </Panel>

      {employees.loading ? <Loading /> : null}
      {employees.error ? <Notice kind="error">{employees.error}</Notice> : null}
      {employees.data ? (
        employees.data.data.length === 0 ? (
          <Empty>No employees match these filters, or you can only see your own record.</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Department</th>
                  <th>Designation</th>
                  <th>Manager</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {employees.data.data.map((employee) => (
                  <tr key={employee.id}>
                    <td>{employee.employeeCode}</td>
                    <td>
                      <Link to={`/employees/${employee.id}`}>
                        {employee.firstName} {employee.lastName}
                      </Link>
                    </td>
                    <td>{employee.email}</td>
                    <td>{employee.department?.name ?? '—'}</td>
                    <td>{employee.designation?.title ?? '—'}</td>
                    <td>{employee.manager?.name ?? '—'}</td>
                    <td>
                      <StatusBadge value={employee.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}
      {employees.data ? (
        <Pager
          page={employees.data.meta.page}
          totalPages={employees.data.meta.totalPages}
          total={employees.data.meta.total}
          onPage={setPage}
        />
      ) : null}
    </>
  );
}
