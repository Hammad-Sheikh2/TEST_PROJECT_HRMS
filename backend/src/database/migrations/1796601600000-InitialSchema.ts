import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Baseline schema for the HRMS, replacing the earlier Prisma migrations (kept in git history).
 * Table, column and index names match the Prisma schema, so the data shape is unchanged.
 * Timestamps are timestamptz (stored in UTC). Prisma used timestamp(3), which stores no time zone.
 */
export class InitialSchema1796601600000 implements MigrationInterface {
  name = 'InitialSchema1796601600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // gen_random_uuid() is the default for every id column
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);

    await queryRunner.query(`CREATE TYPE "Role" AS ENUM ('ADMIN', 'HR', 'MANAGER', 'EMPLOYEE')`);
    await queryRunner.query(`CREATE TYPE "EmployeeStatus" AS ENUM ('ACTIVE', 'INACTIVE')`);
    await queryRunner.query(`CREATE TYPE "LeaveStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')`);
    await queryRunner.query(
      `CREATE TYPE "AuditAction" AS ENUM ('CREATE', 'UPDATE', 'DEACTIVATE', 'REACTIVATE', 'DELETE', 'LOGIN', 'PASSWORD_CHANGE', 'CLOCK_IN', 'CLOCK_OUT', 'CORRECTION', 'APPROVE', 'REJECT', 'CANCEL')`,
    );

    // Reference tables first, then the tables that point at them
    await queryRunner.query(`
      CREATE TABLE "Department" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "name" varchar(100) NOT NULL,
        "description" varchar(255),
        CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(`
      CREATE TABLE "Designation" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "title" varchar(100) NOT NULL,
        CONSTRAINT "Designation_pkey" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(`
      CREATE TABLE "Holiday" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "date" date NOT NULL,
        "name" varchar(100) NOT NULL,
        "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
        CONSTRAINT "Holiday_pkey" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(`
      CREATE TABLE "LeaveType" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "name" varchar(60) NOT NULL,
        "annualAllowance" integer,
        "isActive" boolean NOT NULL DEFAULT true,
        CONSTRAINT "LeaveType_pkey" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(`
      CREATE TABLE "Employee" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "employeeNumber" SERIAL NOT NULL,
        "firstName" varchar(100) NOT NULL,
        "lastName" varchar(100) NOT NULL,
        "email" varchar(254) NOT NULL,
        "phone" varchar(30),
        "hireDate" date NOT NULL,
        "status" "EmployeeStatus" NOT NULL DEFAULT 'ACTIVE',
        "departmentId" uuid,
        "designationId" uuid,
        "managerId" uuid,
        "nationalId" varchar(64),
        "bankAccount" varchar(64),
        "salary" numeric(12,2),
        "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
        "updatedAt" timestamptz(3) NOT NULL DEFAULT now(),
        CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(`
      CREATE TABLE "User" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "username" varchar(32) NOT NULL,
        "email" varchar(254) NOT NULL,
        "passwordHash" varchar(255) NOT NULL,
        "role" "Role" NOT NULL DEFAULT 'EMPLOYEE',
        "isActive" boolean NOT NULL DEFAULT true,
        "lastLoginAt" timestamptz(3),
        "passwordChangedAt" timestamptz(3),
        "employeeId" uuid,
        "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
        "updatedAt" timestamptz(3) NOT NULL DEFAULT now(),
        CONSTRAINT "User_pkey" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(`
      CREATE TABLE "AttendanceRecord" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "employeeId" uuid NOT NULL,
        "workDate" date NOT NULL,
        "clockIn" timestamptz(3),
        "clockOut" timestamptz(3),
        "workedMinutes" integer,
        "isCorrected" boolean NOT NULL DEFAULT false,
        "correctionNote" varchar(500),
        "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
        "updatedAt" timestamptz(3) NOT NULL DEFAULT now(),
        CONSTRAINT "AttendanceRecord_pkey" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(`
      CREATE TABLE "LeaveRequest" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "employeeId" uuid NOT NULL,
        "leaveTypeId" uuid NOT NULL,
        "startDate" date NOT NULL,
        "endDate" date NOT NULL,
        "workingDays" integer NOT NULL,
        "reason" varchar(500),
        "status" "LeaveStatus" NOT NULL DEFAULT 'PENDING',
        "decidedById" uuid,
        "decidedAt" timestamptz(3),
        "decisionNote" varchar(500),
        "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
        "updatedAt" timestamptz(3) NOT NULL DEFAULT now(),
        CONSTRAINT "LeaveRequest_pkey" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(`
      CREATE TABLE "AuditLog" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "action" "AuditAction" NOT NULL,
        "entityType" varchar(60) NOT NULL,
        "entityId" varchar(64) NOT NULL,
        "actorId" uuid,
        "actorUsername" varchar(32),
        "changes" jsonb,
        "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
        CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
      )`);

    // Unique constraints and indexes
    await queryRunner.query(`CREATE UNIQUE INDEX "Department_name_key" ON "Department" ("name")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "Designation_title_key" ON "Designation" ("title")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "Holiday_date_key" ON "Holiday" ("date")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "LeaveType_name_key" ON "LeaveType" ("name")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "Employee_employeeNumber_key" ON "Employee" ("employeeNumber")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "Employee_email_key" ON "Employee" ("email")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "User_username_key" ON "User" ("username")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "User_email_key" ON "User" ("email")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "User_employeeId_key" ON "User" ("employeeId")`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "AttendanceRecord_employeeId_workDate_key" ON "AttendanceRecord" ("employeeId", "workDate")`,
    );
    await queryRunner.query(
      `CREATE INDEX "LeaveRequest_employeeId_status_idx" ON "LeaveRequest" ("employeeId", "status")`,
    );
    await queryRunner.query(`CREATE INDEX "LeaveRequest_status_idx" ON "LeaveRequest" ("status")`);
    await queryRunner.query(`CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog" ("entityType", "entityId")`);
    await queryRunner.query(`CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog" ("createdAt")`);

    // Foreign keys. Optional links clear on delete; required links block deleting the parent.
    await queryRunner.query(
      `ALTER TABLE "Employee" ADD CONSTRAINT "Employee_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "Employee" ADD CONSTRAINT "Employee_designationId_fkey" FOREIGN KEY ("designationId") REFERENCES "Designation"("id") ON DELETE SET NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "Employee" ADD CONSTRAINT "Employee_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "Employee"("id") ON DELETE SET NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "User" ADD CONSTRAINT "User_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "AttendanceRecord" ADD CONSTRAINT "AttendanceRecord_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT`,
    );
    await queryRunner.query(
      `ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT`,
    );
    await queryRunner.query(
      `ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_leaveTypeId_fkey" FOREIGN KEY ("leaveTypeId") REFERENCES "LeaveType"("id") ON DELETE RESTRICT`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Reverse order: tables that point at others go first
    await queryRunner.query(`DROP TABLE IF EXISTS "AuditLog"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "LeaveRequest"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "AttendanceRecord"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "User"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "Employee"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "LeaveType"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "Holiday"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "Designation"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "Department"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "AuditAction"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "LeaveStatus"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "EmployeeStatus"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "Role"`);
  }
}
