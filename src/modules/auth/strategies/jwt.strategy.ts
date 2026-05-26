import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { Request } from 'express';
import { TokenBlacklistService } from '../../../redis/token-blacklist.service';
import { UsersService } from '../../users/users.service';

interface JwtPayload {
  sub: string;
  jti?: string;
}

interface AuthenticatedUser {
  id: string;
  email: string;
  username: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly configService: ConfigService,
    private readonly usersService: UsersService,
    private readonly tokenBlacklist: TokenBlacklistService,
  ) {
    const extractAccessToken = (req: Request): string | null => {
      const authHeader = req.headers?.authorization?.trim();
      if (!authHeader) return null;

      // Swagger users often paste "Bearer <token>" in the authorize modal,
      // which would otherwise become "Bearer Bearer <token>" at runtime.
      let token = authHeader;
      while (/^bearer\s+/i.test(token)) {
        token = token.replace(/^bearer\s+/i, '').trim();
      }

      return token || null;
    };

    super({
      jwtFromRequest: ExtractJwt.fromExtractors([extractAccessToken]),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    // Reject tokens that have been explicitly blacklisted (e.g. after logout)
    if (payload.jti && (await this.tokenBlacklist.isBlacklisted(payload.jti))) {
      throw new UnauthorizedException('Token de acceso revocado');
    }

    // Confirms the user still exists in DB; throws NotFoundException if not
    const user = await this.usersService.findById(payload.sub);

    return {
      id: user.id,
      email: user.email,
      username: user.username,
    };
  }
}
