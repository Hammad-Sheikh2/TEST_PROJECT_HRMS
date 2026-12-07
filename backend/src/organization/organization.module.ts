import { Module } from '@nestjs/common';
import { OrganizationController } from './organization.controller';
import { OrganizationService } from './organization.service';
import { OrganizationPolicy } from './organization.policy';

@Module({
  controllers: [OrganizationController],
  providers: [OrganizationService, OrganizationPolicy],
  exports: [OrganizationService],
})
export class OrganizationModule {}
