import { IsEmail, IsEnum, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { Role } from '../../generated/prisma/client';

export class CreateUserDto {
  /** Letters, digits, dot, underscore or hyphen. Stored in lowercase. */
  @IsString()
  @Matches(/^[a-zA-Z0-9._-]{3,32}$/, {
    message: 'username must be 3 to 32 characters: letters, digits, dot, underscore or hyphen',
  })
  username!: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  /** Initial password. Minimum 12 characters. The user can change it after signing in. */
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;

  @IsEnum(Role)
  role!: Role;

  /** Optional link to an employee record. Each employee has at most one login. */
  @IsOptional()
  @IsUUID()
  employeeId?: string;
}
