# HRMS

A basic HR management system: a NestJS API (`backend/`) with a PostgreSQL database, and a React web app (`frontend/`) for trying each feature in a browser.

## Scope (version 1)

- Sign-in with a username or work email and password. Roles: Admin, HR, Manager, Employee.
- Company setup: departments, designations, holidays.
- Employees: add, view, edit, deactivate. Sensitive fields (national ID, bank account, salary) are visible to HR and Admin only.
- Attendance: clock in and out, with HR corrections recorded in the audit log.
- Leave: leave types, balances, requests, approve or reject, cancel. Weekends and company holidays are not counted.
- Audit log (Admin only) and a dashboard.

Not in version 1: payroll, recruitment, onboarding, performance reviews, documents, shift scheduling, email, password reset by email, SSO, mobile.

## Prerequisites

- Node.js 22.12 or newer (developed on Node 24), with npm.
- PostgreSQL 16, either a local install (for example Postgres.app) or Docker.

## 1. Start PostgreSQL

Choose one option.

**Option A: Docker**

```bash
POSTGRES_PASSWORD='choose-a-password' docker compose up -d
```

This creates the `hrms_app` role, `hrms_dev` and `hrms_test`. Use `POSTGRES_PORT` to change the host port.

**Option B: local PostgreSQL**

```bash
psql postgres -c "CREATE ROLE hrms_app LOGIN PASSWORD 'choose-a-password' CREATEDB;"
```

```bash
psql postgres -c "CREATE DATABASE hrms_dev OWNER hrms_app;"
```

```bash
psql postgres -c "CREATE DATABASE hrms_test OWNER hrms_app;"
```

`hrms_test` is used only by the e2e tests, which truncate its tables. Never point `DATABASE_URL_TEST` at a database with real data.

## 2. Configure the backend

Create `backend/.env`. It is gitignored and must never be committed. Do not paste real secrets into chat, tickets or logs.

```bash
# Development database
DATABASE_URL=postgresql://hrms_app:<password>@localhost:5432/hrms_dev
# Test database (name must end in _test); used by npm run test:e2e
DATABASE_URL_TEST=postgresql://hrms_app:<password>@localhost:5432/hrms_test
# Generate with: openssl rand -hex 32
JWT_SECRET=<at least 32 characters>
CORS_ORIGIN=http://localhost:5173
APP_TIMEZONE=America/New_York
# Only needed for npm run db:seed
SEED_PASSWORD=<password for the demo accounts>
```

| Variable | Required | Default | Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | none | Development database |
| `DATABASE_URL_TEST` | For e2e tests | none | Must end in `_test` |
| `JWT_SECRET` | Yes | none | At least 32 characters |
| `CORS_ORIGIN` | Yes | none | Web app origin, for example `http://localhost:5173` |
| `APP_TIMEZONE` | Yes | none | IANA time zone, for example `America/New_York`. Attendance dates use it. |
| `JWT_TTL` | No | `8h` | Format `15m`, `8h` or `1d` |
| `JWT_ISSUER` | No | `hrms-api` | |
| `JWT_AUDIENCE` | No | `hrms-web` | |
| `LOGIN_ATTEMPTS_PER_MINUTE` | No | `10` | Sign-in attempts per client IP per minute (1 to 1000) |
| `PORT` | No | `3000` | |
| `NODE_ENV` | No | `development` | `production` turns off Swagger and enables the Content Security Policy |
| `SEED_PASSWORD` | For seeding | none | Demo accounts use this password |

## 3. Install, migrate and seed

```bash
cd backend
npm ci
```

Apply the migrations to the development database. The schema lives in the TypeORM entities under `backend/src/database/entities` and the migrations under `backend/src/database/migrations`. Nothing needs to be generated first.

```bash
npm run db:migrate
```

Optional: load demo data. The demo accounts are `admin`, `hr`, `manager`, `engineer`, `analyst` and `ops`. All of them use `SEED_PASSWORD`. Running the seed again resets those passwords.

```bash
npm run db:seed
```

## 4. Run the API and the web app

```bash
# In backend/
npm run start:dev
```

The API listens on `http://localhost:3000/api`. Swagger docs are at `http://localhost:3000/api/docs` when `NODE_ENV` is not `production`.

```bash
# In frontend/ (separate terminal)
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`. The dev server proxies `/api` to the API on port 3000.

## 5. Checks

Backend, from `backend/`:

```bash
npm run lint
npm run format:check
npm test
npm run test:e2e
npm run build
```

`npm run test:e2e` applies migrations to `DATABASE_URL_TEST` first and refuses any database whose name does not end in `_test`.

Frontend, from `frontend/`:

```bash
npm run typecheck
npm run lint
npm run format:check
npm run build
```

## Production notes

- Build with `npm run build` in `backend/`, then run `npm run start:prod` with `NODE_ENV=production`.
- Production mode enables the Content Security Policy and turns off Swagger.
- Set `JWT_SECRET`, database credentials and `CORS_ORIGIN` through the hosting platform's secret store. Do not ship `.env` files.
- Tokens are bearer JWTs stored in the browser's session storage. Changing a password signs out the account's other sessions.

## Repository layout

- `backend/`: NestJS API, TypeORM entities and migrations, unit and e2e tests.
- `frontend/`: React and Vite web app.
- `docker-compose.yml` and `docker/postgres/init/`: local PostgreSQL.
- `.github/workflows/ci.yml`: lint, test and build for both apps.
