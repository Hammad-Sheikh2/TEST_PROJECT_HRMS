import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { LeaveService } from './leave.service';
import { LeavePolicy } from './leave.policy';
import {
  CreateLeaveRequestDto,
  CreateLeaveTypeDto,
  DecideLeaveRequestDto,
  LeaveBalancesQueryDto,
  ListLeaveRequestsQueryDto,
  UpdateLeaveTypeDto,
} from './dto/leave.dto';

@ApiTags('leave')
@ApiBearerAuth()
@Controller('leave')
export class LeaveController {
  constructor(private readonly leave: LeaveService) {}

  @Get('types')
  @Can.Anyone()
  listTypes() {
    return this.leave.listTypes();
  }

  @Post('types')
  @Can(LeavePolicy, 'manageTypes')
  createType(@CurrentUser() actor: AuthUser, @Body() dto: CreateLeaveTypeDto) {
    return this.leave.createType(actor, dto);
  }

  @Patch('types/:id')
  @Can(LeavePolicy, 'manageTypes')
  updateType(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLeaveTypeDto) {
    return this.leave.updateType(actor, id, dto);
  }

  @Get('balances')
  @Can.Anyone()
  balances(@CurrentUser() actor: AuthUser, @Query() query: LeaveBalancesQueryDto) {
    return this.leave.balances(actor, query);
  }

  @Get('requests')
  @Can.Anyone()
  list(@CurrentUser() actor: AuthUser, @Query() query: ListLeaveRequestsQueryDto) {
    return this.leave.list(actor, query);
  }

  @Post('requests')
  @Can(LeavePolicy, 'request')
  createRequest(@CurrentUser() actor: AuthUser, @Body() dto: CreateLeaveRequestDto) {
    return this.leave.createRequest(actor, dto);
  }

  // Record-level checks (who may view or decide this request) run in LeaveService, which has the request's data.
  @Get('requests/:id')
  @Can.Anyone()
  findOne(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.leave.findVisible(actor, id);
  }

  @Post('requests/:id/approve')
  @HttpCode(HttpStatus.OK)
  @Can.Anyone()
  approve(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DecideLeaveRequestDto) {
    return this.leave.decide(actor, id, 'APPROVE', dto.note);
  }

  @Post('requests/:id/reject')
  @HttpCode(HttpStatus.OK)
  @Can.Anyone()
  reject(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DecideLeaveRequestDto) {
    return this.leave.decide(actor, id, 'REJECT', dto.note);
  }

  @Post('requests/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @Can.Anyone()
  cancel(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.leave.cancel(actor, id);
  }
}
