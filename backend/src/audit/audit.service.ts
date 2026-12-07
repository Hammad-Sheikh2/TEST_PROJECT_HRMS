import { Injectable } from '@nestjs/common';
import type { AuditAction, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { redact } from '../common/redact';
import { Page, pageOf, pageWindow } from '../common/pagination';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs.query';

export interface AuditEntry {
  action: AuditAction;
  entityType: string;
  entityId: string;
  actorId?: string | null;
  actorUsername?: string | null;
  changes?: Record<string, unknown>;
}

/** Writes and reads the append-only audit trail. There is no switch to turn it off. */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Records one change. Pass a transaction client as `db` so the audit row commits with the change it describes.
   * Sensitive fields are redacted before anything is stored.
   */
  async record(entry: AuditEntry, db: Prisma.TransactionClient | PrismaService = this.prisma): Promise<void> {
    await db.auditLog.create({
      data: {
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        actorId: entry.actorId ?? null,
        actorUsername: entry.actorUsername ?? null,
        changes: entry.changes ? (redact(entry.changes) as Prisma.InputJsonValue) : undefined,
      },
    });
  }

  async list(query: ListAuditLogsQueryDto): Promise<Page<unknown>> {
    const where: Prisma.AuditLogWhereInput = {
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.entityId ? { entityId: query.entityId } : {}),
      ...(query.action ? { action: query.action } : {}),
      ...(query.actorId ? { actorId: query.actorId } : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, ...pageWindow(query) }),
      this.prisma.auditLog.count({ where }),
    ]);
    return pageOf(rows, total, query);
  }
}
