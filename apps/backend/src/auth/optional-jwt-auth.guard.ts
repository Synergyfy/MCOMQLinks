import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Attaches req.user when a valid JWT is present but does not reject anonymous
 * requests. Used by public tracking endpoints so an authenticated customer can
 * have consented events linked to their account without gating public browsing.
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  handleRequest(_err: any, user: any) {
    return user || null;
  }
}
