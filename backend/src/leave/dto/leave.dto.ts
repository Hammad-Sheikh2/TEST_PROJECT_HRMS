import { PartialType } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { LeaveStatus } from '../../database/entities/enums';
import { PaginationQueryDto } from '../../common/pagination';
import { IsDateOnly } from '../../common/is-date-only.decorator';

export class CreateLeaveRequestDto {
  @IsUUID()
  leaveTypeId!: string;

  @IsDateOnly()
  startDate!: string;

  /** Last day of leave, inclusive. */
  @IsDateOnly()
  endDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class DecideLeaveRequestDto {
  /** Optional comment shown to the requester. */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ListLeaveRequestsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(LeaveStatus)
  status?: LeaveStatus;

  @IsOptional()
  @IsUUID()
  employeeId?: string;
}

export class CreateLeaveTypeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name!: string;

  /** Days per calendar year. Leave empty for no cap (for example, unpaid leave). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(366)
  annualAllowance?: number | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateLeaveTypeDto extends PartialType(CreateLeaveTypeDto) {}

export class LeaveBalancesQueryDto {
  /** Defaults to the signed-in user's own balances. */
  @IsOptional()
  @IsUUID()
  employeeId?: string;

  /** Calendar year, defaults to the current year in APP_TIMEZONE. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year?: number;
}
