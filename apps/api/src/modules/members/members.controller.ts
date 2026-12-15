import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentAuth, Roles } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/auth-context';
import { MembersService } from './members.service';
import { CreateMemberDto } from './members.dto';

@Controller('members')
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @Roles('OWNER', 'STAFF')
  @Get()
  list() {
    return this.members.list();
  }

  @Roles('OWNER')
  @Post()
  create(@CurrentAuth() auth: AuthContext, @Body() dto: CreateMemberDto) {
    return this.members.create(auth.center!, dto);
  }

  @Roles('OWNER')
  @Post(':id/deactivate')
  @HttpCode(200)
  deactivate(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.members.setActive(auth.center!, auth.userId, id, false);
  }

  @Roles('OWNER')
  @Post(':id/activate')
  @HttpCode(200)
  activate(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.members.setActive(auth.center!, auth.userId, id, true);
  }
}
