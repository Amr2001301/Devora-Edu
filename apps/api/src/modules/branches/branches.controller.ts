import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { CurrentAuth, Roles } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/auth-context';
import { BranchesService } from './branches.service';
import { CreateBranchDto, UpdateBranchDto } from './branches.dto';

@Controller('branches')
export class BranchesController {
  constructor(private readonly branches: BranchesService) {}

  @Roles('OWNER', 'STAFF')
  @Get()
  list(@CurrentAuth() auth: AuthContext) {
    return this.branches.list(auth.center!);
  }

  @Roles('OWNER')
  @Post()
  create(@CurrentAuth() auth: AuthContext, @Body() dto: CreateBranchDto) {
    return this.branches.create(auth.center!, dto);
  }

  @Roles('OWNER')
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBranchDto) {
    return this.branches.update(id, dto);
  }

  @Roles('OWNER')
  @Post(':id/deactivate')
  @HttpCode(200)
  deactivate(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.branches.setActive(auth.center!, id, false);
  }

  @Roles('OWNER')
  @Post(':id/activate')
  @HttpCode(200)
  activate(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.branches.setActive(auth.center!, id, true);
  }
}
