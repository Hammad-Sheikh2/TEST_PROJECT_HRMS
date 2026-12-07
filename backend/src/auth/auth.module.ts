import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { UserJwtProvider } from './user-jwt.provider';

@Module({
  controllers: [AuthController],
  providers: [AuthService, UserJwtProvider],
})
export class AuthModule {}
