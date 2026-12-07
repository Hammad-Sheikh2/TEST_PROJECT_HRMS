import { diffChanges, redact } from './redact';

describe('redact', () => {
  it('replaces sensitive values and keeps everything else', () => {
    expect(redact({ firstName: 'Ada', salary: '90000.00', nationalId: '123', passwordHash: 'hash' })).toEqual({
      firstName: 'Ada',
      salary: '[REDACTED]',
      nationalId: '[REDACTED]',
      passwordHash: '[REDACTED]',
    });
  });
});

describe('diffChanges', () => {
  it('returns only the changed fields, with sensitive values redacted', () => {
    const diff = diffChanges(
      { title: 'Engineer', salary: '90000.00' },
      { title: 'Senior Engineer', salary: '99000.00' },
    );
    expect(diff).toEqual({
      before: { title: 'Engineer', salary: '[REDACTED]' },
      after: { title: 'Senior Engineer', salary: '[REDACTED]' },
    });
  });

  it('returns null when nothing changed, so no audit row is written', () => {
    expect(diffChanges({ a: 1, b: null }, { a: 1, b: null })).toBeNull();
  });
});
