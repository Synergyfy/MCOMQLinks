import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export const REPORT_DIMENSIONS = [
  'item',
  'rotator',
  'business',
  'highStreet',
  'group',
  'campaign',
  'brand',
  'qrCode',
] as const;

export class AnalyticsFiltersDto {
  @IsString()
  @IsOptional()
  from?: string;

  @IsString()
  @IsOptional()
  to?: string;

  @IsString()
  @IsOptional()
  city?: string;

  @IsString()
  @IsOptional()
  borough?: string;

  @IsString()
  @IsOptional()
  highStreetId?: string;

  @IsString()
  @IsOptional()
  businessId?: string;

  @IsString()
  @IsOptional()
  groupId?: string;

  @IsString()
  @IsOptional()
  campaignId?: string;

  @IsString()
  @IsOptional()
  brandId?: string;

  @IsString()
  @IsOptional()
  rotatorId?: string;

  @IsString()
  @IsOptional()
  qrCodeId?: string;

  @IsString()
  @IsOptional()
  promotionalItemId?: string;

  @IsString()
  @IsOptional()
  @IsIn(REPORT_DIMENSIONS as unknown as string[])
  dimension?: string;

  @IsString()
  @IsOptional()
  @IsIn([
    'impressions',
    'scans',
    'views',
    'clicks',
    'leads',
    'redemptions',
    'conversions',
  ])
  metric?: string;

  @IsString()
  @IsOptional()
  @IsIn(['day', 'week'])
  interval?: string;
}

export class LeadListQueryDto {
  @IsString()
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  businessId?: string;

  @IsString()
  @IsOptional()
  campaignId?: string;

  @IsString()
  @IsOptional()
  from?: string;

  @IsString()
  @IsOptional()
  to?: string;

  @IsOptional()
  page?: number;

  @IsOptional()
  limit?: number;
}

export class UpdateLeadStatusDto {
  @IsString()
  @MaxLength(32)
  status!: string;
}

export class ConversionListQueryDto {
  @IsString()
  @IsOptional()
  businessId?: string;

  @IsString()
  @IsOptional()
  campaignId?: string;

  @IsString()
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  from?: string;

  @IsString()
  @IsOptional()
  to?: string;
}

export class CreateConversionDto {
  @IsString()
  @IsOptional()
  businessId?: string;

  @IsString()
  @IsOptional()
  campaignId?: string;

  @IsString()
  @IsOptional()
  promotionalItemId?: string;

  @IsString()
  @IsOptional()
  leadId?: string;

  @IsString()
  @IsOptional()
  qrCodeId?: string;

  @IsOptional()
  valueCents?: number;

  @IsString()
  @IsOptional()
  @MaxLength(3)
  currency?: string;

  @IsString()
  @IsOptional()
  @IsIn(['REDEMPTION', 'MANUAL', 'WEBHOOK'])
  source?: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  externalReference?: string;
}
