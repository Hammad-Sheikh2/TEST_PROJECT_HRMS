import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  currentPassword!: string;

  /** Minimum 12 characters, matching the policy for every account. */
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  newPassword!: string;
}
