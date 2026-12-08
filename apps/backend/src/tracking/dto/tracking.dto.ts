import {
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
  campaignId?: string;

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
