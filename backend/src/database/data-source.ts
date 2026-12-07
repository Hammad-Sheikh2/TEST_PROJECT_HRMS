// Connection for the TypeORM CLI (migrations) and the seed script. The running app uses DatabaseModule instead.
import { existsSync } from 'node:fs';
import { DataSource } from 'typeorm';
import { databaseOptions } from './database.options';

// Node's built-in loader reads backend/.env without an extra package.
// Values already set in the environment win, so CI and the test script can override them.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('DATABASE_URL is not set. Add it to backend/.env (see the README).');
}

export default new DataSource(databaseOptions(url));
