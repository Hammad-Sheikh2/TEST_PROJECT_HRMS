import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  /** Username or email address. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  identifier!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password!: string;
}
