import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentAuth, Roles } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/auth-context';
import { StudentsService } from './students.service';
import {
  CreateStudentDto, GuardianLookupQuery, LinkGuardianDto, ListStudentsQuery, UpdateGuardianDto, UpdateLinkDto, UpdateStudentDto,
} from './students.dto';

/** Students are handled by the front desk (STAFF) and the owner. Teachers get their own students with groups (slice 5). */
@Controller('students')
export class StudentsController {
  constructor(private readonly students: StudentsService) {}

  @Roles('OWNER', 'STAFF')
  @Get()
  list(@CurrentAuth() auth: AuthContext, @Query() query: ListStudentsQuery) {
    return this.students.list(auth.center!, query);
  }

  @Roles('OWNER', 'STAFF')
  @Get(':id')
  get(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.students.get(auth.center!, id);
  }

  @Roles('OWNER', 'STAFF')
  @Post()
  create(@CurrentAuth() auth: AuthContext, @Body() dto: CreateStudentDto) {
    return this.students.create(auth.center!, auth.userId, dto);
  }

  @Roles('OWNER', 'STAFF')
  @Patch(':id')
  update(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStudentDto) {
    return this.students.update(auth.center!, id, dto);
  }

  @Roles('OWNER', 'STAFF')
  @Post(':id/deactivate')
  @HttpCode(200)
  deactivate(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.students.setActive(auth.center!, id, false);
  }

  @Roles('OWNER', 'STAFF')
  @Post(':id/activate')
  @HttpCode(200)
  activate(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.students.setActive(auth.center!, id, true);
  }

  @Roles('OWNER', 'STAFF')
  @Post(':id/guardians')
  link(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: LinkGuardianDto) {
    return this.students.linkGuardian(auth.center!, id, dto);
  }

  @Roles('OWNER', 'STAFF')
  @Patch(':id/guardians/:guardianId')
  updateLink(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('guardianId', ParseUUIDPipe) guardianId: string,
    @Body() dto: UpdateLinkDto,
  ) {
    return this.students.updateLink(auth.center!, id, guardianId, dto);
  }

  @Roles('OWNER', 'STAFF')
  @Delete(':id/guardians/:guardianId')
  unlink(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Param('guardianId', ParseUUIDPipe) guardianId: string) {
    return this.students.unlinkGuardian(auth.center!, id, guardianId);
  }
}

@Controller('guardians')
export class GuardiansController {
  constructor(private readonly students: StudentsService) {}

  @Roles('OWNER', 'STAFF')
  @Get('lookup')
  lookup(@CurrentAuth() auth: AuthContext, @Query() query: GuardianLookupQuery) {
    return this.students.lookupGuardian(auth.center!, query.phone);
  }

  @Roles('OWNER', 'STAFF')
  @Patch(':id')
  update(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateGuardianDto) {
    return this.students.updateGuardian(auth.center!, id, dto);
  }
}
