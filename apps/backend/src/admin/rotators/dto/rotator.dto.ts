import {
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

const STRATEGIES = ['sequential', 'random', 'scarcity', 'split'] as const;
const FALLBACKS = ['default', 'link', 'expired'] as const;
const ITEM_STATUSES = ['included', 'paused', 'removed'] as const;
const HIGH_STREET_STATUSES = [
  'draft',
  'active',
  'paused',
  'closed',
  'archived',
] as const;

export class CreateHighStreetDto {
  @ApiProperty()
  @IsString()
  @MaxLength(160)
  name: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(160)
  slug?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(160)
  campaignName?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(320)
  address?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(120)
  city?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(120)
  borough?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(32)
  postcode?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(120)
  country?: string;

  @ApiPropertyOptional({ enum: ['hyperlocal', 'national'] })
  @IsIn(['hyperlocal', 'national'])
  @IsOptional()
  scope?: string;

  @ApiPropertyOptional({ enum: HIGH_STREET_STATUSES })
  @IsIn(HIGH_STREET_STATUSES)
  @IsOptional()
  status?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  parentId?: string;
}

export class UpdateHighStreetDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(160)
  name?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(160)
  campaignName?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(320)
  address?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(120)
  city?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(120)
  borough?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(32)
  postcode?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(120)
  country?: string;

  @ApiPropertyOptional({ enum: ['hyperlocal', 'national'] })
  @IsIn(['hyperlocal', 'national'])
  @IsOptional()
  scope?: string;

  @ApiPropertyOptional({ enum: HIGH_STREET_STATUSES })
  @IsIn(HIGH_STREET_STATUSES)
  @IsOptional()
  status?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  parentId?: string;
}

export class UpdateRotatorDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(160)
  name?: string;

  @ApiPropertyOptional({ enum: STRATEGIES })
  @IsIn(STRATEGIES)
  @IsOptional()
  strategy?: string;

  @ApiPropertyOptional({ enum: FALLBACKS })
  @IsIn(FALLBACKS)
  @IsOptional()
  fallbackBehavior?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2048)
  customLink?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsDateString()
  @IsOptional()
  startDate?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsDateString()
  @IsOptional()
  endDate?: string | null;

  @ApiPropertyOptional()
  @IsObject()
  @IsOptional()
  configuration?: Record<string, unknown>;
}

export class AddRotatorItemDto {
  @ApiProperty()
  @IsString()
  promotionalItemId: string;

  @ApiPropertyOptional()
  @IsInt()
  @Min(1)
  @IsOptional()
  weight?: number;

  @ApiPropertyOptional()
  @IsInt()
  @IsOptional()
  priority?: number;

  @ApiPropertyOptional()
  @IsInt()
  @Min(0)
  @IsOptional()
  position?: number;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  startDate?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  endDate?: string;

  @ApiPropertyOptional()
  @IsInt()
  @Min(0)
  @IsOptional()
  scarcityLimit?: number;
}

export class AddRotatorItemsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  promotionalItemIds: string[];
}

export class UpdateRotatorItemDto {
  @ApiPropertyOptional()
  @IsInt()
  @IsOptional()
  position?: number;

  @ApiPropertyOptional()
  @IsInt()
  @Min(1)
  @IsOptional()
  weight?: number;

  @ApiPropertyOptional()
  @IsInt()
  @IsOptional()
  priority?: number;

  @ApiPropertyOptional({ enum: ITEM_STATUSES })
  @IsIn(ITEM_STATUSES)
  @IsOptional()
  status?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  startDate?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  endDate?: string;

  @ApiPropertyOptional()
  @IsInt()
  @Min(0)
  @IsOptional()
  scarcityLimit?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(320)
  pauseReason?: string;
}

class ReorderEntryDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  position: number;
}

export class ReorderRotatorItemsDto {
  @ApiProperty({ type: [ReorderEntryDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ReorderEntryDto)
  items: ReorderEntryDto[];
}

export class PreviewRotatorDto {
  @ApiPropertyOptional()
  @IsInt()
  @Min(1)
  @Max(25)
  @IsOptional()
  count?: number;

  @ApiPropertyOptional({ enum: STRATEGIES })
  @IsIn(STRATEGIES)
  @IsOptional()
  strategy?: string;
}

export class PauseRotatorDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(320)
  reason?: string;
}
