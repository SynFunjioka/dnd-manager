import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { HistoryEntryType } from '../enums/history-entry-type.enum';
import { Character } from './character.entity';

@Entity('character_history_entries')
@Index(['characterId'])
export class CharacterHistoryEntry {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'character_id', type: 'uuid' })
  characterId!: string;

  @Column({ type: 'enum', enum: HistoryEntryType })
  type!: HistoryEntryType;

  @Column({ type: 'int' })
  amount!: number;

  @Column({ type: 'varchar', nullable: true })
  description!: string | null;

  @Column({ name: 'responsible_user_id', type: 'uuid' })
  responsibleUserId!: string;

  // History entries are immutable — no updatedAt column
  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @ManyToOne(() => Character, (character) => character.historyEntries, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'character_id' })
  character!: Character;
}
