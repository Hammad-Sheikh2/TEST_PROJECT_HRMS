/** Typed environment values after validation. */
export interface EnvConfig {
  NODE_ENV: string;
  PORT: number;
  DATABASE_URL: string;
  JWT_SECRET: string;
  JWT_TTL: string;
  JWT_ISSUER: string;
  JWT_AUDIENCE: string;
  CORS_ORIGIN: string;
  APP_TIMEZONE: string;
  LOGIN_ATTEMPTS_PER_MINUTE: number;
}

const REQUIRED_KEYS = ['DATABASE_URL', 'JWT_SECRET', 'CORS_ORIGIN', 'APP_TIMEZONE'] as const;

/** Reads a value as text. Environment variables are always strings, so anything else falls back. */
function text(raw: Record<string, unknown>, key: string, fallback = ''): string {
  const value = raw[key];
  return typeof value === 'string' ? value : fallback;
}

/**
 * Checks environment variables at startup so a misconfiguration fails fast with a list of every problem.
 * Used as ConfigModule's `validate` option.
 */
export function validateEnv(raw: Record<string, unknown>): EnvConfig {
  const problems: string[] = [];

  for (const key of REQUIRED_KEYS) {
    if (text(raw, key).trim() === '') {
      problems.push(`${key} is required`);
    }
  }

  // HS256 needs a key of at least 32 bytes. Hex output of `openssl rand -hex 32` is 64 characters.
  const secret = text(raw, 'JWT_SECRET');
  if (secret && secret.length < 32) {
    problems.push('JWT_SECRET must be at least 32 characters (generate with: openssl rand -hex 32)');
  }

  // Token lifetime such as 15m, 8h or 1d. Anything else would fail later with a less clear error.
  const ttl = text(raw, 'JWT_TTL', '8h');
  if (!/^\d+(s|m|h|d)$/.test(ttl)) {
    problems.push('JWT_TTL must look like 15m, 8h or 1d');
  }

  const port = Number(text(raw, 'PORT', '3000'));
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    problems.push('PORT must be an integer between 1 and 65535');
  }

  // Sign-in attempts allowed per client IP per minute. Slows password guessing without locking real users out.
  const loginAttempts = Number(text(raw, 'LOGIN_ATTEMPTS_PER_MINUTE', '10'));
  if (!Number.isInteger(loginAttempts) || loginAttempts < 1 || loginAttempts > 1000) {
    problems.push('LOGIN_ATTEMPTS_PER_MINUTE must be an integer between 1 and 1000');
  }

  const timeZone = text(raw, 'APP_TIMEZONE');
  if (timeZone) {
    try {
      new Intl.DateTimeFormat('en-CA', { timeZone });
    } catch {
      problems.push('APP_TIMEZONE must be a valid IANA time zone, for example America/New_York');
    }
  }

  if (problems.length > 0) {
    throw new Error(`Invalid environment configuration:\n - ${problems.join('\n - ')}`);
  }

  return {
    NODE_ENV: text(raw, 'NODE_ENV', 'development'),
    PORT: port,
    DATABASE_URL: text(raw, 'DATABASE_URL'),
    JWT_SECRET: secret,
    JWT_TTL: ttl,
    JWT_ISSUER: text(raw, 'JWT_ISSUER', 'hrms-api'),
    JWT_AUDIENCE: text(raw, 'JWT_AUDIENCE', 'hrms-web'),
    CORS_ORIGIN: text(raw, 'CORS_ORIGIN'),
    APP_TIMEZONE: timeZone,
    LOGIN_ATTEMPTS_PER_MINUTE: loginAttempts,
  };
}
