import {
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';

const GROUP_STATUSES = ['draft', 'active', 'paused', 'archived'] as const;
const MEMBERSHIP_STATUSES = ['invited', 'active', 'paused', 'removed'] as const;
const MEMBERSHIP_ROLES = ['member', 'coordinator'] as const;
const BRAND_STATUSES = ['draft', 'active', 'paused', 'archived'] as const;
const CAMPAIGN_TYPES = ['GROUP', 'BUSINESS', 'BRAND'] as const;
const CAMPAIGN_STATUSES = [
  'draft',
  'configured',
  'scheduled',
  'active',
  'paused',
  'completed',
  'cancelled',
] as const;
const PARTICIPANT_STATUSES = [
  'nominated',
  'approved',
  'included',
  'paused',
  'removed',
  'rejected',
] as const;
const ITEM_STATUSES = ['draft', 'approved', 'active', 'paused', 'archived'] as const;

export class CreateGroupDto {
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
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2048)
  imageUrl?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  highStreetId?: string;

  @ApiPropertyOptional({ enum: GROUP_STATUSES })
  @IsIn(GROUP_STATUSES)
  @IsOptional()
  status?: string;
}

export class UpdateGroupDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(160)
  name?: string;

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

  @ApiPropertyOptional({ nullable: true })
  @IsString()
  @IsOptional()
  highStreetId?: string | null;

  @ApiPropertyOptional({ enum: GROUP_STATUSES })
  @IsIn(GROUP_STATUSES)
  @IsOptional()
  status?: string;
}

export class AddGroupMembersDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  businessIds: string[];

  @ApiPropertyOptional({ enum: MEMBERSHIP_ROLES })
  @IsIn(MEMBERSHIP_ROLES)
  @IsOptional()
  role?: string;
}

class UpdateGroupMembershipEntryDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiPropertyOptional({ enum: MEMBERSHIP_STATUSES })
  @IsIn(MEMBERSHIP_STATUSES)
  @IsOptional()
  status?: string;

  @ApiPropertyOptional({ enum: MEMBERSHIP_ROLES })
  @IsIn(MEMBERSHIP_ROLES)
  @IsOptional()
  role?: string;
}

export class UpdateGroupMembershipDto {
  @ApiPropertyOptional({ enum: MEMBERSHIP_STATUSES })
  @IsIn(MEMBERSHIP_STATUSES)
  @IsOptional()
  status?: string;

  @ApiPropertyOptional({ enum: MEMBERSHIP_ROLES })
  @IsIn(MEMBERSHIP_ROLES)
  @IsOptional()
  role?: string;
}

export class CreateBrandDto {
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
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2048)
  logoUrl?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2048)
  websiteUrl?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(40)
  partnerType?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(500)
  disclosure?: string;

  @ApiPropertyOptional({ enum: BRAND_STATUSES })
  @IsIn(BRAND_STATUSES)
  @IsOptional()
  status?: string;
}

export class UpdateBrandDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(160)
  name?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2048)
  logoUrl?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2048)
  websiteUrl?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(40)
  partnerType?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(500)
  disclosure?: string;

  @ApiPropertyOptional({ enum: BRAND_STATUSES })
  @IsIn(BRAND_STATUSES)
  @IsOptional()
  status?: string;
}

export class CreateCampaignDto {
  @ApiProperty()
  @IsString()
  @MaxLength(180)
  name: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(180)
  slug?: string;

  @ApiProperty({ enum: CAMPAIGN_TYPES })
  @IsIn(CAMPAIGN_TYPES)
  campaignType: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  groupId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  businessId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  brandId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2000)
  objective?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(500)
  audience?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(500)
  desiredOutcome?: string;

  @ApiPropertyOptional()
  @IsNumber()
  @Min(0)
  @IsOptional()
  budget?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(500)
  disclosure?: string;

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
}

export class UpdateCampaignDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(180)
  name?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2000)
  objective?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(500)
  audience?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(500)
  desiredOutcome?: string;

  @ApiPropertyOptional()
  @IsNumber()
  @Min(0)
  @IsOptional()
  budget?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(500)
  disclosure?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsDateString()
  @IsOptional()
  startDate?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsDateString()
  @IsOptional()
  endDate?: string | null;

  @ApiPropertyOptional({ enum: CAMPAIGN_STATUSES })
  @IsIn(CAMPAIGN_STATUSES)
  @IsOptional()
  status?: string;
}

export class AddCampaignParticipantsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  promotionalItemIds: string[];

  @ApiPropertyOptional({ enum: PARTICIPANT_STATUSES })
  @IsIn(PARTICIPANT_STATUSES)
  @IsOptional()
  status?: string;
}

export class UpdateCampaignParticipantDto {
  @ApiPropertyOptional({ enum: PARTICIPANT_STATUSES })
  @IsIn(PARTICIPANT_STATUSES)
  @IsOptional()
  status?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(500)
  notes?: string;
}

export class AddCampaignTargetDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  highStreetId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  rotatorId?: string;
}

export class CreateBrandItemDto {
  @ApiProperty()
  @IsString()
  @MaxLength(120)
  itemType: string;

  @ApiProperty()
  @IsString()
  @MaxLength(180)
  title: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2000)
  shortDescription?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(2048)
  imageUrl?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(40)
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
  @MaxLength(40)
  ctaType?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  startDate?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  endDate?: string;

  @ApiPropertyOptional({ enum: ITEM_STATUSES })
  @IsIn(ITEM_STATUSES)
  @IsOptional()
  status?: string;
}

export class UpdateBrandItemDto extends PartialType(CreateBrandItemDto) {}

export class ConfigureCampaignRequestDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(180)
  name?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(180)
  slug?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  startDate?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  endDate?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(500)
  adminNotes?: string;
}

export class ReorderGroupCampaignsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  campaignIds: string[];
}

export class NominateGroupItemDto {
  @ApiProperty()
  @IsString()
  promotionalItemId: string;
}

export class PlaceCampaignItemDto {
  @ApiProperty()
  @IsString()
  rotatorId: string;

  @ApiProperty()
  @IsString()
  promotionalItemId: string;
}
