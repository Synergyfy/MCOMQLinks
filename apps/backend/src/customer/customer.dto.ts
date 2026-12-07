import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CONSENT_PURPOSES, CONSENT_RECORD_STATES } from '../common/domain.constants';

export class UpdateCustomerProfileDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(120)
  displayName?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(500)
  avatarUrl?: string;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  accountOptIn?: boolean;
}

export class UpdateCustomerConsentDto {
  @ApiProperty({ enum: CONSENT_PURPOSES })
  @IsIn(CONSENT_PURPOSES)
  purpose: string;

  @ApiProperty({ enum: CONSENT_RECORD_STATES })
  @IsIn(CONSENT_RECORD_STATES)
  state: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(40)
  version?: string;
}

export class RedeemCouponDto {
  @ApiPropertyOptional({ description: 'Client-generated idempotency key' })
  @IsString()
  @IsOptional()
  @MaxLength(120)
  idempotencyKey?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(120)
  sessionId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  attributionToken?: string;
}

export class DeleteCustomerAccountDto {
  @ApiProperty({ example: 'DELETE' })
  @IsString()
  @IsNotEmpty()
  confirm: string;
}

export class CustomerPaginationDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  pageSize?: number;
}
