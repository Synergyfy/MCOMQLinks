import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Body,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import * as crypto from 'crypto';
import { McomCentralService } from './central.service';
import { McomCallbackDto } from './dto/mcom-callback.dto';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

// CSRF state store — short-lived, in-memory (single-instance dev).
// Each entry expires after 10 minutes and is removed once consumed.
const STATE_TTL_MS = 10 * 60 * 1000;
type SsoIntent = 'business' | 'customer';
type StateEntry = { expiresAt: number; intent: SsoIntent };
const stateStore = new Map<string, StateEntry>();

@ApiTags('Central Hub SSO')
@Controller('auth/mcom')
export class McomSsoController {
  constructor(private readonly central: McomCentralService) {}

  @Get('login')
  @ApiOperation({
    summary:
      'Begin Central Hub OAuth flow. Returns the authorize URL. Pass intent=customer for the optional customer surface.',
  })
  login(@Query('intent') rawIntent?: string) {
    const intent: SsoIntent =
      rawIntent === 'customer' ? 'customer' : 'business';
    const state = crypto.randomBytes(32).toString('hex');
    stateStore.set(state, {
      expiresAt: Date.now() + STATE_TTL_MS,
      intent,
    });
    const authorizeUrl = this.central.buildAuthorizeUrl(state);
    return { authorizeUrl, state, intent };
  }

  @Post('callback')
  @ApiOperation({ summary: 'Exchange authorization code and log the user in' })
  async callback(@Body() dto: McomCallbackDto) {
    const entry = stateStore.get(dto.state);
    if (!entry || entry.expiresAt < Date.now()) {
      throw new BadRequestException('Invalid or expired state token');
    }
    stateStore.delete(dto.state);

    const tokenSet = await this.central.exchangeCode(dto.code);
    const userInfo = await this.central.fetchUserInfo(tokenSet.accessToken);
    return this.central.linkUserFromCentral(
      userInfo,
      tokenSet,
      entry.intent,
    );
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('me')
  @ApiOperation({
    summary: 'Return a fresh permission snapshot from Central Hub',
  })
  async me(@Req() req: any) {
    const accessToken = await this.central.getValidCentralToken(req.user.id);
    const userInfo = await this.central.fetchUserInfo(accessToken);

    const permissions = await this.central.syncPermissions(
      req.user.id,
      userInfo.permissions,
    );

    return {
      mcomUserId: userInfo.sub,
      email: userInfo.email,
      role: userInfo.role,
      membershipLevel: userInfo.membershipLevel,
      membershipStatus: userInfo.membershipStatus,
      permissions,
      packages: userInfo.packages,
    };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('profile-url')
  @ApiOperation({
    summary: 'Return the Central Hub profile editor URL for the signed-in role',
  })
  profileUrl(@Req() req: any) {
    return { url: this.central.profileEditUrl(req.user?.role) };
  }
}
