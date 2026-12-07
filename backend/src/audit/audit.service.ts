import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, FindOptionsWhere, Repository } from 'typeorm';
import { AuditLog } from '../database/entities/audit-log.entity';
import { AuditAction } from '../database/entities/enums';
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
  constructor(@InjectRepository(AuditLog) private readonly logs: Repository<AuditLog>) {}

  /**
   * Records one change. Pass the transaction's EntityManager as `manager` so the audit row commits with the change it describes.
   * Sensitive fields are redacted before anything is stored.
   */
  async record(entry: AuditEntry, manager?: EntityManager): Promise<void> {
    const target = manager ? manager.getRepository(AuditLog) : this.logs;
    const row = target.create({
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      actorId: entry.actorId ?? null,
      actorUsername: entry.actorUsername ?? null,
      changes: entry.changes ? redact(entry.changes) : null,
    });
    await target.save(row);
  }

  async list(query: ListAuditLogsQueryDto): Promise<Page<AuditLog>> {
    const where: FindOptionsWhere<AuditLog> = {};
    if (query.entityType) where.entityType = query.entityType;
    if (query.entityId) where.entityId = query.entityId;
    if (query.action) where.action = query.action;
    if (query.actorId) where.actorId = query.actorId;

    const { skip, take } = pageWindow(query);
    const [rows, total] = await this.logs.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip,
      take,
    });
    return pageOf(rows, total, query);
  }
}
