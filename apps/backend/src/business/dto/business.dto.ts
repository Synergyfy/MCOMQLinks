import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ITEM_TYPES } from '../../common/domain.constants';

export class UpdateBusinessProfileDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional()
  @IsUrl({ require_tld: false })
  @IsOptional()
  logoUrl?: string;

  @ApiPropertyOptional()
  @IsEmail()
  @IsOptional()
  contactEmail?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  contactPhone?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  address?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  ownerName?: string;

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

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  primaryColor?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  secondaryColor?: string;
}

export class CreateProductDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  price?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  imageUrl?: string;

  @ApiPropertyOptional({ description: 'Public link to the product page' })
  @IsString()
  @IsOptional()
  linkUrl?: string;

  @ApiPropertyOptional({ description: 'Optional MCOM Mall product reference' })
  @IsString()
  @IsOptional()
  mcomProductId?: string;

  @ApiPropertyOptional({ description: 'Optional MCOM Mall product URL' })
  @IsString()
  @IsOptional()
  mcomMallUrl?: string;

  @ApiPropertyOptional({
    description: 'Workspace users only: create on behalf of this business',
  })
  @IsString()
  @IsOptional()
  businessId?: string;
}

export class UpdateProductDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  price?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  imageUrl?: string;

  @ApiPropertyOptional({ description: 'Public link to the product page' })
  @IsString()
  @IsOptional()
  linkUrl?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  mcomProductId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  mcomMallUrl?: string;
}

export class CreateServiceDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  price?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  imageUrl?: string;

  @ApiPropertyOptional({ description: 'Public link to the service page' })
  @IsString()
  @IsOptional()
  linkUrl?: string;

  @ApiPropertyOptional({ description: 'Optional MCOM Mall service reference' })
  @IsString()
  @IsOptional()
  mcomServiceId?: string;

  @ApiPropertyOptional({ description: 'Optional MCOM Mall service URL' })
  @IsString()
  @IsOptional()
  mcomMallUrl?: string;

  @ApiPropertyOptional({ example: '45 minutes' })
  @IsString()
  @IsOptional()
  duration?: string;

  @ApiPropertyOptional({
    description: 'Workspace users only: create on behalf of this business',
  })
  @IsString()
  @IsOptional()
  businessId?: string;
}

export class UpdateServiceDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  price?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  imageUrl?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  duration?: string;

  @ApiPropertyOptional({ description: 'Public link to the service page' })
  @IsString()
  @IsOptional()
  linkUrl?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  mcomServiceId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  mcomMallUrl?: string;
}

export class PromotionalOfferInput {
  @ApiPropertyOptional({
    enum: ['DISCOUNT', 'FIXED_PRICE', 'BOGO', 'FREE_SERVICE', 'VOUCHER', 'PACKAGE', 'GENERAL'],
  })
  @IsIn(['DISCOUNT', 'FIXED_PRICE', 'BOGO', 'FREE_SERVICE', 'VOUCHER', 'PACKAGE', 'GENERAL'])
  @IsOptional()
  offerType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  price?: number;

  @ApiPropertyOptional()
  @IsOptional()
  originalPrice?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  terms?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  redemptionInstructions?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  validityNotes?: string;
}

export class CouponInput {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiPropertyOptional()
  @IsOptional()
  maxRedemptions?: number;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  perCustomerLimit?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  terms?: string;
}

export class CreatePromotionalItemDto {
  @ApiProperty({ enum: Object.values(ITEM_TYPES) })
  @IsIn(Object.values(ITEM_TYPES))
  itemType: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  shortDescription?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  imageUrl?: string;

  @ApiPropertyOptional({ default: 'image' })
  @IsIn(['image', 'video'])
  @IsOptional()
  mediaType?: string;

  @ApiPropertyOptional({
    enum: ['INTERNAL', 'EXTERNAL', 'PHONE', 'EMAIL', 'BOOKING'],
  })
  @IsIn(['INTERNAL', 'EXTERNAL', 'PHONE', 'EMAIL', 'BOOKING'])
  @IsOptional()
  destinationType?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  destinationUrl?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  ctaLabel?: string;

  @ApiPropertyOptional({ enum: ['claim', 'redeem', 'redirect'] })
  @IsIn(['claim', 'redeem', 'redirect'])
  @IsOptional()
  ctaType?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  productId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  serviceId?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  startDate?: string;

  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsDateString()
  @IsOptional()
  endDate?: string;

  @ApiPropertyOptional({ type: PromotionalOfferInput })
  @IsObject()
  @IsOptional()
  offer?: PromotionalOfferInput;

  @ApiPropertyOptional({ type: CouponInput })
  @IsObject()
  @IsOptional()
  coupon?: CouponInput;

  @ApiPropertyOptional({
    description: 'Workspace users only: create on behalf of this business',
  })
  @IsString()
  @IsOptional()
  businessId?: string;
}

export class UpdatePromotionalItemDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  title?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  shortDescription?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  imageUrl?: string;

  @ApiPropertyOptional()
  @IsIn(['image', 'video'])
  @IsOptional()
  mediaType?: string;

  @ApiPropertyOptional()
  @IsIn(['INTERNAL', 'EXTERNAL', 'PHONE', 'EMAIL', 'BOOKING'])
  @IsOptional()
  destinationType?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  destinationUrl?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  ctaLabel?: string;

  @ApiPropertyOptional()
  @IsIn(['claim', 'redeem', 'redirect'])
  @IsOptional()
  ctaType?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  startDate?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  endDate?: string;

  @ApiPropertyOptional({ type: PromotionalOfferInput })
  @IsObject()
  @IsOptional()
  offer?: PromotionalOfferInput;

  @ApiPropertyOptional({ type: CouponInput })
  @IsObject()
  @IsOptional()
  coupon?: CouponInput;
}

export class CreateCampaignRequestDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  objective?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  audience?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  highStreetId?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  requestedStartDate?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  requestedEndDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  budget?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  desiredOutcome?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  destinationUrl?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  contactDetails?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  promotionalItemIds?: string[];

  @ApiPropertyOptional({
    description: 'Workspace users only: create on behalf of this business',
  })
  @IsString()
  @IsOptional()
  businessId?: string;
}

export class UpdateCampaignRequestDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  title?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  objective?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  audience?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  highStreetId?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  requestedStartDate?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  requestedEndDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  budget?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  desiredOutcome?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  destinationUrl?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  contactDetails?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  promotionalItemIds?: string[];
}

export class ParticipationInterestDto {
  @ApiProperty()
  @IsBoolean()
  interested: boolean;
}

export class BusinessListQueryDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  status?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  search?: string;
}
