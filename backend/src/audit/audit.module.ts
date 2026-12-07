import { Global, Module } from '@nestjs/common';
import { AuditController } from './audit.controller';
import { AuditPolicy } from './audit.policy';
import { AuditService } from './audit.service';

/** Global, so every feature module can write audit rows through AuditService. */
@Global()
@Module({
  controllers: [AuditController],
  providers: [AuditService, AuditPolicy],
  exports: [AuditService],
})
export class AuditModule {}
