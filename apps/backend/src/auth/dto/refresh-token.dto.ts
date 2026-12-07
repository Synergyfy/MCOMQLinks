import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({
    description: 'Long-lived refresh token issued at login',
  })
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}
