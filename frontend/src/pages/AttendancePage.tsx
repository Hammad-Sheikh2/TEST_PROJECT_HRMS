import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api/client';
import type { AttendanceRow, AttendanceView, EmployeeView, Page } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { isHrOrAdmin } from '../auth/roles';
import { Empty, Field, Loading, Notice, Pager, Panel, StatusBadge } from '../components/ui';
import { useLoad } from '../hooks/useLoad';
import { attendanceLabel, formatDate, formatDateTime, formatMinutes, todayIso } from '../lib/format';

const PAGE_SIZE = 20;

type Message = { kind: 'success' | 'error'; text: string } | null;

export function AttendancePage() {
  const { user } = useAuth();
  const canCorrect = isHrOrAdmin(user?.role);
  const hasEmployee = user?.employeeId !== null && user?.employeeId !== undefined;

  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [page, setPage] = useState(1);

  const today = useLoad(
    () => (hasEmployee ? api<AttendanceView>('/attendance/today') : Promise.resolve(null)),
    [hasEmployee],
  );
  const records = useLoad(
    () =>
      api<Page<AttendanceRow>>('/attendance', {
        query: { from, to, employeeId: employeeFilter, page, pageSize: PAGE_SIZE },
      }),
    [from, to, employeeFilter, page],
  );
  const people = useLoad(
    () => (canCorrect ? api<Page<EmployeeView>>('/employees', { query: { pageSize: 100 } }) : Promise.resolve(null)),
    [canCorrect],
  );

  // Correction form state (HR and Admin)
  const [correctEmployee, setCorrectEmployee] = useState('');
  const [workDate, setWorkDate] = useState(todayIso());
  const [clockIn, setClockIn] = useState('');
  const [clockOut, setClockOut] = useState('');
  const [note, setNote] = useState('');

  async function clock(action: 'clock-in' | 'clock-out') {
    setMessage(null);
    setBusy(true);
    try {
      await api(`/attendance/${action}`, { method: 'POST' });
      setMessage({ kind: 'success', text: action === 'clock-in' ? 'You are clocked in.' : 'You are clocked out.' });
      today.reload();
      records.reload();
    } catch (err) {
      setMessage({ kind: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  async function handleCorrection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    if (!clockIn || !clockOut) {
      setMessage({ kind: 'error', text: 'Enter both the clock-in and clock-out times.' });
      return;
    }
    setBusy(true);
    try {
      await api('/attendance/corrections', {
        method: 'POST',
        body: {
          employeeId: correctEmployee,
          workDate,
          clockIn: new Date(clockIn).toISOString(),
          clockOut: new Date(clockOut).toISOString(),
          note: note.trim(),
        },
      });
      setMessage({ kind: 'success', text: 'Correction saved and recorded in the audit log.' });
      setNote('');
      records.reload();
    } catch (err) {
      setMessage({ kind: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Attendance</h1>

      {hasEmployee ? (
        <Panel title="Today">
          {today.loading ? <Loading /> : null}
          {today.error ? <Notice kind="error">{today.error}</Notice> : null}
          {today.data ? (
            <>
              <p>
                <strong>{attendanceLabel(today.data.state)}</strong>
                {today.data.clockIn ? ` · in at ${formatDateTime(today.data.clockIn)}` : ''}
                {today.data.clockOut ? ` · out at ${formatDateTime(today.data.clockOut)}` : ''}
              </p>
              <div className="actions">
                <button
                  type="button"
                  className="button"
                  disabled={busy || today.data.state !== 'NOT_CLOCKED_IN'}
                  onClick={() => void clock('clock-in')}
                >
                  Clock in
                </button>
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy || today.data.state !== 'CLOCKED_IN'}
                  onClick={() => void clock('clock-out')}
                >
                  Clock out
                </button>
              </div>
            </>
          ) : null}
        </Panel>
      ) : (
        <Notice kind="info">
          Your account is not linked to an employee record, so you cannot clock in. Ask HR to link it.
        </Notice>
      )}

      {message ? <Notice kind={message.kind}>{message.text}</Notice> : null}

      <Panel title="Records">
        <div className="form-grid">
          <Field label="From">
            <input
              className="input"
              type="date"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                setPage(1);
              }}
            />
          </Field>
          <Field label="To">
            <input
              className="input"
              type="date"
              value={to}
              onChange={(event) => {
                setTo(event.target.value);
                setPage(1);
              }}
            />
          </Field>
          {canCorrect ? (
            <Field label="Employee">
              <select
                className="select"
                value={employeeFilter}
                onChange={(event) => {
                  setEmployeeFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">Everyone I can see</option>
                {(people.data?.data ?? []).map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.firstName} {person.lastName} ({person.employeeCode})
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
        </div>
        <p className="muted">Leave the dates empty to see the last 30 days.</p>

        {records.loading ? <Loading /> : null}
        {records.error ? <Notice kind="error">{records.error}</Notice> : null}
        {records.data && records.data.data.length === 0 ? <Empty>No attendance records for this period.</Empty> : null}
        {records.data && records.data.data.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Employee</th>
                  <th>Clock in</th>
                  <th>Clock out</th>
                  <th>Worked</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {records.data.data.map((row) => (
                  <tr key={`${row.employee.id}-${row.workDate}`}>
                    <td>{formatDate(row.workDate)}</td>
                    <td>
                      {row.employee.name} <span className="muted">({row.employee.employeeCode})</span>
                    </td>
                    <td>{formatDateTime(row.clockIn)}</td>
                    <td>{formatDateTime(row.clockOut)}</td>
                    <td>{formatMinutes(row.workedMinutes)}</td>
                    <td>
                      {row.isCorrected ? <span className="badge badge-warn">corrected</span> : null}
                      {row.correctionNote ? <div className="muted">{row.correctionNote}</div> : null}
                      {!row.isCorrected && row.state === 'CLOCKED_IN' ? <StatusBadge value="CLOCKED_IN" /> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {records.data ? (
          <Pager
            page={records.data.meta.page}
            totalPages={records.data.meta.totalPages}
            total={records.data.meta.total}
            onPage={setPage}
          />
        ) : null}
      </Panel>

      {canCorrect ? (
        <Panel title="Correct a day (HR and Admin)">
          <p className="muted">
            Use this when a clock-in or clock-out was missed. The original times are kept in the audit log.
          </p>
          <form className="form-grid" onSubmit={(event) => void handleCorrection(event)}>
            <Field label="Employee">
              <select
                className="select"
                required
                value={correctEmployee}
                onChange={(event) => setCorrectEmployee(event.target.value)}
              >
                <option value="">Choose an employee</option>
                {(people.data?.data ?? []).map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.firstName} {person.lastName} ({person.employeeCode})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Work date">
              <input
                className="input"
                type="date"
                required
                value={workDate}
                onChange={(e) => setWorkDate(e.target.value)}
              />
            </Field>
            <Field label="Clock in">
              <input
                className="input"
                type="datetime-local"
                value={clockIn}
                onChange={(e) => setClockIn(e.target.value)}
              />
            </Field>
            <Field label="Clock out">
              <input
                className="input"
                type="datetime-local"
                value={clockOut}
                onChange={(e) => setClockOut(e.target.value)}
              />
            </Field>
            <Field label="Reason (required)">
              <input
                className="input"
                required
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
            <button type="submit" className="button" disabled={busy || !correctEmployee}>
              Save correction
            </button>
          </form>
        </Panel>
      ) : null}
    </>
  );
}
