import { IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination';

export class ListUsersQueryDto extends PaginationQueryDto {
  /** Matches username or email, case-insensitive. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
