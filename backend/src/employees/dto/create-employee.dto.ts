import { IsEmail, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { IsDateOnly } from '../../common/is-date-only.decorator';

export class CreateEmployeeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName!: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @IsDateOnly()
  hireDate!: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string | null;

  @IsOptional()
  @IsUUID()
  designationId?: string | null;

  /** The direct manager's employee id. Managers see this employee's record. */
  @IsOptional()
  @IsUUID()
  managerId?: string | null;

  // Sensitive: returned only to HR and Admin
  @IsOptional()
  @IsString()
  @MaxLength(64)
  nationalId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  bankAccount?: string | null;

  /** Annual salary as a decimal string, up to 2 decimal places. Sensitive. */
  @IsOptional()
  @Matches(/^\d{1,10}(\.\d{1,2})?$/, { message: 'salary must be a decimal number with up to 2 decimal places' })
  salary?: string | null;
}
