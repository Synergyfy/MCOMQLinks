import {
  IsArray,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CAMPAIGN_CONTENT_TYPE,
  CAMPAIGN_PLACEMENT,
  CAMPAIGN_STATUS,
} from '../../common/domain.constants';

const CAMPAIGN_CONTENT_TYPES = Object.values(CAMPAIGN_CONTENT_TYPE);
const CAMPAIGN_PLACEMENTS = Object.values(CAMPAIGN_PLACEMENT);
const CAMPAIGN_STATUSES = Object.values(CAMPAIGN_STATUS);
const OFFER_TYPES = [
  'DISCOUNT',
  'FIXED_PRICE',
  'BOGO',
  'FREE_SERVICE',
  'VOUCHER',
  'PACKAGE',
  'GENERAL',
] as const;

export class InstructionStepDto {
  @ApiProperty()
  @IsString()
  @MaxLength(180)
  title: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2000)
  body?: string;
}

export class CreateCampaignDto {
  @ApiProperty()
  @IsString()
  @MaxLength(180)
  name: string;

  @ApiProperty({ enum: CAMPAIGN_CONTENT_TYPES })
  @IsIn(CAMPAIGN_CONTENT_TYPES)
  contentType: string;

  @ApiProperty({ enum: CAMPAIGN_PLACEMENTS })
  @IsIn(CAMPAIGN_PLACEMENTS)
  placement: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(180)
  title?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(120)
  category?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(120)
  duration?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2048)
  imageUrl?: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Ordered campaign gallery. The first image is the primary.',
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  imageUrls?: string[];

  @ApiPropertyOptional({ default: 'EXTERNAL' })
  @IsIn(['EXTERNAL', 'INTERNAL', 'BOOKING'])
  @IsOptional()
  destinationType?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2048)
  destinationUrl?: string;

  @ApiPropertyOptional({ default: 'Find out more' })
  @IsString()
  @IsOptional()
  @MaxLength(80)
  ctaLabel?: string;

  @ApiPropertyOptional({ default: 'redirect' })
  @IsIn(['redirect', 'claim', 'redeem'])
  @IsOptional()
  ctaType?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(80)
  externalCouponCode?: string;

  @ApiPropertyOptional({ enum: OFFER_TYPES })
  @IsIn(OFFER_TYPES)
  @IsOptional()
  offerType?: string;

  @ApiPropertyOptional()
  @IsNumber()
  @Min(0)
  @IsOptional()
  price?: number;

  @ApiPropertyOptional()
  @IsNumber()
  @Min(0)
  @IsOptional()
  originalPrice?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2000)
  terms?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2000)
  validityNotes?: string;

  @ApiPropertyOptional({ type: [InstructionStepDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InstructionStepDto)
  @IsOptional()
  instructions?: InstructionStepDto[];

  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  includedCampaignIds?: string[];

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  startDate?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  endDate?: string;

  @ApiPropertyOptional({ enum: CAMPAIGN_STATUSES })
  @IsIn(CAMPAIGN_STATUSES)
  @IsOptional()
  status?: string;

  @ApiPropertyOptional({ description: 'Admin-only: owner business' })
  @IsString()
  @IsOptional()
  businessId?: string;
}

export class UpdateCampaignDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(180)
  name?: string;

  @ApiPropertyOptional({
    enum: CAMPAIGN_CONTENT_TYPES,
    description: 'Immutable after creation; accepted for form round-trips.',
  })
  @IsIn(CAMPAIGN_CONTENT_TYPES)
  @IsOptional()
  contentType?: string;

  @ApiPropertyOptional({
    enum: CAMPAIGN_PLACEMENTS,
    description: 'Immutable after creation; accepted for form round-trips.',
  })
  @IsIn(CAMPAIGN_PLACEMENTS)
  @IsOptional()
  placement?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(40)
  ctaType?: string;

  @ApiPropertyOptional({ enum: OFFER_TYPES })
  @IsIn(OFFER_TYPES)
  @IsOptional()
  offerType?: string;

  @ApiPropertyOptional()
  @IsNumber()
  @Min(0)
  @IsOptional()
  price?: number;

  @ApiPropertyOptional()
  @IsNumber()
  @Min(0)
  @IsOptional()
  originalPrice?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(180)
  title?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(120)
  category?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(120)
  duration?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2048)
  imageUrl?: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Ordered campaign gallery. The first image is the primary.',
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  imageUrls?: string[];

  @ApiPropertyOptional()
  @IsIn(['EXTERNAL', 'INTERNAL', 'BOOKING'])
  @IsOptional()
  destinationType?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2048)
  destinationUrl?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(80)
  ctaLabel?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(80)
  externalCouponCode?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2000)
  terms?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2000)
  validityNotes?: string;

  @ApiPropertyOptional({ type: [InstructionStepDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InstructionStepDto)
  @IsOptional()
  instructions?: InstructionStepDto[];

  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  includedCampaignIds?: string[];

  @ApiPropertyOptional({ nullable: true })
  @IsDateString()
  @IsOptional()
  startDate?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsDateString()
  @IsOptional()
  endDate?: string | null;
}

export class CampaignDecisionDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  notes?: string;
}

export class BulkApproveCampaignsDto {
  @ApiProperty()
  @IsString()
  highStreetId!: string;

  @ApiPropertyOptional({
    type: [String],
    description:
      'Campaigns to approve. Omit or send an empty array to approve every pending campaign in the High Street.',
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  campaignIds?: string[];

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  notes?: string;
}
