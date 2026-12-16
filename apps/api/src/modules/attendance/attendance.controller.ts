import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { CurrentAuth, Roles } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/auth-context';
import { AttendanceService } from './attendance.service';
import { DayQuery, HistoryQuery, MarkByCodeDto, SaveSessionDto, SessionQuery } from './attendance.dto';

/** Owners and the front desk take attendance in their branches; a teacher for their own groups. */
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Roles('OWNER', 'STAFF', 'TEACHER')
  @Get('day')
  day(@CurrentAuth() auth: AuthContext, @Query() query: DayQuery) {
    return this.attendance.day(auth.center!, query);
  }

  @Roles('OWNER', 'STAFF', 'TEACHER')
  @Get('session')
  session(@CurrentAuth() auth: AuthContext, @Query() query: SessionQuery) {
    return this.attendance.session(auth.center!, query);
  }

  @Roles('OWNER', 'STAFF', 'TEACHER')
  @Put('session')
  save(@CurrentAuth() auth: AuthContext, @Body() dto: SaveSessionDto) {
    return this.attendance.save(auth.center!, auth.userId, dto);
  }

  @Roles('OWNER', 'STAFF', 'TEACHER')
  @Post('session/code')
  @HttpCode(200)
  byCode(@CurrentAuth() auth: AuthContext, @Body() dto: MarkByCodeDto) {
    return this.attendance.markByCode(auth.center!, auth.userId, dto);
  }

  @Roles('OWNER', 'STAFF')
  @Get('students/:id')
  student(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Query() query: HistoryQuery) {
    return this.attendance.studentMonth(auth.center!, id, query);
  }
}
