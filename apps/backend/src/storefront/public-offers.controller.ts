import { Controller, Get, Param } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PublicOffersService } from './public-offers.service';

@ApiTags('Public Offers')
@Controller('offers')
@Throttle({ default: { limit: 120, ttl: 60_000 } })
export class PublicOffersController {
  constructor(private readonly offers: PublicOffersService) {}

  @Get(':id')
  @ApiOperation({ summary: 'Get a public promotional offer by id' })
  get(@Param('id') id: string) {
    return this.offers.getById(id);
  }
}
