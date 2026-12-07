// Loaded before the e2e suite. Points the app at the TEST database and refuses to run against anything else.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';

// Jest gives each test file its own copy of process.env, so process.loadEnvFile would not reach it.
// Parse the file and copy the values in, without overriding anything already set.
const envFile = path.join(__dirname, '..', '.env');
if (existsSync(envFile)) {
  const parsed = parseEnv(readFileSync(envFile, 'utf8'));
  for (const [key, value] of Object.entries(parsed)) {
    process.env[key] ??= value;
  }
}

const testUrl = process.env.DATABASE_URL_TEST;
if (!testUrl) {
  throw new Error('DATABASE_URL_TEST must be set for e2e tests (see .env.example).');
}

const databaseName = new URL(testUrl).pathname.replace(/^\//, '');
if (!databaseName.endsWith('_test')) {
  throw new Error(`Refusing to run e2e tests against "${databaseName}": the name must end in _test.`);
}

// The e2e suite truncates tables, so it must only ever see the test database
process.env.DATABASE_URL = testUrl;
