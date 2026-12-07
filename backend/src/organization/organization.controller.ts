import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { OrganizationService } from './organization.service';
import { OrganizationPolicy } from './organization.policy';
import { CreateDepartmentDto, UpdateDepartmentDto } from './dto/department.dto';
import { CreateDesignationDto, UpdateDesignationDto } from './dto/designation.dto';
import { CreateHolidayDto, ListHolidaysQueryDto } from './dto/holiday.dto';

@ApiTags('organization')
@ApiBearerAuth()
@Controller('organization')
export class OrganizationController {
  constructor(private readonly org: OrganizationService) {}

  @Get('departments')
  @Can.Anyone()
  listDepartments() {
    return this.org.listDepartments();
  }

  @Post('departments')
  @Can(OrganizationPolicy, 'manage')
  createDepartment(@CurrentUser() actor: AuthUser, @Body() dto: CreateDepartmentDto) {
    return this.org.createDepartment(actor, dto);
  }

  @Patch('departments/:id')
  @Can(OrganizationPolicy, 'manage')
  updateDepartment(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDepartmentDto,
  ) {
    return this.org.updateDepartment(actor, id, dto);
  }

  @Get('designations')
  @Can.Anyone()
  listDesignations() {
    return this.org.listDesignations();
  }

  @Post('designations')
  @Can(OrganizationPolicy, 'manage')
  createDesignation(@CurrentUser() actor: AuthUser, @Body() dto: CreateDesignationDto) {
    return this.org.createDesignation(actor, dto);
  }

  @Patch('designations/:id')
  @Can(OrganizationPolicy, 'manage')
  updateDesignation(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDesignationDto,
  ) {
    return this.org.updateDesignation(actor, id, dto);
  }

  @Get('holidays')
  @Can.Anyone()
  listHolidays(@Query() query: ListHolidaysQueryDto) {
    return this.org.listHolidays(query);
  }

  @Post('holidays')
  @Can(OrganizationPolicy, 'manage')
  createHoliday(@CurrentUser() actor: AuthUser, @Body() dto: CreateHolidayDto) {
    return this.org.createHoliday(actor, dto);
  }

  @Delete('holidays/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Can(OrganizationPolicy, 'manage')
  deleteHoliday(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.org.deleteHoliday(actor, id);
  }
}
