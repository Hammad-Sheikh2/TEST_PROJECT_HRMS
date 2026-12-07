import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthenticationModule } from '@nestjs/authentication';
import type { Duration } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { validateEnv } from './config/env.validation';
import { DatabaseModule } from './database/database.module';
import { DatabaseExceptionFilter } from './common/database-exception.filter';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { OrganizationModule } from './organization/organization.module';
import { EmployeesModule } from './employees/employees.module';
import { AttendanceModule } from './attendance/attendance.module';
import { LeaveModule } from './leave/leave.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { HealthModule } from './health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    DatabaseModule,
    AuditModule,
    // Global guard: every route needs a signed-in user unless marked @Public(). Tokens are short-lived bearer JWTs.
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        accessToken: {
          key: config.getOrThrow<string>('JWT_SECRET'),
          issuer: config.getOrThrow<string>('JWT_ISSUER'),
          audience: config.getOrThrow<string>('JWT_AUDIENCE'),
          // Format is checked at startup by validateEnv, so this cast is safe
          ttl: config.getOrThrow<string>('JWT_TTL') as Duration,
        },
        // No refresh tokens: users sign in again after JWT_TTL
        refreshToken: false,
      }),
    }),
    // Global guard: a route with no @Can() check is denied, so every new route must declare its rule
    AuthorizationModule.forRoot(),
    AuthModule,
    UsersModule,
    OrganizationModule,
    EmployeesModule,
    AttendanceModule,
    LeaveModule,
    DashboardModule,
    HealthModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: DatabaseExceptionFilter }],
})
export class AppModule {}
