import { IsISO8601, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination';
import { IsDateOnly } from '../../common/is-date-only.decorator';

export class ListAttendanceQueryDto extends PaginationQueryDto {
  /** First day to include, YYYY-MM-DD. Defaults to 30 days before "to". */
  @IsOptional()
  @IsDateOnly()
  from?: string;

  /** Last day to include, YYYY-MM-DD. Defaults to today in APP_TIMEZONE. */
  @IsOptional()
  @IsDateOnly()
  to?: string;

  @IsOptional()
  @IsUUID()
  employeeId?: string;
}

export class CorrectAttendanceDto {
  @IsUUID()
  employeeId!: string;

  @IsDateOnly()
  workDate!: string;

  /** Corrected clock-in time, ISO 8601 with offset, for example 2026-12-07T08:30:00-05:00. */
  @IsISO8601()
  clockIn!: string;

  @IsISO8601()
  clockOut!: string;

  /** Reason for the correction. Kept in the record and the audit log. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  note!: string;
}
