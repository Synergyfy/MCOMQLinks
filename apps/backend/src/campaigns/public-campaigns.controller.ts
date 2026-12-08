import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CampaignsService } from './campaigns.service';

@ApiTags('Public Campaigns')
@Controller()
export class PublicCampaignsController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Get('campaigns/:slug')
  @ApiOperation({ summary: 'Get a public campaign by slug' })
  campaign(@Param('slug') slug: string) {
    return this.campaigns.getPublicCampaignBySlug(slug);
  }

  @Get('i/:slug')
  @ApiOperation({ summary: 'Get a public independent campaign or collection' })
  collection(@Param('slug') slug: string) {
    return this.campaigns.getPublicCollection(slug);
  }
}
