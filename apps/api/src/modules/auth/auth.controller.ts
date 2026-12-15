import { Body, Controller, Get, HttpCode, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { AllowIncomplete, Authenticated, CurrentAuth, Public } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/auth-context';
import { AUTH_THROTTLE } from '../../common/throttle';
import { AuthService } from './auth.service';
import { ChangePasswordDto, EnableTwoFactorDto, LoginDto, RefreshDto, VerifyTwoFactorDto } from './auth.dto';

const meta = (req: Request) => ({ ip: req.ip, userAgent: req.headers['user-agent'] });

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.auth.login(dto.identifier, dto.password, meta(req));
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post('2fa/verify')
  @HttpCode(200)
  verifyTwoFactor(@Body() dto: VerifyTwoFactorDto, @Req() req: Request) {
    return this.auth.verifyTwoFactor(dto.challengeToken, dto.code, meta(req));
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @Authenticated()
  @AllowIncomplete()
  @Post('logout')
  @HttpCode(204)
  async logout(@CurrentAuth() auth: AuthContext): Promise<void> {
    await this.auth.logout(auth.sessionId);
  }

  @Authenticated()
  @AllowIncomplete()
  @Get('me')
  me(@CurrentAuth() auth: AuthContext) {
    return this.auth.me(auth.userId);
  }

  @Authenticated()
  @AllowIncomplete()
  @Throttle(AUTH_THROTTLE)
  @Post('change-password')
  @HttpCode(204)
  async changePassword(@CurrentAuth() auth: AuthContext, @Body() dto: ChangePasswordDto): Promise<void> {
    await this.auth.changePassword(auth.userId, auth.sessionId, dto.currentPassword, dto.newPassword);
  }

  @Authenticated()
  @AllowIncomplete()
  @Throttle(AUTH_THROTTLE)
  @Post('2fa/setup')
  @HttpCode(200)
  setupTwoFactor(@CurrentAuth() auth: AuthContext) {
    return this.auth.setupTwoFactor(auth.userId);
  }

  @Authenticated()
  @AllowIncomplete()
  @Throttle(AUTH_THROTTLE)
  @Post('2fa/enable')
  @HttpCode(204)
  async enableTwoFactor(@CurrentAuth() auth: AuthContext, @Body() dto: EnableTwoFactorDto): Promise<void> {
    await this.auth.enableTwoFactor(auth.userId, auth.sessionId, dto.code);
  }
}
