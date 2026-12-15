import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import { loadEnv } from '../../config/env';

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  typ: 'access';
}

export interface ChallengeTokenPayload {
  sub: string;
  typ: '2fa-challenge';
}

const CHALLENGE_TTL_SECONDS = 300;

/** Signs/verifies JWTs and creates opaque refresh tokens (only their SHA-256 is stored). */
@Injectable()
export class TokenService {
  constructor(private readonly jwt: JwtService) {}

  signAccess(userId: string, sessionId: string): string {
    const payload: AccessTokenPayload = { sub: userId, sid: sessionId, typ: 'access' };
    return this.jwt.sign(payload, { expiresIn: loadEnv().JWT_ACCESS_TTL_SECONDS });
  }

  signChallenge(userId: string): string {
    const payload: ChallengeTokenPayload = { sub: userId, typ: '2fa-challenge' };
    return this.jwt.sign(payload, { expiresIn: CHALLENGE_TTL_SECONDS });
  }

  verifyAccess(token: string): AccessTokenPayload | null {
    const p = this.verify<AccessTokenPayload>(token);
    return p?.typ === 'access' && p.sub && p.sid ? p : null;
  }

  verifyChallenge(token: string): ChallengeTokenPayload | null {
    const p = this.verify<ChallengeTokenPayload>(token);
    return p?.typ === '2fa-challenge' && p.sub ? p : null;
  }

  newRefreshToken(): { token: string; hash: string } {
    const token = randomBytes(32).toString('base64url');
    return { token, hash: TokenService.hash(token) };
  }

  static hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private verify<T extends object>(token: string): T | null {
    try {
      return this.jwt.verify<T>(token, { algorithms: ['HS256'] });
    } catch {
      return null;
    }
  }
}
