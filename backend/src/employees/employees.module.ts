import { Module } from '@nestjs/common';
import { EmployeesController } from './employees.controller';
import { EmployeesService } from './employees.service';
import { EmployeePolicy } from './employee.policy';

@Module({
  controllers: [EmployeesController],
  providers: [EmployeesService, EmployeePolicy],
})
export class EmployeesModule {}
