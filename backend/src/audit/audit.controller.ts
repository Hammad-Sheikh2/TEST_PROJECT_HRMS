import { Controller, Get, Query } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuditService } from './audit.service';
import { AuditPolicy } from './audit.policy';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs.query';

@ApiTags('audit')
@ApiBearerAuth()
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @Can(AuditPolicy, 'read')
  list(@Query() query: ListAuditLogsQueryDto) {
    return this.audit.list(query);
  }
}
