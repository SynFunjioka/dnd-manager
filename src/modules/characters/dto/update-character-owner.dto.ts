import { ApiProperty } from '@nestjs/swagger';
import { IsUUID, ValidateIf } from 'class-validator';

export class UpdateCharacterOwnerDto {
  // null desvincula al dueño; un UUID válido asigna uno nuevo
  @ApiProperty({
    nullable: true,
    description: 'UUID del jugador o null para desvincular',
  })
  @ValidateIf((o: UpdateCharacterOwnerDto) => o.ownerId !== null)
  @IsUUID()
  ownerId!: string | null;
}
