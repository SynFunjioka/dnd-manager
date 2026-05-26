import { createHash } from 'crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { IsNull, Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';

import { TokenBlacklistService } from '../../redis/token-blacklist.service';
import { UsersService } from '../users/users.service';
import { AuthResponseDto } from './dto/auth-response.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { TokensDto } from './dto/tokens.dto';
import { RefreshToken } from './entities/refresh-token.entity';

const INVALID_CREDENTIALS_MSG = 'Credenciales inválidas';
const BCRYPT_SALT_ROUNDS = 10;

interface AccessTokenPayload {
  sub: string;
  jti: string;
  exp: number;
}

@Injectable()
export class AuthService {
  private readonly jwtSecret: string;
  private readonly jwtRefreshSecret: string;
  private readonly jwtExpiresIn: string;
  private readonly jwtRefreshExpiresIn: string;

  constructor(
    @InjectRepository(RefreshToken)
    private readonly refreshTokenRepository: Repository<RefreshToken>,
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly tokenBlacklist: TokenBlacklistService,
    configService: ConfigService,
  ) {
    this.jwtSecret = configService.getOrThrow<string>('JWT_SECRET');
    this.jwtRefreshSecret = configService.getOrThrow<string>('JWT_REFRESH_SECRET');
    this.jwtExpiresIn = configService.get<string>('JWT_EXPIRES_IN', '15m');
    this.jwtRefreshExpiresIn = configService.get<string>('JWT_REFRESH_EXPIRES_IN', '7d');
  }

  async register(dto: RegisterDto): Promise<AuthResponseDto> {
    const existingByEmail = await this.usersService.findByEmail(dto.email);
    if (existingByEmail) {
      throw new ConflictException('El correo electrónico ya está registrado');
    }

    const existingByUsername = await this.usersService.findByUsername(dto.username);
    if (existingByUsername) {
      throw new ConflictException('El nombre de usuario ya está en uso');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS);

    const savedUser = await this.usersService.createUser({
      email: dto.email,
      username: dto.username,
      passwordHash,
    });

    const tokens = await this.signTokens(savedUser.id);
    await this.storeRefreshToken(savedUser.id, tokens.refreshToken);

    const profile = await this.usersService.getProfile(savedUser.id);

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: profile,
    };
  }

  async login(dto: LoginDto): Promise<AuthResponseDto> {
    const user = await this.usersService.findByEmail(dto.email);

    // Use the same error message for both missing user and wrong password
    // to prevent user enumeration (Req 2.4)
    if (!user) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MSG);
    }

    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MSG);
    }

    const tokens = await this.signTokens(user.id);
    await this.storeRefreshToken(user.id, tokens.refreshToken);

    const profile = await this.usersService.getProfile(user.id);

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: profile,
    };
  }

  async refresh(dto: RefreshTokenDto): Promise<TokensDto> {
    let payload: { sub: string };
    try {
      payload = this.jwtService.verify<{ sub: string }>(dto.refreshToken, {
        secret: this.jwtRefreshSecret,
      });
    } catch (error) {
      const isExpired =
        error instanceof Error && error.name === 'TokenExpiredError';
      if (isExpired) {
        throw new UnauthorizedException('Sesión expirada, inicia sesión nuevamente');
      }
      throw new UnauthorizedException('Token de refresco inválido');
    }

    const tokenHash = this.hashToken(dto.refreshToken);

    const storedToken = await this.refreshTokenRepository.findOne({
      where: {
        tokenHash,
        userId: payload.sub,
        revokedAt: IsNull(),
      },
    });

    if (!storedToken) {
      throw new UnauthorizedException('Token de refresco inválido');
    }

    if (storedToken.expiresAt < new Date()) {
      throw new UnauthorizedException('Sesión expirada, inicia sesión nuevamente');
    }

    // Revoke the old token before issuing new ones (token rotation)
    storedToken.revokedAt = new Date();
    await this.refreshTokenRepository.save(storedToken);

    const tokens = await this.signTokens(payload.sub);
    await this.storeRefreshToken(payload.sub, tokens.refreshToken);

    return tokens;
  }

  async logout(userId: string, accessToken?: string): Promise<void> {
    // Blacklist the current access token so it cannot be reused until it expires
    if (accessToken) {
      await this.blacklistAccessToken(accessToken);
    }

    await this.refreshTokenRepository
      .createQueryBuilder()
      .update(RefreshToken)
      .set({ revokedAt: new Date() })
      .where('user_id = :userId AND revoked_at IS NULL', { userId })
      .execute();
  }

  async changePassword(userId: string, dto: ChangePasswordDto, accessToken?: string): Promise<void> {
    const user = await this.usersService.findById(userId);

    const currentPasswordValid = await bcrypt.compare(
      dto.currentPassword,
      user.passwordHash,
    );
    if (!currentPasswordValid) {
      throw new UnauthorizedException('Contraseña actual incorrecta');
    }

    // Check after verifying current password to avoid leaking validity via error type
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'La nueva contraseña debe ser diferente a la actual',
      );
    }

    const newPasswordHash = await bcrypt.hash(dto.newPassword, BCRYPT_SALT_ROUNDS);
    await this.usersService.updatePasswordHash(userId, newPasswordHash);

    // Revoke all active refresh tokens and blacklist the current access token
    await this.logout(userId, accessToken);
  }

  private async blacklistAccessToken(accessToken: string): Promise<void> {
    try {
      const payload = this.jwtService.decode<AccessTokenPayload>(accessToken);
      if (!payload?.jti || !payload?.exp) return;

      const ttlSeconds = payload.exp - Math.floor(Date.now() / 1000);
      await this.tokenBlacklist.blacklist(payload.jti, ttlSeconds);
    } catch {
      // If decoding fails, the token is already invalid — nothing to blacklist
    }
  }

  private async signTokens(userId: string): Promise<TokensDto> {
    const jti = uuidv4();

    const accessOptions: JwtSignOptions = {
      secret: this.jwtSecret,
      expiresIn: this.jwtExpiresIn as JwtSignOptions['expiresIn'],
      jwtid: jti,
    };
    const refreshOptions: JwtSignOptions = {
      secret: this.jwtRefreshSecret,
      expiresIn: this.jwtRefreshExpiresIn as JwtSignOptions['expiresIn'],
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync({ sub: userId }, accessOptions),
      this.jwtService.signAsync({ sub: userId }, refreshOptions),
    ]);

    return { accessToken, refreshToken };
  }

  private async storeRefreshToken(userId: string, refreshToken: string): Promise<void> {
    const tokenHash = this.hashToken(refreshToken);
    const expiresAt = this.parseExpiresIn(this.jwtRefreshExpiresIn);

    const entity = this.refreshTokenRepository.create({
      tokenHash,
      userId,
      expiresAt,
      revokedAt: null,
    });

    await this.refreshTokenRepository.save(entity);
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  /**
   * Parses a JWT-style duration string (e.g. "15m", "7d") into an expiry Date.
   * Supports: s (seconds), m (minutes), h (hours), d (days).
   */
  private parseExpiresIn(expiresIn: string): Date {
    const now = new Date();
    const match = /^(\d+)([smhd])$/.exec(expiresIn);

    if (!match) {
      // Fallback to 7 days if format is unrecognized
      now.setDate(now.getDate() + 7);
      return now;
    }

    const value = parseInt(match[1], 10);
    const unit = match[2];

    switch (unit) {
      case 's':
        now.setSeconds(now.getSeconds() + value);
        break;
      case 'm':
        now.setMinutes(now.getMinutes() + value);
        break;
      case 'h':
        now.setHours(now.getHours() + value);
        break;
      case 'd':
        now.setDate(now.getDate() + value);
        break;
    }

    return now;
  }
}
