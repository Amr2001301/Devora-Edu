import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentAuth, Roles } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/auth-context';
import { RoomsService } from './rooms.service';
import { CreateRoomDto, ListRoomsQuery, UpdateRoomDto } from './rooms.dto';

@Controller('rooms')
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  // Teachers read rooms for the weekly schedule; only the owner and staff manage them.
  @Roles('OWNER', 'STAFF', 'TEACHER')
  @Get()
  list(@CurrentAuth() auth: AuthContext, @Query() query: ListRoomsQuery) {
    return this.rooms.list(auth.center!, query.branchId);
  }

  @Roles('OWNER', 'STAFF')
  @Post()
  create(@CurrentAuth() auth: AuthContext, @Body() dto: CreateRoomDto) {
    return this.rooms.create(auth.center!, dto);
  }

  @Roles('OWNER', 'STAFF')
  @Patch(':id')
  update(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRoomDto) {
    return this.rooms.update(auth.center!, id, dto);
  }

  @Roles('OWNER', 'STAFF')
  @Post(':id/deactivate')
  @HttpCode(200)
  deactivate(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.rooms.setActive(auth.center!, id, false);
  }

  @Roles('OWNER', 'STAFF')
  @Post(':id/activate')
  @HttpCode(200)
  activate(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.rooms.setActive(auth.center!, id, true);
  }
}
