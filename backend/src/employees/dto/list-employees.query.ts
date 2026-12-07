import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { EmployeeStatus } from '../../generated/prisma/client';
import { PaginationQueryDto } from '../../common/pagination';

export class ListEmployeesQueryDto extends PaginationQueryDto {
  /** Matches first name, last name or email, case-insensitive. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @IsOptional()
  @IsEnum(EmployeeStatus)
  status?: EmployeeStatus;
}
