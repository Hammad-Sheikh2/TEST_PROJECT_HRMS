import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { EmployeesService } from './employees.service';
import { EmployeePolicy } from './employee.policy';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { ListEmployeesQueryDto } from './dto/list-employees.query';

@ApiTags('employees')
@ApiBearerAuth()
@Controller('employees')
export class EmployeesController {
  constructor(private readonly employees: EmployeesService) {}

  @Get()
  @Can.Anyone()
  list(@CurrentUser() actor: AuthUser, @Query() query: ListEmployeesQueryDto) {
    return this.employees.list(actor, query);
  }

  @Get(':id')
  @Can.Anyone()
  findOne(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.employees.findVisible(actor, id);
  }

  @Post()
  @Can(EmployeePolicy, 'manage')
  create(@CurrentUser() actor: AuthUser, @Body() dto: CreateEmployeeDto) {
    return this.employees.create(actor, dto);
  }

  @Patch(':id')
  @Can(EmployeePolicy, 'manage')
  update(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEmployeeDto) {
    return this.employees.update(actor, id, dto);
  }

  @Post(':id/deactivate')
  @HttpCode(HttpStatus.OK)
  @Can(EmployeePolicy, 'manage')
  deactivate(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.employees.setStatus(actor, id, 'INACTIVE');
  }

  @Post(':id/reactivate')
  @HttpCode(HttpStatus.OK)
  @Can(EmployeePolicy, 'manage')
  reactivate(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.employees.setStatus(actor, id, 'ACTIVE');
  }
}
