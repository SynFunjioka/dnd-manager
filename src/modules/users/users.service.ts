import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { User } from './entities/user.entity';
import { UserProfileDto } from './dto/user-profile.dto';

interface UpdateProfileData {
  username?: string;
  fullName?: string;
}

interface CreateUserData {
  email: string;
  username: string;
  passwordHash: string;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  async findById(id: string): Promise<User> {
    const user = await this.usersRepository.findOne({ where: { id } });

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    return user;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { email } });
  }

  async findByUsername(username: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { username } });
  }

  async createUser(data: CreateUserData): Promise<User> {
    const user = this.usersRepository.create(data);
    return this.usersRepository.save(user);
  }

  async updatePasswordHash(userId: string, passwordHash: string): Promise<void> {
    const user = await this.findById(userId);
    user.passwordHash = passwordHash;
    await this.usersRepository.save(user);
  }

  async getProfile(userId: string): Promise<UserProfileDto> {
    const user = await this.findById(userId);
    return this.toProfileDto(user);
  }

  async updateProfile(
    userId: string,
    data: UpdateProfileData,
  ): Promise<UserProfileDto> {
    const user = await this.findById(userId);

    if (data.username !== undefined && data.username !== user.username) {
      const existing = await this.usersRepository.findOne({
        where: { username: data.username, id: Not(userId) },
      });

      if (existing) {
        throw new ConflictException('El nombre de usuario ya está en uso');
      }

      user.username = data.username;
    }

    if (data.fullName !== undefined) {
      user.fullName = data.fullName;
    }

    const updated = await this.usersRepository.save(user);
    return this.toProfileDto(updated);
  }

  private toProfileDto(user: User): UserProfileDto {
    const dto = new UserProfileDto();
    dto.id = user.id;
    dto.username = user.username;
    dto.email = user.email;
    dto.fullName = user.fullName;
    dto.createdAt = user.createdAt;
    dto.updatedAt = user.updatedAt;
    return dto;
  }
}
