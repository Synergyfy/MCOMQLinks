import {
  IsEmail,
  IsIn,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class PublicTrackEventDto {
  @IsString()
  @IsOptional()
  @MaxLength(64)
  eventKey?: string;

  @IsString()
  @MaxLength(64)
  eventType!: string;

  @IsISO8601()
  @IsOptional()
  occurredAt?: string;

  @IsString()
  @IsOptional()
  @MaxLength(128)
  sessionId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2048)
  attributionToken?: string;

  @IsString()
  @IsOptional()
  @MaxLength(64)
  rotatorItemId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(64)
  promotionalItemId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(32)
  action?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2048)
  destinationUrl?: string;

  @IsString()
  @IsOptional()
  @MaxLength(512)
  device?: string;

  @IsString()
  @IsOptional()
  @MaxLength(16)
  consentState?: string;

  @IsString()
  @IsOptional()
  @MaxLength(32)
  consentVersion?: string;

  @IsObject()
  @IsOptional()
  metadata?: Record<string, unknown>;
}

export class PublicLeadDto {
  @IsString()
  @IsOptional()
  @MaxLength(200)
  name?: string;

  @IsEmail()
  @IsOptional()
  @MaxLength(320)
  email?: string;

  @IsString()
  @IsOptional()
  @MaxLength(32)
  phone?: string;

  @IsString()
  @IsIn(['granted', 'denied', 'unknown'])
  consentState!: string;

  @IsString()
  @IsOptional()
  @MaxLength(32)
  consentVersion?: string;

  @IsString()
  @IsOptional()
  @IsIn(['CLAIM', 'QUICK_CLAIM', 'MANUAL'])
  source?: 'CLAIM' | 'QUICK_CLAIM' | 'MANUAL';

  @IsString()
  @IsOptional()
  @MaxLength(128)
  sessionId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2048)
  attributionToken?: string;

  @IsString()
  @IsOptional()
  @MaxLength(64)
  rotatorItemId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(64)
  promotionalItemId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(512)
  device?: string;
}

export class PublicRedemptionDto {
  @IsString()
  @IsOptional()
  @MaxLength(64)
  rotatorItemId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(64)
  promotionalItemId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(128)
  sessionId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2048)
  attributionToken?: string;

  @IsString()
  @IsOptional()
  @MaxLength(512)
  device?: string;

  @IsObject()
  @IsOptional()
  metadata?: Record<string, unknown>;
}
