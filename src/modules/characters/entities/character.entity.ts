import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { CharacterStatus } from '../enums/character-status.enum';
import { CharacterVisibility } from '../enums/character-visibility.enum';
import { CharacterHistoryEntry } from './character-history-entry.entity';

@Entity('characters')
@Index(['campaignId'])
@Index(['ownerId'])
export class Character {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'campaign_id', type: 'uuid' })
  campaignId!: string;

  @Column({ name: 'owner_id', type: 'uuid', nullable: true })
  ownerId!: string | null;

  @Column({ type: 'varchar' })
  name!: string;

  @Column({ type: 'varchar' })
  race!: string;

  @Column({ name: 'class', type: 'varchar' })
  characterClass!: string;

  @Column({ type: 'int', default: 1 })
  level!: number;

  @Column({ type: 'int', default: 0 })
  xp!: number;

  @Column({ name: 'current_hp', type: 'int' })
  currentHp!: number;

  @Column({ name: 'max_hp', type: 'int' })
  maxHp!: number;

  @Column({ type: 'int' })
  strength!: number;

  @Column({ type: 'int' })
  dexterity!: number;

  @Column({ type: 'int' })
  constitution!: number;

  @Column({ type: 'int' })
  intelligence!: number;

  @Column({ type: 'int' })
  wisdom!: number;

  @Column({ type: 'int' })
  charisma!: number;

  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  @Column({ name: 'image_url', type: 'varchar', nullable: true })
  imageUrl!: string | null;

  @Column({
    type: 'enum',
    enum: CharacterStatus,
    default: CharacterStatus.ACTIVE,
  })
  status!: CharacterStatus;

  @Column({
    type: 'enum',
    enum: CharacterVisibility,
    default: CharacterVisibility.DM_ONLY,
  })
  visibility!: CharacterVisibility;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;

  @OneToMany(() => CharacterHistoryEntry, (entry) => entry.character)
  historyEntries!: CharacterHistoryEntry[];
}
