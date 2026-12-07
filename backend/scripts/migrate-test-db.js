// Applies migrations to the TEST database (DATABASE_URL_TEST from .env), never to the dev database.
// Run with: npm run db:migrate:test
const { execSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const path = require('node:path');

const envFile = path.join(__dirname, '..', '.env');
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const testUrl = process.env.DATABASE_URL_TEST;
if (!testUrl) {
  throw new Error('DATABASE_URL_TEST is not set. See .env.example.');
}

// Refuse anything that does not name a database ending in _test, so tests can never truncate real data.
const databaseName = new URL(testUrl).pathname.replace(/^\//, '');
if (!databaseName.endsWith('_test')) {
  throw new Error(`Refusing to migrate "${databaseName}": the test database name must end in _test.`);
}

execSync('npx prisma migrate deploy', {
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: testUrl },
});
