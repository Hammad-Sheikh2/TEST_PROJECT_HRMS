import { Module } from '@nestjs/common';
import { OrganizationModule } from '../organization/organization.module';
import { LeaveController } from './leave.controller';
import { LeaveService } from './leave.service';
import { LeavePolicy } from './leave.policy';

@Module({
  imports: [OrganizationModule],
  controllers: [LeaveController],
  providers: [LeaveService, LeavePolicy],
})
export class LeaveModule {}
