-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'DELETE';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "passwordChangedAt" TIMESTAMP(3);
