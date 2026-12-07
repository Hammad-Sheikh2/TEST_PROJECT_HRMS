import { IsString, MaxLength, MinLength } from 'class-validator';

export class ResetPasswordDto {
  /** Sets a new password. The user is signed out everywhere and must sign in again. */
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  newPassword!: string;
}
