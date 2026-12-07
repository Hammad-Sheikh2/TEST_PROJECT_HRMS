import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api/client';
import type { EmployeeView, LeaveBalances, LeaveRequest, LeaveType, Page } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { DECIDER_ROLES, HR_ROLES } from '../auth/roles';
import { Empty, Field, Loading, Notice, Pager, Panel, StatusBadge } from '../components/ui';
import { useLoad } from '../hooks/useLoad';
import { formatDate, todayIso } from '../lib/format';

const PAGE_SIZE = 10;

type Message = { kind: 'success' | 'error'; text: string } | null;

export function LeavePage() {
  const { user } = useAuth();
  const myEmployeeId = user?.employeeId ?? null;
  const canDecide = user !== null && DECIDER_ROLES.includes(user.role);
  const canManageTypes = user !== null && HR_ROLES.includes(user.role);

  // Bumped after any change, so every panel reloads together
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState<Message>(null);
  const refresh = () => setRevision((value) => value + 1);

  const [year, setYear] = useState(Number(todayIso().slice(0, 4)));
  const [balanceEmployee, setBalanceEmployee] = useState('');
  const [myPage, setMyPage] = useState(1);
  const [decisionPage, setDecisionPage] = useState(1);

  const types = useLoad(() => api<LeaveType[]>('/leave/types'), [revision]);
  const people = useLoad(
    () => (canDecide ? api<Page<EmployeeView>>('/employees', { query: { pageSize: 100 } }) : Promise.resolve(null)),
    [canDecide],
  );
  const targetEmployee = balanceEmployee || myEmployeeId || '';
  const balances = useLoad(
    () =>
      targetEmployee
        ? api<LeaveBalances>('/leave/balances', { query: { employeeId: targetEmployee, year } })
        : Promise.resolve(null),
    [targetEmployee, year, revision],
  );
  const mine = useLoad(
    () =>
      myEmployeeId
        ? api<Page<LeaveRequest>>('/leave/requests', {
            query: { employeeId: myEmployeeId, page: myPage, pageSize: PAGE_SIZE },
          })
        : Promise.resolve(null),
    [myEmployeeId, myPage, revision],
  );
  const decisions = useLoad(
    () =>
      canDecide
        ? api<Page<LeaveRequest>>('/leave/requests', {
            query: { status: 'PENDING', page: decisionPage, pageSize: PAGE_SIZE },
          })
        : Promise.resolve(null),
    [canDecide, decisionPage, revision],
  );

  function notify(text: string) {
    setMessage({ kind: 'success', text });
    refresh();
  }

  async function run(action: () => Promise<unknown>, successText: string) {
    setMessage(null);
    try {
      await action();
      notify(successText);
    } catch (err) {
      setMessage({ kind: 'error', text: errorMessage(err) });
    }
  }

  async function cancelRequest(request: LeaveRequest) {
    if (!window.confirm(`Cancel your leave from ${formatDate(request.startDate)} to ${formatDate(request.endDate)}?`)) {
      return;
    }
    await run(() => api(`/leave/requests/${request.id}/cancel`, { method: 'POST' }), 'Leave request cancelled.');
  }

  async function approve(request: LeaveRequest) {
    if (
      !window.confirm(
        `Approve ${request.employee.name}'s leave from ${formatDate(request.startDate)} to ${formatDate(request.endDate)}?`,
      )
    ) {
      return;
    }
    await run(() => api(`/leave/requests/${request.id}/approve`, { method: 'POST', body: {} }), 'Leave approved.');
  }

  async function reject(request: LeaveRequest) {
    const note = window.prompt('Reason for rejecting (optional):');
    if (note === null) {
      return;
    }
    await run(
      () =>
        api(`/leave/requests/${request.id}/reject`, { method: 'POST', body: note.trim() ? { note: note.trim() } : {} }),
      'Leave rejected.',
    );
  }

  return (
    <>
      <h1>Leave</h1>
      {!myEmployeeId ? (
        <Notice kind="info">
          Your account is not linked to an employee record, so you cannot request leave. HR can link it.
        </Notice>
      ) : null}
      {message ? <Notice kind={message.kind}>{message.text}</Notice> : null}

      <Panel
        title="Balances"
        actions={
          <>
            {canDecide && people.data ? (
              <Field label="Employee">
                <select
                  className="select"
                  value={balanceEmployee}
                  onChange={(event) => setBalanceEmployee(event.target.value)}
                >
                  <option value="">Me</option>
                  {people.data.data.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.firstName} {person.lastName}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            <Field label="Year">
              <input
                className="input"
                type="number"
                value={year}
                onChange={(event) => setYear(Number(event.target.value))}
              />
            </Field>
          </>
        }
      >
        {balances.loading ? <Loading /> : null}
        {balances.error ? <Notice kind="error">{balances.error}</Notice> : null}
        {balances.data ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Leave type</th>
                  <th>Yearly allowance</th>
                  <th>Approved days</th>
                  <th>Pending days</th>
                  <th>Remaining</th>
                </tr>
              </thead>
              <tbody>
                {balances.data.balances.map((balance) => (
                  <tr key={balance.leaveType.id}>
                    <td>{balance.leaveType.name}</td>
                    <td>{balance.annualAllowance ?? 'No cap'}</td>
                    <td>{balance.approvedDays}</td>
                    <td>{balance.pendingDays}</td>
                    <td>{balance.remainingDays ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Panel>

      {myEmployeeId ? <RequestForm types={types.data ?? []} onSubmitted={notify} employeeId={myEmployeeId} /> : null}

      {mine.data ? (
        <Panel title="My requests">
          {mine.data.data.length === 0 ? <Empty>You have no leave requests.</Empty> : null}
          {mine.data.data.length > 0 ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Dates</th>
                    <th>Working days</th>
                    <th>Reason</th>
                    <th>Status</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {mine.data.data.map((request) => (
                    <tr key={request.id}>
                      <td>{request.leaveType.name}</td>
                      <td>
                        {formatDate(request.startDate)} to {formatDate(request.endDate)}
                      </td>
                      <td>{request.workingDays}</td>
                      <td>
                        {request.reason ?? '—'}
                        {request.decisionNote ? <div className="muted">Decision: {request.decisionNote}</div> : null}
                      </td>
                      <td>
                        <StatusBadge value={request.status} />
                      </td>
                      <td>
                        {request.status === 'PENDING' || request.status === 'APPROVED' ? (
                          <button
                            type="button"
                            className="button secondary small"
                            onClick={() => void cancelRequest(request)}
                          >
                            Cancel
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <Pager
            page={mine.data.meta.page}
            totalPages={mine.data.meta.totalPages}
            total={mine.data.meta.total}
            onPage={setMyPage}
          />
        </Panel>
      ) : null}

      {canDecide && decisions.data ? (
        <Panel title="Waiting for a decision">
          <p className="muted">
            Managers see their direct reports&apos; requests. HR and Admin see every pending request. Nobody can decide
            their own.
          </p>
          {decisions.data.data.length === 0 ? <Empty>No pending requests.</Empty> : null}
          {decisions.data.data.length > 0 ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Type</th>
                    <th>Dates</th>
                    <th>Working days</th>
                    <th>Reason</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {decisions.data.data.map((request) => (
                    <tr key={request.id}>
                      <td>
                        {request.employee.name} <span className="muted">({request.employee.employeeCode})</span>
                      </td>
                      <td>{request.leaveType.name}</td>
                      <td>
                        {formatDate(request.startDate)} to {formatDate(request.endDate)}
                      </td>
                      <td>{request.workingDays}</td>
                      <td>{request.reason ?? '—'}</td>
                      <td>
                        {request.employee.id === myEmployeeId ? (
                          <span className="muted">Your own request</span>
                        ) : (
                          <div className="actions">
                            <button type="button" className="button small" onClick={() => void approve(request)}>
                              Approve
                            </button>
                            <button type="button" className="button danger small" onClick={() => void reject(request)}>
                              Reject
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <Pager
            page={decisions.data.meta.page}
            totalPages={decisions.data.meta.totalPages}
            total={decisions.data.meta.total}
            onPage={setDecisionPage}
          />
        </Panel>
      ) : null}

      {canManageTypes ? <LeaveTypesPanel types={types.data ?? []} onChanged={notify} /> : null}
    </>
  );
}

function RequestForm({
  types,
  employeeId,
  onSubmitted,
}: {
  types: LeaveType[];
  employeeId: string;
  onSubmitted: (text: string) => void;
}) {
  const active = types.filter((type) => type.isActive);
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api('/leave/requests', {
        method: 'POST',
        body: { leaveTypeId: leaveTypeId || active[0]?.id, startDate, endDate, reason: reason.trim() || undefined },
      });
      setStartDate('');
      setEndDate('');
      setReason('');
      onSubmitted('Leave request submitted for approval.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Request leave">
      <p className="muted">
        Weekends and company holidays are not counted. A request cannot overlap an open or approved one.
      </p>
      <form className="form-grid" onSubmit={(event) => void handleSubmit(event)}>
        <Field label="Leave type">
          <select className="select" value={leaveTypeId} onChange={(event) => setLeaveTypeId(event.target.value)}>
            {active.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="First day">
          <input
            className="input"
            type="date"
            required
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
          />
        </Field>
        <Field label="Last day">
          <input
            className="input"
            type="date"
            required
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
          />
        </Field>
        <Field label="Reason (optional)">
          <input className="input" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        <button type="submit" className="button" disabled={busy || active.length === 0 || !employeeId}>
          Submit request
        </button>
      </form>
      {error ? <Notice kind="error">{error}</Notice> : null}
    </Panel>
  );
}

function LeaveTypesPanel({ types, onChanged }: { types: LeaveType[]; onChanged: (text: string) => void }) {
  const [name, setName] = useState('');
  const [allowance, setAllowance] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      await api('/leave/types', {
        method: 'POST',
        body: { name: name.trim(), annualAllowance: allowance === '' ? null : Number(allowance), isActive: true },
      });
      setName('');
      setAllowance('');
      onChanged('Leave type added.');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function toggle(type: LeaveType) {
    setError(null);
    try {
      await api(`/leave/types/${type.id}`, { method: 'PATCH', body: { isActive: !type.isActive } });
      onChanged(type.isActive ? 'Leave type turned off.' : 'Leave type turned on.');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Panel title="Leave types (HR and Admin)">
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Yearly allowance</th>
              <th>Status</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {types.map((type) => (
              <tr key={type.id}>
                <td>{type.name}</td>
                <td>{type.annualAllowance ?? 'No cap'}</td>
                <td>
                  <StatusBadge value={type.isActive ? 'ACTIVE' : 'INACTIVE'} />
                </td>
                <td>
                  <button type="button" className="button secondary small" onClick={() => void toggle(type)}>
                    {type.isActive ? 'Turn off' : 'Turn on'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form className="form-grid" style={{ marginTop: '1rem' }} onSubmit={(event) => void handleCreate(event)}>
        <Field label="Name">
          <input
            className="input"
            required
            maxLength={60}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Yearly allowance in days (blank for no cap)">
          <input
            className="input"
            type="number"
            min={0}
            max={366}
            value={allowance}
            onChange={(event) => setAllowance(event.target.value)}
          />
        </Field>
        <button type="submit" className="button">
          Add leave type
        </button>
      </form>
      {error ? <Notice kind="error">{error}</Notice> : null}
    </Panel>
  );
}
