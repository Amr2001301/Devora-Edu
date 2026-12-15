import { Controller, Get } from '@nestjs/common';
import { CurrentAuth, Roles } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/auth-context';
import { CentersService } from './centers.service';

@Controller('center')
export class CentersController {
  constructor(private readonly centers: CentersService) {}

  @Roles('OWNER', 'TEACHER', 'STAFF', 'ACCOUNTANT', 'STUDENT', 'PARENT')
  @Get()
  current(@CurrentAuth() auth: AuthContext) {
    return this.centers.current(auth.center!);
  }
}
