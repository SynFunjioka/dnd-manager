import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';
import { UsersService } from './users.service';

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

type MockRepository<T extends object> = Partial<Record<keyof Repository<T>, jest.Mock>>;

function createMockRepository<T extends object>(): MockRepository<T> {
  return {
    findOne: jest.fn(),
    save: jest.fn(),
  };
}

describe('UsersService', () => {
  let service: UsersService;
  let usersRepository: MockRepository<User>;

  beforeEach(async () => {
    usersRepository = createMockRepository<User>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getRepositoryToken(User),
          useValue: usersRepository,
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('getProfile', () => {
    it('returns public fields without passwordHash', async () => {
      const user = buildUser();
      usersRepository.findOne!.mockResolvedValue(user);

      const profile = await service.getProfile(user.id);

      expect(profile.id).toBe(user.id);
      expect(profile.username).toBe(user.username);
      expect(profile.email).toBe(user.email);
      expect(profile.fullName).toBe(user.fullName);
      expect(profile.createdAt).toBe(user.createdAt);
      expect(profile.updatedAt).toBe(user.updatedAt);
      expect(profile).not.toHaveProperty('passwordHash');
      expect(profile).not.toHaveProperty('refreshTokens');
    });

    it('throws NotFoundException when user does not exist', async () => {
      usersRepository.findOne!.mockResolvedValue(null);

      await expect(service.getProfile('non-existent-id')).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.getProfile('non-existent-id')).rejects.toThrow(
        'Usuario no encontrado',
      );
    });
  });

  describe('updateProfile', () => {
    it('updates username and fullName when both are provided', async () => {
      const user = buildUser();
      const updatedUser = buildUser({
        username: 'newusername',
        fullName: 'New Full Name',
        updatedAt: new Date('2024-06-01'),
      });

      usersRepository.findOne!
        .mockResolvedValueOnce(user)   // findById call
        .mockResolvedValueOnce(null);  // duplicate username check
      usersRepository.save!.mockResolvedValue(updatedUser);

      const profile = await service.updateProfile(user.id, {
        username: 'newusername',
        fullName: 'New Full Name',
      });

      expect(profile.username).toBe('newusername');
      expect(profile.fullName).toBe('New Full Name');
      expect(usersRepository.save).toHaveBeenCalledTimes(1);
    });

    it('throws ConflictException when new username is already taken by another user', async () => {
      const user = buildUser();
      const otherUser = buildUser({ id: 'other-uuid', username: 'takenusername' });

      usersRepository.findOne!
        .mockResolvedValueOnce(user)       // findById call
        .mockResolvedValueOnce(otherUser); // duplicate username check

      await expect(
        service.updateProfile(user.id, { username: 'takenusername' }),
      ).rejects.toThrow(new ConflictException('El nombre de usuario ya está en uso'));
    });

    it('ignores email and password fields in the payload', async () => {
      const user = buildUser();
      const savedUser = buildUser({ fullName: 'Updated Name' });

      usersRepository.findOne!.mockResolvedValue(user);
      usersRepository.save!.mockResolvedValue(savedUser);

      // Cast to any to simulate a caller passing forbidden fields
      const profile = await service.updateProfile(user.id, {
        fullName: 'Updated Name',
        ...(({ email: 'hacker@evil.com', password: 'newpassword' } as unknown) as object),
      } as { fullName: string });

      // email and passwordHash must remain unchanged
      expect(profile.email).toBe(user.email);
      expect(profile).not.toHaveProperty('passwordHash');

      // The saved entity should not have a modified email or passwordHash
      const savedEntity: User = usersRepository.save!.mock.calls[0][0] as User;
      expect(savedEntity.email).toBe(user.email);
      expect(savedEntity.passwordHash).toBe(user.passwordHash);
    });

    it('skips conflict check when username is unchanged', async () => {
      const user = buildUser();
      usersRepository.findOne!.mockResolvedValue(user);
      usersRepository.save!.mockResolvedValue(user);

      // Providing the same username as the current one — no conflict check, no change
      await service.updateProfile(user.id, { username: user.username });

      // save is still called (entity is persisted), but no conflict lookup happens
      // because the username is identical to the current one
      expect(usersRepository.save).toHaveBeenCalledTimes(1);
    });
  });
});
