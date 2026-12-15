import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { PlatformAdmin } from '../../common/auth/decorators';
import { PlatformService } from './platform.service';
import { CreateCenterDto } from './platform.dto';

@PlatformAdmin()
@Controller('platform')
export class PlatformController {
  constructor(private readonly platform: PlatformService) {}

  @Post('centers')
  createCenter(@Body() dto: CreateCenterDto) {
    return this.platform.createCenter(dto);
  }

  @Post('centers/:id/suspend')
  @HttpCode(200)
  suspendCenter(@Param('id', ParseUUIDPipe) id: string) {
    return this.platform.setCenterActive(id, false);
  }

  @Post('centers/:id/reactivate')
  @HttpCode(200)
  reactivateCenter(@Param('id', ParseUUIDPipe) id: string) {
    return this.platform.setCenterActive(id, true);
  }

  @Post('users/:id/disable')
  @HttpCode(200)
  disableUser(@Param('id', ParseUUIDPipe) id: string) {
    return this.platform.setUserActive(id, false);
  }

  @Post('users/:id/enable')
  @HttpCode(200)
  enableUser(@Param('id', ParseUUIDPipe) id: string) {
    return this.platform.setUserActive(id, true);
  }
}
