import 'reflect-metadata';
import * as dotenv from 'dotenv';
import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';
import { User } from '../../modules/users/entities/user.entity';
import { RefreshToken } from '../../modules/auth/entities/refresh-token.entity';

dotenv.config();

// Abort immediately if running in production
if (process.env.NODE_ENV === 'production') {
  console.error(
    '[Seed] ERROR: Seeds cannot be run in production environment. Aborting.',
  );
  process.exit(1);
}

const dataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: parseInt(process.env.DB_PORT ?? '5432', 10),
  database: process.env.DB_NAME ?? 'nest_db',
  username: process.env.DB_USER ?? 'nest_user',
  password: process.env.DB_PASSWORD ?? 'nest_password',
  entities: [User, RefreshToken],
  synchronize: false,
});

interface SeedUser {
  email: string;
  username: string;
  password: string;
  fullName: string | null;
  // conceptual label only — no role field on the entity
  label: string;
}

const SEED_USERS: SeedUser[] = [
  {
    email: 'admin@dndmanager.dev',
    username: 'admin',
    password: 'Admin1234!',
    fullName: 'Admin User',
    label: 'admin',
  },
  {
    email: 'player1@dndmanager.dev',
    username: 'player_one',
    password: 'Player1234!',
    fullName: 'Player One',
    label: 'regular user',
  },
  {
    email: 'player2@dndmanager.dev',
    username: 'player_two',
    password: 'Player5678!',
    fullName: 'Player Two',
    label: 'regular user',
  },
];

async function seed(): Promise<void> {
  await dataSource.initialize();
  console.log('[Seed] Database connection established.');

  const userRepository = dataSource.getRepository(User);

  for (const seedUser of SEED_USERS) {
    const existing = await userRepository.findOne({
      where: { email: seedUser.email },
    });

    if (existing) {
      console.log(
        `[Seed] User already exists — skipping: ${seedUser.email} (${seedUser.label})`,
      );
      continue;
    }

    const passwordHash = await bcrypt.hash(seedUser.password, 10);

    const user = userRepository.create({
      email: seedUser.email,
      username: seedUser.username,
      passwordHash,
      fullName: seedUser.fullName,
    });

    await userRepository.save(user);
    console.log(
      `[Seed] Created user: ${seedUser.email} (${seedUser.label})`,
    );
  }

  console.log('[Seed] Seeding complete.');
}

seed()
  .catch((error: unknown) => {
    console.error('[Seed] ERROR: Seeding failed.', error);
    process.exit(1);
  })
  .finally(() => {
    void dataSource.destroy();
  });
