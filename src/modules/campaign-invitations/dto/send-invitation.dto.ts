import { ApiProperty } from '@nestjs/swagger';
import { IsEmail } from 'class-validator';

export class SendInvitationDto {
  @ApiProperty({ example: 'player@example.com' })
  @IsEmail()
  email!: string;
}
