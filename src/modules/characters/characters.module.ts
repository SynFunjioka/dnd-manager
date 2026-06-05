import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CampaignMember } from '../campaigns/entities/campaign-member.entity';
import { CharactersController } from './characters.controller';
import { CharactersService } from './characters.service';
import { CharacterHistoryEntry } from './entities/character-history-entry.entity';
import { Character } from './entities/character.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Character,
      CharacterHistoryEntry,
      CampaignMember,
    ]),
  ],
  controllers: [CharactersController],
  providers: [CharactersService],
  exports: [CharactersService],
})
export class CharactersModule {}
