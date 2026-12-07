import { Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { UserAccountPolicy } from './user-account.policy';

@Module({
  controllers: [UsersController],
  providers: [UsersService, UserAccountPolicy],
})
export class UsersModule {}
