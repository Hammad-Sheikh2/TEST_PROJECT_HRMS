import { api } from '../api/client';
import type { DashboardSummary } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { Empty, Loading, Notice, Panel } from '../components/ui';
import { useLoad } from '../hooks/useLoad';
import { attendanceLabel, formatDateTime } from '../lib/format';

function Card({ label, value }: { label: string; value: number }) {
  return (
    <div className="card">
      <div className="muted">{label}</div>
      <div className="value">{value}</div>
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const summary = useLoad(() => api<DashboardSummary>('/dashboard/summary'), []);

  if (summary.loading) {
    return <Loading />;
  }
  if (summary.error || !summary.data) {
    return <Notice kind="error">{summary.error ?? 'Could not load the dashboard.'}</Notice>;
  }

  const data = summary.data;
  return (
    <>
      <h1>Dashboard</h1>
      <p className="muted">
        Today is {data.date}. Signed in as {user?.username} ({user?.role}).
      </p>
      {!user?.employeeId ? (
        <Notice kind="info">
          Your account is not linked to an employee record, so clocking in and leave requests are not available.
        </Notice>
      ) : null}

      <div className="cards">
        <Card label="Active employees" value={data.headcount.activeEmployees} />
        <Card label="On leave today" value={data.onLeaveToday.count} />
        <Card label="Pending approvals" value={data.pendingApprovals} />
        <Card label="Clocked in now" value={data.clockedInNow} />
      </div>

      {data.myAttendance ? (
        <Panel title="My attendance today">
          <p>
            {attendanceLabel(data.myAttendance.state)}
            {data.myAttendance.clockIn ? ` · in ${formatDateTime(data.myAttendance.clockIn)}` : ''}
            {data.myAttendance.clockOut ? ` · out ${formatDateTime(data.myAttendance.clockOut)}` : ''}
          </p>
        </Panel>
      ) : null}

      <Panel title="On leave today">
        {data.onLeaveToday.people.length === 0 ? (
          <Empty>Nobody you can see is on leave today.</Empty>
        ) : (
          <ul>
            {data.onLeaveToday.people.map((person) => (
              <li key={`${person.employeeId}-${person.leaveType}`}>
                {person.name} ({person.leaveType})
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {data.headcount.byDepartment ? (
        <Panel title="Headcount by department">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Department</th>
                  <th>Active employees</th>
                </tr>
              </thead>
              <tbody>
                {data.headcount.byDepartment.map((department) => (
                  <tr key={department.id}>
                    <td>{department.name}</td>
                    <td>{department.activeEmployees}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}
    </>
  );
}
