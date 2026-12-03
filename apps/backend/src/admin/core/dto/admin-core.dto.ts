import {
  IsIn,
  IsOptional,
  IsString,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AdminUpdateBusinessDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ enum: ['active', 'suspended', 'pending', 'archived'] })
  @IsIn(['active', 'suspended', 'pending', 'archived'])
  @IsOptional()
  status?: string;

  @ApiPropertyOptional({ enum: ['active', 'suspended', 'pending'] })
  @IsIn(['active', 'suspended', 'pending'])
  @IsOptional()
  subscriptionStatus?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  highStreetId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  borough?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  city?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  postcode?: string;
}

export class ReviewDecisionDto {
  @ApiProperty({ enum: ['approved', 'rejected', 'changes_required'] })
  @IsIn(['approved', 'rejected', 'changes_required'])
  status: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;
}

export class PausePromotionDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  reason?: string;
}
