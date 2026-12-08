import type { JwtService, JwtSignOptions } from '@nestjs/jwt';

export interface SessionTokenPayload {
  sub: string;
  email: string;
  role: string;
}

export interface SessionTokens {
  access_token: string;
  refresh_token: string;
}

const DEFAULT_ACCESS_TTL = '1h';
const DEFAULT_REFRESH_TTL = '30d';

/**
 * Issues a short-lived access token plus a long-lived refresh token. Both use
 * the same signing secret; the refresh token carries `type: 'refresh'` so the
 * JWT strategy and refresh endpoint can tell them apart.
 */
export function issueSessionTokens(
  jwtService: JwtService,
  payload: SessionTokenPayload,
): SessionTokens {
  const accessTtl = (process.env.JWT_ACCESS_TTL ||
    DEFAULT_ACCESS_TTL) as JwtSignOptions['expiresIn'];
  const refreshTtl = (process.env.JWT_REFRESH_TTL ||
    DEFAULT_REFRESH_TTL) as JwtSignOptions['expiresIn'];

  return {
    access_token: jwtService.sign(payload, { expiresIn: accessTtl }),
    refresh_token: jwtService.sign(
      { ...payload, type: 'refresh' },
      { expiresIn: refreshTtl },
    ),
  };
}
