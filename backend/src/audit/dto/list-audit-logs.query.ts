import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { AuditAction } from '../../database/entities/enums';
import { PaginationQueryDto } from '../../common/pagination';

export class ListAuditLogsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  entityType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  entityId?: string;

  @IsOptional()
  @IsEnum(AuditAction)
  action?: AuditAction;

  @IsOptional()
  @IsUUID()
  actorId?: string;
}
