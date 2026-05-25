import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';

import { UsersService } from '../users/users.service';
import { User } from '../users/entities/user.entity';
import { UserProfileDto } from '../users/dto/user-profile.dto';
import { AuthService } from './auth.service';
import { RefreshToken } from './entities/refresh-token.entity';

// ─── Helpers ────────────────────────────────────────────────────────────────

function buildUser(overrides: Partial<User> = {}): User {
  const user = new User();
  user.id = 'user-uuid-1';
  user.email = 'test@example.com';
  user.username = 'testuser';
  user.passwordHash = '$2b$10$hashedpassword';
  user.fullName = 'Test User';
  user.createdAt = new Date('2024-01-01');
  user.updatedAt = new Date('2024-01-01');
  user.refreshTokens = [];
  return Object.assign(user, overrides);
}

function buildProfile(user: User): UserProfileDto {
  const dto = new UserProfileDto();
  dto.id = user.id;
  dto.username = user.username;
  dto.email = user.email;
  dto.fullName = user.fullName;
  dto.createdAt = user.createdAt;
  dto.updatedAt = user.updatedAt;
  return dto;
}

function buildRefreshToken(overrides: Partial<RefreshToken> = {}): RefreshToken {
  const rt = new RefreshToken();
  rt.id = 'rt-uuid-1';
  rt.tokenHash = 'somehash';
  rt.userId = 'user-uuid-1';
  rt.expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  rt.revokedAt = null;
  rt.createdAt = new Date();
  return Object.assign(rt, overrides);
}

type MockRepository<T extends object> = Partial<Record<keyof Repository<T>, jest.Mock>> & {
  createQueryBuilder: jest.Mock;
};

function createMockRepository<T extends object>(): MockRepository<T> {
  const qb = {
    update: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    execute: jest.fn().mockResolvedValue(undefined),
  };
  return {
    findOne: jest.fn(),
    save: jest.fn(),
    create: jest.fn(),
    createQueryBuilder: jest.fn().mockReturnValue(qb),
  };
}

// ─── Tests ──────────────────────────────────────────────────────────────────

describe('AuthService', () => {
  let service: AuthService;
  let usersService: jest.Mocked<UsersService>;
  let jwtService: jest.Mocked<JwtService>;
  let refreshTokenRepository: MockRepository<RefreshToken>;

  beforeEach(async () => {
    refreshTokenRepository = createMockRepository<RefreshToken>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: getRepositoryToken(RefreshToken),
          useValue: refreshTokenRepository,
        },
        {
          provide: UsersService,
          useValue: {
            findByEmail: jest.fn(),
            findByUsername: jest.fn(),
            findById: jest.fn(),
            createUser: jest.fn(),
            getProfile: jest.fn(),
            updatePasswordHash: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: {
            signAsync: jest.fn(),
            verify: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: jest.fn((key: string) => {
              const config: Record<string, string> = {
                JWT_SECRET: 'test-secret',
                JWT_REFRESH_SECRET: 'test-refresh-secret',
              };
              return config[key];
            }),
            get: jest.fn((key: string, defaultValue: string) => {
              const config: Record<string, string> = {
                JWT_EXPIRES_IN: '15m',
                JWT_REFRESH_EXPIRES_IN: '7d',
              };
              return config[key] ?? defaultValue;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    usersService = module.get(UsersService);
    jwtService = module.get(JwtService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // ─── register ─────────────────────────────────────────────────────────────

  describe('register', () => {
    it('returns tokens and user profile on successful registration', async () => {
      const user = buildUser();
      const profile = buildProfile(user);

      usersService.findByEmail.mockResolvedValue(null);
      usersService.findByUsername.mockResolvedValue(null);
      usersService.createUser.mockResolvedValue(user);
      usersService.getProfile.mockResolvedValue(profile);
      jwtService.signAsync
        .mockResolvedValueOnce('access-token')
        .mockResolvedValueOnce('refresh-token');
      refreshTokenRepository.create!.mockReturnValue(buildRefreshToken());
      refreshTokenRepository.save!.mockResolvedValue(buildRefreshToken());

      const result = await service.register({
        email: 'test@example.com',
        username: 'testuser',
        password: 'password123',
      });

      expect(result.accessToken).toBe('access-token');
      expect(result.refreshToken).toBe('refresh-token');
      expect(result.user).toEqual(profile);
    });

    it('throws ConflictException when email is already registered', async () => {
      usersService.findByEmail.mockResolvedValue(buildUser());

      await expect(
        service.register({
          email: 'test@example.com',
          username: 'testuser',
          password: 'password123',
        }),
      ).rejects.toThrow(new ConflictException('El correo electrónico ya está registrado'));
    });

    it('throws ConflictException when username is already taken', async () => {
      usersService.findByEmail.mockResolvedValue(null);
      usersService.findByUsername.mockResolvedValue(buildUser());

      await expect(
        service.register({
          email: 'new@example.com',
          username: 'testuser',
          password: 'password123',
        }),
      ).rejects.toThrow(new ConflictException('El nombre de usuario ya está en uso'));
    });
  });

  // ─── login ────────────────────────────────────────────────────────────────

  describe('login', () => {
    it('returns tokens and user profile with valid credentials', async () => {
      const user = buildUser({ passwordHash: await bcrypt.hash('password123', 10) });
      const profile = buildProfile(user);

      usersService.findByEmail.mockResolvedValue(user);
      usersService.getProfile.mockResolvedValue(profile);
      jwtService.signAsync
        .mockResolvedValueOnce('access-token')
        .mockResolvedValueOnce('refresh-token');
      refreshTokenRepository.create!.mockReturnValue(buildRefreshToken());
      refreshTokenRepository.save!.mockResolvedValue(buildRefreshToken());

      const result = await service.login({
        email: 'test@example.com',
        password: 'password123',
      });

      expect(result.accessToken).toBe('access-token');
      expect(result.refreshToken).toBe('refresh-token');
      expect(result.user).toEqual(profile);
    });

    it('throws UnauthorizedException with generic message when email does not exist', async () => {
      usersService.findByEmail.mockResolvedValue(null);

      await expect(
        service.login({ email: 'nobody@example.com', password: 'password123' }),
      ).rejects.toThrow(new UnauthorizedException('Credenciales inválidas'));
    });

    it('throws UnauthorizedException with the same generic message when password is wrong', async () => {
      const user = buildUser({ passwordHash: await bcrypt.hash('correctpassword', 10) });
      usersService.findByEmail.mockResolvedValue(user);

      await expect(
        service.login({ email: 'test@example.com', password: 'wrongpassword' }),
      ).rejects.toThrow(new UnauthorizedException('Credenciales inválidas'));
    });
  });

  // ─── refresh ──────────────────────────────────────────────────────────────

  describe('refresh', () => {
    it('returns new tokens and revokes the previous refresh token', async () => {
      const storedToken = buildRefreshToken();

      jwtService.verify.mockReturnValue({ sub: 'user-uuid-1' });
      refreshTokenRepository.findOne!.mockResolvedValue(storedToken);
      refreshTokenRepository.save!.mockResolvedValue({ ...storedToken, revokedAt: new Date() });
      jwtService.signAsync
        .mockResolvedValueOnce('new-access-token')
        .mockResolvedValueOnce('new-refresh-token');
      refreshTokenRepository.create!.mockReturnValue(buildRefreshToken({ tokenHash: 'newhash' }));

      const result = await service.refresh({ refreshToken: 'valid-refresh-token' });

      expect(result.accessToken).toBe('new-access-token');
      expect(result.refreshToken).toBe('new-refresh-token');
      // The old token must have been saved with a revokedAt date
      expect(refreshTokenRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ revokedAt: expect.any(Date) }),
      );
    });

    it('throws UnauthorizedException when refresh token is expired', async () => {
      const expiredError = new Error('TokenExpiredError');
      expiredError.name = 'TokenExpiredError';
      jwtService.verify.mockImplementation(() => {
        throw expiredError;
      });

      await expect(
        service.refresh({ refreshToken: 'expired-token' }),
      ).rejects.toThrow(new UnauthorizedException('Sesión expirada, inicia sesión nuevamente'));
    });

    it('throws UnauthorizedException when refresh token is not found in DB', async () => {
      jwtService.verify.mockReturnValue({ sub: 'user-uuid-1' });
      refreshTokenRepository.findOne!.mockResolvedValue(null);

      await expect(
        service.refresh({ refreshToken: 'unknown-token' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  // ─── logout ───────────────────────────────────────────────────────────────

  describe('logout', () => {
    it('revokes all active refresh tokens for the user', async () => {
      await service.logout('user-uuid-1');

      expect(refreshTokenRepository.createQueryBuilder).toHaveBeenCalled();
    });
  });

  // ─── changePassword ───────────────────────────────────────────────────────

  describe('changePassword', () => {
    it('updates password hash and revokes all refresh tokens on success', async () => {
      const currentPassword = 'currentpass123';
      const user = buildUser({ passwordHash: await bcrypt.hash(currentPassword, 10) });

      usersService.findById.mockResolvedValue(user);
      usersService.updatePasswordHash.mockResolvedValue(undefined);

      await service.changePassword('user-uuid-1', {
        currentPassword,
        newPassword: 'newpassword456',
      });

      expect(usersService.updatePasswordHash).toHaveBeenCalledWith(
        'user-uuid-1',
        expect.any(String),
      );
      // logout (revoke all tokens) must have been called
      expect(refreshTokenRepository.createQueryBuilder).toHaveBeenCalled();
    });

    it('throws UnauthorizedException when current password is incorrect', async () => {
      const user = buildUser({ passwordHash: await bcrypt.hash('correctpassword', 10) });
      usersService.findById.mockResolvedValue(user);

      await expect(
        service.changePassword('user-uuid-1', {
          currentPassword: 'wrongpassword',
          newPassword: 'newpassword456',
        }),
      ).rejects.toThrow(new UnauthorizedException('Contraseña actual incorrecta'));
    });

    it('throws BadRequestException when new password is the same as current', async () => {
      const password = 'samepassword123';
      const user = buildUser({ passwordHash: await bcrypt.hash(password, 10) });
      usersService.findById.mockResolvedValue(user);

      await expect(
        service.changePassword('user-uuid-1', {
          currentPassword: password,
          newPassword: password,
        }),
      ).rejects.toThrow(
        new BadRequestException('La nueva contraseña debe ser diferente a la actual'),
      );
    });
  });
});
