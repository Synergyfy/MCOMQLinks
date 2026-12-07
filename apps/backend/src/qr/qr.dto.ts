import {
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { QR_DESTINATION_TYPES } from '../common/domain.constants';

export class CreateQrCodeDto {
  @IsString()
  @MaxLength(200)
  label!: string;

  @IsString()
  @IsIn(QR_DESTINATION_TYPES as unknown as string[])
  destinationType!: string;

  @IsString()
  @MaxLength(64)
  targetId!: string;

  @IsString()
  @IsOptional()
  @MaxLength(64)
  assignedBusinessId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  metadata?: string;
}

export class UpdateQrCodeDto {
  @IsString()
  @IsOptional()
  @MaxLength(200)
  label?: string;

  @IsString()
  @IsOptional()
  @MaxLength(64)
  assignedBusinessId?: string | null;
}

export class ChangeQrDestinationDto {
  @IsString()
  @IsIn(QR_DESTINATION_TYPES as unknown as string[])
  destinationType!: string;

  @IsString()
  @MaxLength(64)
  targetId!: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  reason?: string;
}

export class QrLifecycleDto {
  @IsString()
  @IsOptional()
  @MaxLength(500)
  reason?: string;
}

export class QrListQueryDto {
  @IsString()
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  destinationType?: string;

  @IsString()
  @IsOptional()
  highStreetId?: string;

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
  businessId?: string;

  @IsString()
  @IsOptional()
  search?: string;

  @IsOptional()
  page?: number;

  @IsOptional()
  limit?: number;
}

export class QrTestDto {
  @IsString()
  @IsOptional()
  sessionId?: string;
}

export class ConversionDto {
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

  @IsObject()
  @IsOptional()
  metadata?: Record<string, unknown>;
}
