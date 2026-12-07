import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user';
import { AttendanceService } from './attendance.service';
import { AttendancePolicy } from './attendance.policy';
import { CorrectAttendanceDto, ListAttendanceQueryDto } from './dto/attendance.dto';

@ApiTags('attendance')
@ApiBearerAuth()
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Get('today')
  @Can(AttendancePolicy, 'clock')
  today(@CurrentUser() actor: AuthUser) {
    return this.attendance.today(actor);
  }

  @Post('clock-in')
  @HttpCode(HttpStatus.OK)
  @Can(AttendancePolicy, 'clock')
  clockIn(@CurrentUser() actor: AuthUser) {
    return this.attendance.clockIn(actor);
  }

  @Post('clock-out')
  @HttpCode(HttpStatus.OK)
  @Can(AttendancePolicy, 'clock')
  clockOut(@CurrentUser() actor: AuthUser) {
    return this.attendance.clockOut(actor);
  }

  @Get()
  @Can.Anyone()
  list(@CurrentUser() actor: AuthUser, @Query() query: ListAttendanceQueryDto) {
    return this.attendance.list(actor, query);
  }

  @Post('corrections')
  @Can(AttendancePolicy, 'correct')
  correct(@CurrentUser() actor: AuthUser, @Body() dto: CorrectAttendanceDto) {
    return this.attendance.correct(actor, dto);
  }
}
