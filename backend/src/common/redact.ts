/**
 * Field names whose values must never be written to audit logs or responses.
 * Keep this list in step with the sensitive columns in src/database/entities.
 */
const SENSITIVE_KEYS = new Set([
  'passwordHash',
  'password',
  'currentPassword',
  'newPassword',
  'nationalId',
  'bankAccount',
  'salary',
  'accessToken',
]);

const REDACTED = '[REDACTED]';

/** Copies a flat object and replaces sensitive values. */
export function redact(value: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(value)) {
    out[key] = SENSITIVE_KEYS.has(key) ? REDACTED : field;
  }
  return out;
}

/**
 * Before and after values for the fields that changed, with sensitive values redacted.
 * Returns null when nothing changed, so callers can skip writing an audit row.
 */
export function diffChanges(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): { before: Record<string, unknown>; after: Record<string, unknown> } | null {
  const changedKeys = Object.keys(after).filter(
    (key) => JSON.stringify(before[key] ?? null) !== JSON.stringify(after[key] ?? null),
  );
  if (changedKeys.length === 0) {
    return null;
  }

  const beforeOut: Record<string, unknown> = {};
  const afterOut: Record<string, unknown> = {};
  for (const key of changedKeys) {
    beforeOut[key] = before[key] ?? null;
    afterOut[key] = after[key] ?? null;
  }
  return { before: redact(beforeOut), after: redact(afterOut) };
}
