import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, errorMessage } from '../api/client';
import type { EmployeeView } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { isHrOrAdmin } from '../auth/roles';
import { Loading, Notice, Panel, StatusBadge } from '../components/ui';
import { useLoad } from '../hooks/useLoad';
import { formatDate } from '../lib/format';

export function EmployeeDetailPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const employee = useLoad(() => api<EmployeeView>(`/employees/${id}`), [id]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canManage = isHrOrAdmin(user?.role);

  async function changeStatus(action: 'deactivate' | 'reactivate') {
    const verb = action === 'deactivate' ? 'deactivate' : 'reactivate';
    if (
      !window.confirm(
        `Really ${verb} this employee? Their sign-in is ${action === 'deactivate' ? 'disabled' : 'enabled'} to match.`,
      )
    ) {
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await api(`/employees/${id}/${action}`, { method: 'POST' });
      employee.reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (employee.loading) {
    return <Loading />;
  }
  if (employee.error || !employee.data) {
    return <Notice kind="error">{employee.error ?? 'Employee not found.'}</Notice>;
  }

  const record = employee.data;
  return (
    <>
      <div className="panel-header">
        <div>
          <h1>
            {record.firstName} {record.lastName}
          </h1>
          <p className="muted">
            {record.employeeCode} · <StatusBadge value={record.status} />
          </p>
        </div>
        <div className="actions">
          <Link className="button secondary" to="/employees">
            Back to list
          </Link>
          {canManage ? (
            <>
              <Link className="button" to={`/employees/${record.id}/edit`}>
                Edit
              </Link>
              {record.status === 'ACTIVE' ? (
                <button
                  type="button"
                  className="button danger"
                  disabled={busy}
                  onClick={() => void changeStatus('deactivate')}
                >
                  Deactivate
                </button>
              ) : (
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() => void changeStatus('reactivate')}
                >
                  Reactivate
                </button>
              )}
            </>
          ) : null}
        </div>
      </div>

      {error ? <Notice kind="error">{error}</Notice> : null}

      <Panel title="Details">
        <dl className="details">
          <dt>Email</dt>
          <dd>{record.email}</dd>
          <dt>Phone</dt>
          <dd>{record.phone ?? '—'}</dd>
          <dt>Hire date</dt>
          <dd>{formatDate(record.hireDate)}</dd>
          <dt>Department</dt>
          <dd>{record.department?.name ?? '—'}</dd>
          <dt>Designation</dt>
          <dd>{record.designation?.title ?? '—'}</dd>
          <dt>Manager</dt>
          <dd>{record.manager ? `${record.manager.name} (${record.manager.employeeCode})` : '—'}</dd>
        </dl>
      </Panel>

      {record.sensitive ? (
        <Panel title="Sensitive details (HR and Admin only)">
          <dl className="details">
            <dt>National ID</dt>
            <dd>{record.sensitive.nationalId ?? '—'}</dd>
            <dt>Bank account</dt>
            <dd>{record.sensitive.bankAccount ?? '—'}</dd>
            <dt>Salary</dt>
            <dd>{record.sensitive.salary ?? '—'}</dd>
          </dl>
        </Panel>
      ) : null}

      <button type="button" className="button secondary small" onClick={() => navigate(-1)}>
        Go back
      </button>
    </>
  );
}
