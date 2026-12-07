import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { IsDateOnly } from '../../common/is-date-only.decorator';

export class CreateHolidayDto {
  /** The holiday date, YYYY-MM-DD. */
  @IsDateOnly()
  date!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;
}

export class ListHolidaysQueryDto {
  /** Return only holidays in this calendar year. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year?: number;
}
