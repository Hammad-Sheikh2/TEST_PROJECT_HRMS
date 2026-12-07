import { randomBytes } from 'node:crypto';
import { validateEnv } from './env.validation';

const validEnv = {
  DATABASE_URL: 'postgresql://app@localhost:5432/hrms_dev',
  JWT_SECRET: randomBytes(32).toString('hex'),
  CORS_ORIGIN: 'http://localhost:5173',
  APP_TIMEZONE: 'America/New_York',
};

describe('validateEnv', () => {
  it('accepts a complete configuration and applies defaults', () => {
    const env = validateEnv(validEnv);
    expect(env.PORT).toBe(3000);
    expect(env.JWT_TTL).toBe('8h');
    expect(env.JWT_ISSUER).toBe('hrms-api');
    expect(env.JWT_AUDIENCE).toBe('hrms-web');
  });

  it('reports every problem at once, not just the first', () => {
    expect(() =>
      validateEnv({
        ...validEnv,
        JWT_SECRET: randomBytes(4).toString('hex'),
        JWT_TTL: 'forever',
        APP_TIMEZONE: 'Mars/Olympus',
      }),
    ).toThrow(/JWT_SECRET[\s\S]*JWT_TTL[\s\S]*APP_TIMEZONE/);
  });

  it('requires the database URL', () => {
    expect(() => validateEnv({ ...validEnv, DATABASE_URL: '' })).toThrow('DATABASE_URL is required');
  });
});
