import { PartialType } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateDesignationDto {
  /** Job title, for example "Software Engineer". */
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  title!: string;
}

export class UpdateDesignationDto extends PartialType(CreateDesignationDto) {}
