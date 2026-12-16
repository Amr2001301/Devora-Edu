import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentAuth, Roles } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/auth-context';
import { GroupsService } from './groups.service';
import { CreateGroupDto, EnrollDto, ListGroupsQuery, UpdateGroupDto } from './groups.dto';

/** Owners and the front desk manage groups; teachers read their own groups and students. */
@Controller('groups')
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}

  @Roles('OWNER', 'STAFF', 'TEACHER')
  @Get()
  list(@CurrentAuth() auth: AuthContext, @Query() query: ListGroupsQuery) {
    return this.groups.list(auth.center!, query);
  }

  @Roles('OWNER', 'STAFF', 'TEACHER')
  @Get(':id')
  get(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.groups.get(auth.center!, id);
  }

  @Roles('OWNER', 'STAFF')
  @Post()
  create(@CurrentAuth() auth: AuthContext, @Body() dto: CreateGroupDto) {
    return this.groups.create(auth.center!, auth.userId, dto);
  }

  @Roles('OWNER', 'STAFF')
  @Patch(':id')
  update(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateGroupDto) {
    return this.groups.update(auth.center!, id, dto);
  }

  @Roles('OWNER', 'STAFF')
  @Post(':id/deactivate')
  @HttpCode(200)
  deactivate(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.groups.setActive(auth.center!, id, false);
  }

  @Roles('OWNER', 'STAFF')
  @Post(':id/activate')
  @HttpCode(200)
  activate(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.groups.setActive(auth.center!, id, true);
  }

  @Roles('OWNER', 'STAFF')
  @Post(':id/students')
  enroll(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: EnrollDto) {
    return this.groups.enroll(auth.center!, auth.userId, id, dto.studentId);
  }

  @Roles('OWNER', 'STAFF')
  @Delete(':id/students/:studentId')
  unenroll(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Param('studentId', ParseUUIDPipe) studentId: string) {
    return this.groups.unenroll(auth.center!, id, studentId);
  }
}
