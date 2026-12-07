import { IsBoolean, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { Role } from '../../generated/prisma/client';

export class UpdateUserDto {
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  /** false deactivates the login. The account keeps its history. */
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  /** A new employee id links the account. null removes the link. */
  @IsOptional()
  @IsUUID()
  employeeId?: string | null;
}
