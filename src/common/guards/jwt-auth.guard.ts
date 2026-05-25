import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser = unknown>(err: Error | null, user: TUser, info: Error | null): TUser {
    const isExpired =
      err?.name === 'TokenExpiredError' || info?.name === 'TokenExpiredError';

    const isInvalidSignature =
      err?.name === 'JsonWebTokenError' || info?.name === 'JsonWebTokenError';

    if (isExpired) {
      throw new UnauthorizedException('Token de acceso expirado');
    }

    if (isInvalidSignature) {
      throw new UnauthorizedException('Token de acceso inválido');
    }

    if (!user) {
      throw new UnauthorizedException('Token de acceso requerido');
    }

    return user;
  }
}
