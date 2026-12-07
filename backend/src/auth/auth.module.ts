import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { UserJwtProvider } from './user-jwt.provider';

@Module({
  imports: [
    // Limits sign-in attempts per client IP. The guard is applied to the login route only (see AuthController).
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [{ name: 'login', ttl: 60_000, limit: config.getOrThrow<number>('LOGIN_ATTEMPTS_PER_MINUTE') }],
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, UserJwtProvider],
})
export class AuthModule {}
