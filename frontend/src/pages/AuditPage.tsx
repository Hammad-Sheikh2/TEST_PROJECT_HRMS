import { useState } from 'react';
import { api } from '../api/client';
import type { AuditAction, AuditLogEntry, Page } from '../api/types';
import { Empty, Field, Loading, Notice, Pager, Panel, StatusBadge } from '../components/ui';
import { useLoad } from '../hooks/useLoad';
import { formatDateTime } from '../lib/format';

const PAGE_SIZE = 20;

const ACTIONS: AuditAction[] = [
  'CREATE',
  'UPDATE',
  'DEACTIVATE',
  'REACTIVATE',
  'DELETE',
  'LOGIN',
  'PASSWORD_CHANGE',
  'CLOCK_IN',
  'CLOCK_OUT',
  'CORRECTION',
  'APPROVE',
  'REJECT',
  'CANCEL',
];

/** Admin-only history of changes. Sensitive values were redacted before they were written. */
export function AuditPage() {
  const [entityType, setEntityType] = useState('');
  const [entityId, setEntityId] = useState('');
  const [action, setAction] = useState<AuditAction | ''>('');
  const [page, setPage] = useState(1);

  const logs = useLoad(
    () =>
      api<Page<AuditLogEntry>>('/audit-logs', {
        query: { entityType, entityId, action, page, pageSize: PAGE_SIZE },
      }),
    [entityType, entityId, action, page],
  );

  function changeFilter(update: () => void) {
    update();
    setPage(1);
  }

  return (
    <>
      <h1>Audit log</h1>
      <p className="muted">Every change is recorded here. Salary and ID numbers appear as [REDACTED].</p>

      <Panel title="Filter">
        <div className="form-grid">
          <Field label="Record type (for example Employee)">
            <input
              className="input"
              value={entityType}
              onChange={(e) => changeFilter(() => setEntityType(e.target.value))}
            />
          </Field>
          <Field label="Record ID">
            <input
              className="input"
              value={entityId}
              onChange={(e) => changeFilter(() => setEntityId(e.target.value))}
            />
          </Field>
          <Field label="Action">
            <select
              className="select"
              value={action}
              onChange={(e) => changeFilter(() => setAction(e.target.value as AuditAction | ''))}
            >
              <option value="">All actions</option>
              {ACTIONS.map((value) => (
                <option key={value} value={value}>
                  {value.replace(/_/g, ' ').toLowerCase()}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Panel>

      {logs.loading ? <Loading /> : null}
      {logs.error ? <Notice kind="error">{logs.error}</Notice> : null}
      {logs.data && logs.data.data.length === 0 ? <Empty>No entries match these filters.</Empty> : null}
      {logs.data && logs.data.data.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Action</th>
                <th>Record</th>
                <th>Who</th>
                <th>Changes</th>
              </tr>
            </thead>
            <tbody>
              {logs.data.data.map((entry) => (
                <tr key={entry.id}>
                  <td>{formatDateTime(entry.createdAt)}</td>
                  <td>
                    <StatusBadge value={entry.action} />
                  </td>
                  <td>
                    {entry.entityType}
                    <div className="muted">{entry.entityId}</div>
                  </td>
                  <td>{entry.actorUsername ?? 'system'}</td>
                  <td>
                    {entry.changes === null || entry.changes === undefined ? (
                      '—'
                    ) : (
                      <pre className="changes">{JSON.stringify(entry.changes, null, 2)}</pre>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {logs.data ? (
        <Pager
          page={logs.data.meta.page}
          totalPages={logs.data.meta.totalPages}
          total={logs.data.meta.total}
          onPage={setPage}
        />
      ) : null}
    </>
  );
}
