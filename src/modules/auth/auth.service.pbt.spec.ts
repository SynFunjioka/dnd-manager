/**
 * Property-Based Tests for AuthService
 * Feature: user-authentication
 *
 * Covers: P1, P2, P5, P6, P7, P8, P13
 * Library: fast-check
 */

import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import * as fc from 'fast-check';

import { UsersService } from '../users/users.service';
import { User } from '../users/entities/user.entity';
import { UserProfileDto } from '../users/dto/user-profile.dto';
import { AuthService } from './auth.service';
import { RefreshToken } from './entities/refresh-token.entity';

// PBT tests involve bcrypt hashing across many runs — allow extra time
jest.setTimeout(60_000);

// ─── Helpers ────────────────────────────────────────────────────────────────

function buildUser(overrides: Partial<User> = {}): User {
  const user = new User();
  user.id = 'user-uuid-1';
  user.email = 'test@example.com';
  user.username = 'testuser';
  user.passwordHash = '$2b$10$placeholder';
  user.fullName = null;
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

// ─── Generators ─────────────────────────────────────────────────────────────

/** Valid password: at least 8 printable ASCII characters */
const validPasswordArb = fc.string({ minLength: 8, maxLength: 64 }).filter(
  (s) => s.trim().length >= 8,
);

/** Valid username: 3-30 alphanumeric characters */
const validUsernameArb = fc
  .stringMatching(/^[a-zA-Z0-9_]{3,30}$/)
  .filter((s) => s.length >= 3 && s.length <= 30);

/** Valid email address */
const validEmailArb = fc.emailAddress();

// ─── Test Setup ─────────────────────────────────────────────────────────────

function createMockRefreshTokenRepository() {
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

async function buildTestModule(
  usersServiceMock: Partial<jest.Mocked<UsersService>>,
  jwtServiceMock: Partial<jest.Mocked<JwtService>>,
  refreshTokenRepoMock: ReturnType<typeof createMockRefreshTokenRepository>,
): Promise<AuthService> {
  const module: TestingModule = await Test.createTestingModule({
    providers: [
      AuthService,
      {
        provide: getRepositoryToken(RefreshToken),
        useValue: refreshTokenRepoMock,
      },
      {
        provide: UsersService,
        useValue: usersServiceMock,
      },
      {
        provide: JwtService,
        useValue: jwtServiceMock,
      },
      {
        provide: ConfigService,
        useValue: {
          getOrThrow: (key: string) => {
            const config: Record<string, string> = {
              JWT_SECRET: 'test-secret',
              JWT_REFRESH_SECRET: 'test-refresh-secret',
            };
            return config[key];
          },
          get: (key: string, defaultValue: string) => {
            const config: Record<string, string> = {
              JWT_EXPIRES_IN: '15m',
              JWT_REFRESH_EXPIRES_IN: '7d',
            };
            return config[key] ?? defaultValue;
          },
        },
      },
    ],
  }).compile();

  return module.get<AuthService>(AuthService);
}

// ─── Property Tests ──────────────────────────────────────────────────────────

describe('AuthService — Property-Based Tests', () => {
  /**
   * Property 1: Registro con datos válidos siempre hashea la contraseña
   * Validates: Requirements 1.1, 1.7
   */
  describe('P1: Registration always hashes the password', () => {
    it('stores a bcrypt hash that verifies against the original password, never the plaintext', async () => {
      await fc.assert(
        fc.asyncProperty(
          validEmailArb,
          validUsernameArb,
          validPasswordArb,
          async (email, username, password) => {
            const refreshTokenRepo = createMockRefreshTokenRepository();
            let capturedHash: string | undefined;

            const usersServiceMock = {
              findByEmail: jest.fn().mockResolvedValue(null),
              findByUsername: jest.fn().mockResolvedValue(null),
              createUser: jest.fn().mockImplementation(async (data: { passwordHash: string }) => {
                capturedHash = data.passwordHash;
                return buildUser({ email, username, passwordHash: data.passwordHash });
              }),
              getProfile: jest.fn().mockImplementation(async (id: string) =>
                buildProfile(buildUser({ id, email, username })),
              ),
            };

            const jwtServiceMock = {
              signAsync: jest.fn().mockResolvedValue('token'),
            };

            refreshTokenRepo.create.mockReturnValue(buildRefreshToken());
            refreshTokenRepo.save.mockResolvedValue(buildRefreshToken());

            const service = await buildTestModule(
              usersServiceMock as unknown as jest.Mocked<UsersService>,
              jwtServiceMock as unknown as jest.Mocked<JwtService>,
              refreshTokenRepo,
            );

            await service.register({ email, username, password });

            // The hash must have been captured
            expect(capturedHash).toBeDefined();
            // It must NOT be the plaintext password
            expect(capturedHash).not.toBe(password);
            // It must be a valid bcrypt hash that verifies correctly
            const isValid = await bcrypt.compare(password, capturedHash!);
            expect(isValid).toBe(true);
          },
        ),
        { numRuns: 20 },
      );
    });
  });

  /**
   * Property 2: El registro exitoso siempre retorna tokens y datos públicos del usuario
   * Validates: Requirements 1.2, 6.2
   */
  describe('P2: Successful registration always returns tokens and public user data', () => {
    it('response contains accessToken, refreshToken, and user without passwordHash', async () => {
      await fc.assert(
        fc.asyncProperty(
          validEmailArb,
          validUsernameArb,
          validPasswordArb,
          async (email, username, password) => {
            const refreshTokenRepo = createMockRefreshTokenRepository();
            const user = buildUser({ email, username });
            const profile = buildProfile(user);

            const usersServiceMock = {
              findByEmail: jest.fn().mockResolvedValue(null),
              findByUsername: jest.fn().mockResolvedValue(null),
              createUser: jest.fn().mockResolvedValue(user),
              getProfile: jest.fn().mockResolvedValue(profile),
            };

            const jwtServiceMock = {
              signAsync: jest.fn()
                .mockResolvedValueOnce('access-token')
                .mockResolvedValueOnce('refresh-token'),
            };

            refreshTokenRepo.create.mockReturnValue(buildRefreshToken());
            refreshTokenRepo.save.mockResolvedValue(buildRefreshToken());

            const service = await buildTestModule(
              usersServiceMock as unknown as jest.Mocked<UsersService>,
              jwtServiceMock as unknown as jest.Mocked<JwtService>,
              refreshTokenRepo,
            );

            const result = await service.register({ email, username, password });

            // Must have both tokens
            expect(typeof result.accessToken).toBe('string');
            expect(result.accessToken.length).toBeGreaterThan(0);
            expect(typeof result.refreshToken).toBe('string');
            expect(result.refreshToken.length).toBeGreaterThan(0);

            // Must have user with public fields
            expect(result.user).toBeDefined();
            expect(result.user.id).toBeDefined();
            expect(result.user.username).toBe(username);
            expect(result.user.email).toBe(email);
            expect(result.user.createdAt).toBeDefined();
            expect(result.user.updatedAt).toBeDefined();

            // Must NOT expose sensitive fields
            expect(result.user).not.toHaveProperty('passwordHash');
            expect(result.user).not.toHaveProperty('refreshTokens');
          },
        ),
        { numRuns: 20 },
      );
    });
  });

  /**
   * Property 5: Las credenciales inválidas siempre retornan el mismo mensaje de error
   * Validates: Requirements 2.2, 2.3, 2.4
   */
  describe('P5: Invalid credentials always return the same error message', () => {
    it('unknown email and wrong password both throw UnauthorizedException with identical message', async () => {
      await fc.assert(
        fc.asyncProperty(
          validEmailArb,
          validPasswordArb,
          validPasswordArb,
          async (email, correctPassword, wrongPassword) => {
            fc.pre(correctPassword !== wrongPassword);

            const refreshTokenRepo = createMockRefreshTokenRepository();
            // Use cost factor 1 to keep bcrypt fast in tests
            const passwordHash = await bcrypt.hash(correctPassword, 1);
            const existingUser = buildUser({ email, passwordHash });

            // Case A: email does not exist
            const usersServiceNoUser = {
              findByEmail: jest.fn().mockResolvedValue(null),
            };

            const serviceA = await buildTestModule(
              usersServiceNoUser as unknown as jest.Mocked<UsersService>,
              {} as jest.Mocked<JwtService>,
              refreshTokenRepo,
            );

            let errorA: UnauthorizedException | undefined;
            try {
              await serviceA.login({ email: 'nobody@example.com', password: wrongPassword });
            } catch (e) {
              errorA = e as UnauthorizedException;
            }

            // Case B: email exists but password is wrong
            const usersServiceWrongPw = {
              findByEmail: jest.fn().mockResolvedValue(existingUser),
            };

            const serviceB = await buildTestModule(
              usersServiceWrongPw as unknown as jest.Mocked<UsersService>,
              {} as jest.Mocked<JwtService>,
              refreshTokenRepo,
            );

            let errorB: UnauthorizedException | undefined;
            try {
              await serviceB.login({ email, password: wrongPassword });
            } catch (e) {
              errorB = e as UnauthorizedException;
            }

            // Both must throw UnauthorizedException
            expect(errorA).toBeInstanceOf(UnauthorizedException);
            expect(errorB).toBeInstanceOf(UnauthorizedException);

            // Both must have the exact same message
            expect(errorA!.message).toBe('Credenciales inválidas');
            expect(errorB!.message).toBe('Credenciales inválidas');
            expect(errorA!.message).toBe(errorB!.message);
          },
        ),
        { numRuns: 20 },
      );
    });
  });

  /**
   * Property 6: El login con credenciales válidas siempre retorna tokens y datos del usuario
   * Validates: Requirements 2.1
   */
  describe('P6: Login with valid credentials always returns tokens and user data', () => {
    it('returns accessToken, refreshToken, and user profile for any valid user', async () => {
      await fc.assert(
        fc.asyncProperty(
          validEmailArb,
          validUsernameArb,
          validPasswordArb,
          async (email, username, password) => {
            const refreshTokenRepo = createMockRefreshTokenRepository();
            // Use cost factor 1 to keep bcrypt fast in tests
            const passwordHash = await bcrypt.hash(password, 1);
            const user = buildUser({ email, username, passwordHash });
            const profile = buildProfile(user);

            const usersServiceMock = {
              findByEmail: jest.fn().mockResolvedValue(user),
              getProfile: jest.fn().mockResolvedValue(profile),
            };

            const jwtServiceMock = {
              signAsync: jest.fn()
                .mockResolvedValueOnce('access-token')
                .mockResolvedValueOnce('refresh-token'),
            };

            refreshTokenRepo.create.mockReturnValue(buildRefreshToken());
            refreshTokenRepo.save.mockResolvedValue(buildRefreshToken());

            const service = await buildTestModule(
              usersServiceMock as unknown as jest.Mocked<UsersService>,
              jwtServiceMock as unknown as jest.Mocked<JwtService>,
              refreshTokenRepo,
            );

            const result = await service.login({ email, password });

            expect(typeof result.accessToken).toBe('string');
            expect(result.accessToken.length).toBeGreaterThan(0);
            expect(typeof result.refreshToken).toBe('string');
            expect(result.refreshToken.length).toBeGreaterThan(0);
            expect(result.user).toBeDefined();
            expect(result.user.email).toBe(email);
            expect(result.user).not.toHaveProperty('passwordHash');
          },
        ),
        { numRuns: 20 },
      );
    });
  });

  /**
   * Property 7: El refresh token anterior queda invalidado tras la rotación
   * Validates: Requirements 3.1, 3.4
   */
  describe('P7: Previous refresh token is invalidated after rotation', () => {
    it('old token is revoked and new token is different after a successful refresh', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.uuid(),
          async (userId) => {
            const refreshTokenRepo = createMockRefreshTokenRepository();
            const oldToken = buildRefreshToken({ userId });
            const savedTokens: RefreshToken[] = [];

            refreshTokenRepo.findOne.mockResolvedValue(oldToken);
            refreshTokenRepo.save.mockImplementation(async (entity: RefreshToken) => {
              savedTokens.push({ ...entity });
              return entity;
            });
            refreshTokenRepo.create.mockReturnValue(buildRefreshToken({ tokenHash: 'newhash' }));

            const jwtServiceMock = {
              verify: jest.fn().mockReturnValue({ sub: userId }),
              signAsync: jest.fn()
                .mockResolvedValueOnce('new-access-token')
                .mockResolvedValueOnce('new-refresh-token'),
            };

            const service = await buildTestModule(
              {} as jest.Mocked<UsersService>,
              jwtServiceMock as unknown as jest.Mocked<JwtService>,
              refreshTokenRepo,
            );

            const result = await service.refresh({ refreshToken: 'old-refresh-token' });

            // The first save call must be the revocation of the old token
            expect(savedTokens.length).toBeGreaterThanOrEqual(1);
            const revokedToken = savedTokens[0];
            expect(revokedToken.revokedAt).toBeInstanceOf(Date);

            // New tokens must be returned
            expect(result.accessToken).toBe('new-access-token');
            expect(result.refreshToken).toBe('new-refresh-token');

            // New refresh token must differ from the old one
            expect(result.refreshToken).not.toBe('old-refresh-token');
          },
        ),
        { numRuns: 20 },
      );
    });
  });

  /**
   * Property 8: El logout invalida el refresh token de la sesión activa
   * Validates: Requirements 4.1
   */
  describe('P8: Logout invalidates the active session refresh token', () => {
    it('logout triggers revocation of all active tokens for any userId', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.uuid(),
          async (userId) => {
            const refreshTokenRepo = createMockRefreshTokenRepository();

            const service = await buildTestModule(
              {} as jest.Mocked<UsersService>,
              {} as jest.Mocked<JwtService>,
              refreshTokenRepo,
            );

            await service.logout(userId);

            // createQueryBuilder must have been called to perform the bulk revocation
            expect(refreshTokenRepo.createQueryBuilder).toHaveBeenCalled();
            const qb = refreshTokenRepo.createQueryBuilder.mock.results[0].value as {
              update: jest.Mock;
              set: jest.Mock;
              where: jest.Mock;
              execute: jest.Mock;
            };
            expect(qb.update).toHaveBeenCalled();
            expect(qb.set).toHaveBeenCalledWith(expect.objectContaining({ revokedAt: expect.any(Date) }));
            expect(qb.where).toHaveBeenCalledWith(
              expect.stringContaining('user_id'),
              expect.objectContaining({ userId }),
            );
            expect(qb.execute).toHaveBeenCalled();
          },
        ),
        { numRuns: 20 },
      );
    });
  });

  /**
   * Property 13: El cambio de contraseña exitoso invalida todos los refresh tokens activos
   * Validates: Requirements 8.1, 8.2
   */
  describe('P13: Successful password change invalidates all active refresh tokens', () => {
    it('all active refresh tokens are revoked after a successful password change', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.uuid(),
          validPasswordArb,
          validPasswordArb,
          async (userId, currentPassword, newPassword) => {
            fc.pre(currentPassword !== newPassword);

            const refreshTokenRepo = createMockRefreshTokenRepository();
            // Use cost factor 1 to keep bcrypt fast in tests
            const passwordHash = await bcrypt.hash(currentPassword, 1);
            const user = buildUser({ id: userId, passwordHash });

            const usersServiceMock = {
              findById: jest.fn().mockResolvedValue(user),
              updatePasswordHash: jest.fn().mockResolvedValue(undefined),
            };

            const service = await buildTestModule(
              usersServiceMock as unknown as jest.Mocked<UsersService>,
              {} as jest.Mocked<JwtService>,
              refreshTokenRepo,
            );

            await service.changePassword(userId, {
              currentPassword,
              newPassword,
            });

            // Password hash must have been updated
            expect(usersServiceMock.updatePasswordHash).toHaveBeenCalledWith(
              userId,
              expect.any(String),
            );

            // All active tokens must have been revoked via createQueryBuilder
            expect(refreshTokenRepo.createQueryBuilder).toHaveBeenCalled();
            const qb = refreshTokenRepo.createQueryBuilder.mock.results[0].value as {
              update: jest.Mock;
              set: jest.Mock;
              where: jest.Mock;
              execute: jest.Mock;
            };
            expect(qb.execute).toHaveBeenCalled();
          },
        ),
        { numRuns: 20 },
      );
    });
  });
});
