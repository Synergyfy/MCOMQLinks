import { ApiProperty } from '@nestjs/swagger';

export class LivePromotionDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ nullable: true })
  imageUrl: string | null;

  @ApiProperty()
  itemType: string;

  @ApiProperty()
  status: string;

  @ApiProperty()
  startDate: string;

  @ApiProperty({ nullable: true })
  endDate: string | null;

  @ApiProperty({ nullable: true })
  price: number | null;

  @ApiProperty({ nullable: true })
  originalPrice: number | null;

  @ApiProperty({ nullable: true })
  couponCode: string | null;
}

export class QuickActionDto {
  @ApiProperty()
  label: string;

  @ApiProperty()
  link: string;

  @ApiProperty({ example: 'primary' })
  type: 'primary' | 'ghost';

  @ApiProperty({ required: false })
  icon?: string;
}

export class DashboardStatsDto {
  @ApiProperty()
  impressions: number;

  @ApiProperty()
  views: number;

  @ApiProperty()
  clicks: number;

  @ApiProperty()
  leads: number;

  @ApiProperty()
  redemptions: number;

  @ApiProperty()
  conversions: number;

  @ApiProperty()
  conversionValueCents: number;

  @ApiProperty()
  activePromotions: number;

  @ApiProperty()
  pendingPromotions: number;

  @ApiProperty()
  groupCount: number;

  @ApiProperty()
  campaignCount: number;

  @ApiProperty()
  qrCodeCount: number;

  @ApiProperty({ nullable: true })
  highStreet: { id: string; name: string; slug: string } | null;

  @ApiProperty({ nullable: true })
  rotator: {
    id: string;
    slug: string;
    name: string;
    status: string;
    strategy: string;
  } | null;

  @ApiProperty({ type: LivePromotionDto, nullable: true })
  livePromotion: LivePromotionDto | null;

  @ApiProperty({ type: [QuickActionDto] })
  quickActions: QuickActionDto[];
}

export class RecentActivityDto {
  @ApiProperty()
  timestamp: string;

  @ApiProperty()
  type: string;

  @ApiProperty()
  description: string;
}
