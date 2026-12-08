import {
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import axios from 'axios';
import * as crypto from 'crypto';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { hashPassword } from '../../auth/password.util';
import { issueSessionTokens } from '../../auth/token.util';
import { encryptToken, decryptToken } from '../crypto.util';
import { FEATURES } from '../../config/feature-flags';
import { CentralGeographyService } from '../geography/central-geography.service';

const DEFAULT_CENTRAL_URL = 'https://auth.mcomsolutions.com';

export interface McomUserInfo {
  sub: string;
  email: string;
  role: string;
  name: string;
  membershipLevel: string;
  membershipStatus: string;
  permissions: Record<string, boolean>;
  packages: any[];
  isAffiliate?: boolean;
  profileType?: string;
  businessProfile?: Record<string, any> | null;
  location?: Record<string, any> | null;
  phone?: string | null;
  postcode?: string | null;
  city?: string | null;
  region?: string | null;
  country?: string | null;
  [key: string]: any;
}

/**
 * Central Hub roles allowed to sign in to MCOM Links.
 *
 * BUSINESS accounts use the business dashboard. CUSTOMER accounts are optional
 * and use the customer dashboard. Every other CHS role (AGENT, CONSULTANT,
 * ACCOUNT_MANAGER, PARTNER, ADMIN) belongs to another surface.
 */
export const ALLOWED_LINKS_ROLES = ['BUSINESS', 'CUSTOMER'] as const;

export type LinksRole = (typeof ALLOWED_LINKS_ROLES)[number];

export function isAllowedLinksRole(role: string | null | undefined): boolean {
  return ALLOWED_LINKS_ROLES.includes(
    (role || '').toUpperCase() as LinksRole,
  );
}

export interface McomTokenSet {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user?: any;
}

@Injectable()
export class McomCentralService {
  private readonly logger = new Logger(McomCentralService.name);
  private serviceTokenCache: { token: string; expiresAt: number } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly geography: CentralGeographyService,
  ) {}

  centralUrl(): string {
    return (process.env.MCOM_SOLUTIONS_URL || DEFAULT_CENTRAL_URL).replace(
      /\/+$/,
      '',
    );
  }

  /** Public Central Hub frontend. Profile edits happen there, not in MCOM Links. */
  frontendUrl(): string {
    return (
      process.env.MCOM_FRONTEND_URL ||
      process.env.FRONTEND_URL ||
      'http://localhost:3000'
    ).replace(/\/+$/, '');
  }

  /**
   * Role-aware deep link to the canonical profile editor in Central Hub.
   * Business owners edit on the business dashboard; customers use their own
   * account profile page.
   */
  profileEditUrl(role?: string | null): string {
    const normalized = String(role || '').toUpperCase();
    if (normalized === 'CUSTOMER') {
      return `${this.frontendUrl()}/customer/profile`;
    }
    if (normalized === 'ADMIN') {
      return `${this.frontendUrl()}/admin/console`;
    }
    return `${this.frontendUrl()}/dashboard/business-profile`;
  }

  clientId(): string {
    return process.env.MCOM_CLIENT_ID || 'mcom-links';
  }

  clientSecret(): string {
    return process.env.MCOM_CLIENT_SECRET || '';
  }

  redirectUri(): string {
    return (
      process.env.MCOM_REDIRECT_URI ||
      'http://localhost:6004/auth/mcom/callback'
    );
  }

  scopes(): string {
    return (
      process.env.MCOM_SCOPES || 'profile email business packages membership'
    );
  }

  platformSlug(): string {
    return process.env.MCOM_PLATFORM_SLUG || 'links';
  }

  hmacSecret(): string {
    return process.env.MCOM_HMAC_SECRET || '';
  }

  // ─── OAuth 2.0 Authorization Code Grant ────────────────────────────────

  buildAuthorizeUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: this.clientId(),
      redirect_uri: this.redirectUri(),
      scope: this.scopes(),
      state,
    });
    return `${this.centralUrl()}/api/v1/auth/sso/authorize?${params.toString()}`;
  }

  async exchangeCode(code: string): Promise<McomTokenSet> {
    const credentials = Buffer.from(
      `${this.clientId()}:${this.clientSecret()}`,
    ).toString('base64');

    const res = await axios.post(
      `${this.centralUrl()}/api/v1/auth/sso/token`,
      {
        code,
        client_id: this.clientId(),
        redirect_uri: this.redirectUri(),
      },
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${credentials}`,
        },
        timeout: 15000,
      },
    );

    const data = res.data;
    return {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      expiresIn: data.expiresIn || 3600,
      user: data.user,
    };
  }

  async fetchUserInfo(accessToken: string): Promise<McomUserInfo> {
    const res = await axios.get(
      `${this.centralUrl()}/api/v1/auth/sso/userinfo`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        timeout: 15000,
      },
    );
    return res.data;
  }

  /**
   * Mints (and caches) an RS256 service token for Central's B2B endpoints.
   * The Console grants `central:read`, the `mcom-central` audience and service
   * access automatically when a profile/membership sync endpoint is saved.
   */
  async getServiceToken(
    scope = 'central:read',
    audience = 'mcom-central',
  ): Promise<string> {
    const now = Date.now();
    if (this.serviceTokenCache && this.serviceTokenCache.expiresAt > now) {
      return this.serviceTokenCache.token;
    }

    const credentials = Buffer.from(
      `${this.clientId()}:${this.clientSecret()}`,
    ).toString('base64');

    const res = await axios.post(
      `${this.centralUrl()}/api/v1/auth/service-token`,
      {
        grant_type: 'client_credentials',
        scope,
        audience,
      },
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${credentials}`,
        },
        timeout: 15000,
      },
    );

    const token = String(res.data?.access_token || '');
    if (!token) {
      throw new UnauthorizedException(
        'Central Hub did not return a service token',
      );
    }

    const expiresIn = Number(res.data?.expires_in) || 300;
    // Refresh a minute before expiry so a request never carries a stale token.
    this.serviceTokenCache = {
      token,
      expiresAt: now + Math.max(30, expiresIn - 60) * 1000,
    };

    return token;
  }

  /**
   * Pulls the canonical profile after a `profile.updated` event. Central's
   * payload deliberately carries only the user id; the full identity is read
   * through the service mesh with `central:read`.
   */
  async fetchEcosystemProfile(userId: string): Promise<McomUserInfo> {
    try {
      return await this.requestEcosystemProfile(userId);
    } catch (error) {
      // A rotated/expired cached token should be refreshed once, then retried.
      if (
        typeof error === 'object' &&
        error !== null &&
        (error as { response?: { status?: number } }).response?.status === 401
      ) {
        this.serviceTokenCache = null;
        return this.requestEcosystemProfile(userId);
      }
      throw error;
    }
  }

  private async requestEcosystemProfile(
    userId: string,
  ): Promise<McomUserInfo> {
    const token = await this.getServiceToken();
    const res = await axios.get(
      `${this.centralUrl()}/api/v1/ecosystem/profiles/${encodeURIComponent(userId)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 15000,
      },
    );
    return (res.data?.user ?? res.data) as McomUserInfo;
  }

  /**
   * Downloads a Central-hosted upload (logo, banner, gallery image) using the
   * same `central:read` service token. CHS `/uploads` is intentionally closed
   * to anonymous browsers, so MCOM Links proxies the bytes through its own
   * public media route.
   */
  async fetchEcosystemMedia(
    relativePath: string,
  ): Promise<{ buffer: Buffer; contentType: string }> {
    try {
      return await this.requestEcosystemMedia(relativePath);
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        (error as { response?: { status?: number } }).response?.status === 401
      ) {
        this.serviceTokenCache = null;
        return this.requestEcosystemMedia(relativePath);
      }
      throw error;
    }
  }

  private async requestEcosystemMedia(
    relativePath: string,
  ): Promise<{ buffer: Buffer; contentType: string }> {
    const token = await this.getServiceToken();
    const encodedPath = relativePath
      .split('/')
      .filter(Boolean)
      .map((segment) => encodeURIComponent(segment))
      .join('/');
    const res = await axios.get(
      `${this.centralUrl()}/api/v1/ecosystem/media/${encodedPath}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'arraybuffer',
        timeout: 15000,
      },
    );

    return {
      buffer: Buffer.from(res.data),
      contentType:
        (res.headers?.['content-type'] as string | undefined) ||
        'application/octet-stream',
    };
  }

  /**
   * Rewrites a protected CHS `/uploads/...` URL to the public MCOM Links media
   * proxy. Non-Central URLs (Cloudinary, external CDNs) are returned unchanged.
   */
  centralMediaProxyUrl(rawUrl?: string | null): string | null {
    const value = String(rawUrl || '').trim();
    if (!value) return null;

    const marker = '/uploads/';
    const markerIndex = value.indexOf(marker);
    if (markerIndex === -1) return null;

    const relativePath = value
      .slice(markerIndex + marker.length)
      .split(/[?#]/)[0];
    const segments = relativePath.split('/').filter(Boolean);
    if (!segments.length) return null;
    if (
      segments.some(
        (segment) =>
          segment === '.' ||
          segment === '..' ||
          !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(segment),
      )
    ) {
      return null;
    }

    return `${this.apiPublicUrl()}/api/v1/mcom/media/${segments
      .map((segment) => encodeURIComponent(segment))
      .join('/')}`;
  }

  /** Public origin of the MCOM Links backend, used for mirrored media URLs. */
  private apiPublicUrl(): string {
    const configured =
      process.env.MCOM_LINKS_API_PUBLIC_URL ||
      process.env.UPLOADS_PUBLIC_BASE_URL ||
      process.env.API_PUBLIC_URL;
    if (configured) return configured.replace(/\/+$/, '');
    return `http://localhost:${process.env.PORT || 6007}`;
  }

  async refreshCentralToken(
    refreshToken: string,
  ): Promise<{ accessToken: string; expiresIn: number }> {
    const res = await axios.post(
      `${this.centralUrl()}/api/v1/auth/sso/token/refresh`,
      { refresh_token: refreshToken },
      { headers: { 'Content-Type': 'application/json' }, timeout: 15000 },
    );
    return {
      accessToken: res.data.accessToken,
      expiresIn: res.data.expiresIn || 3600,
    };
  }

  // ─── Server-to-Server HMAC signed data-sharing calls (Task 6) ──────────

  async callMcomSignedApi(endpoint: string, data: object): Promise<any> {
    const rawBody = JSON.stringify(data);
    const signature = crypto
      .createHmac('sha256', this.hmacSecret())
      .update(rawBody)
      .digest('hex');

    return axios.post(`${this.centralUrl()}${endpoint}`, data, {
      headers: {
        'Content-Type': 'application/json',
        'X-Mcom-Signature': `sha256=${signature}`,
        'X-Mcom-Client-ID': this.clientId(),
      },
      timeout: 15000,
    });
  }

  // ─── Local session helpers ─────────────────────────────────────────────

  private parsePermissions(raw?: string | null): Record<string, boolean> {
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  /**
   * Resolve whether the local database already grants MCOM Links access.
   *
   * Wallet purchases are settled entirely inside MCOM Links and do not create a
   * package in Central Hub, so Central's permission snapshot cannot be treated
   * as the only source of truth. Returns `null` when no local entitlement
   * records exist at all.
   */
  private async getLocalLinksEntitlement(
    userId: string,
  ): Promise<boolean | null> {
    const now = new Date();

    const membership = await this.prisma.membership.findUnique({
      where: { userId },
    });
    if (membership) {
      return (
        membership.isActive &&
        (!membership.expiresAt || new Date(membership.expiresAt) > now)
      );
    }

    const profile = await this.prisma.businessProfile.findUnique({
      where: { userId },
    });
    if (profile) {
      return (
        profile.subscriptionStatus === 'active' &&
        Boolean(profile.plan) &&
        profile.plan !== 'None' &&
        (!profile.planExpiresAt || new Date(profile.planExpiresAt) > now)
      );
    }

    return null;
  }

  /**
   * Merge Central Hub permissions with locally recorded entitlements. A paid
   * local membership must survive re-authentication even when Central Hub has
   * no matching package (e.g. MCOM Wallet purchases).
   */
  private async mergePermissionsWithLocalEntitlement(
    userId: string,
    centralPermissions?: Record<string, boolean> | null,
    storedPermissions?: Record<string, boolean> | null,
  ): Promise<Record<string, boolean>> {
    const entitlement = await this.getLocalLinksEntitlement(userId);
    const stored =
      storedPermissions ??
      this.parsePermissions(
        (
          await this.prisma.user.findUnique({
            where: { id: userId },
            select: { mcomPermissions: true },
          })
        )?.mcomPermissions,
      );

    // An active local membership/profile always wins. When there are no local
    // records, retain any explicitly granted flag (e.g. an admin override).
    const hasLocalAccess = entitlement ?? stored.canAccess_links === true;

    return hasLocalAccess
      ? { ...(centralPermissions || {}), canAccess_links: true }
      : { ...(centralPermissions || {}) };
  }

  /**
   * Returns a valid (non-expired) central access token for a local user,
   * transparently refreshing it when near expiry and persisting the new token.
   */
  async getValidCentralToken(userId: string): Promise<string> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.mcomAccessToken) {
      throw new UnauthorizedException('User is not linked to MCOM SSO');
    }

    let accessToken: string;
    try {
      accessToken = decryptToken(user.mcomAccessToken);
    } catch {
      throw new UnauthorizedException(
        'Stored MCOM token could not be decrypted',
      );
    }

    // Decode the JWT exp to decide whether a refresh is needed.
    const decoded = this.decodeJwtPayload(accessToken);
    const exp = decoded?.exp ? Number(decoded.exp) * 1000 : 0;
    const refreshed = !exp || exp - Date.now() < 60_000;

    if (refreshed) {
      if (!user.mcomRefreshToken) {
        throw new UnauthorizedException('Stored MCOM refresh token missing');
      }
      let refreshToken: string;
      try {
        refreshToken = decryptToken(user.mcomRefreshToken);
      } catch {
        throw new UnauthorizedException(
          'Stored MCOM refresh token could not be decrypted',
        );
      }
      const { accessToken: newAccessToken } =
        await this.refreshCentralToken(refreshToken);
      await this.prisma.user.update({
        where: { id: userId },
        data: { mcomAccessToken: encryptToken(newAccessToken) },
      });
      return newAccessToken;
    }

    return accessToken;
  }

  /**
   * Upserts a local user from Central Hub identity and returns a local JWT
   * session payload (matching the /auth/login response shape).
   */
  async linkUserFromCentral(
    userInfo: McomUserInfo,
    tokenSet: McomTokenSet,
    intent: 'business' | 'customer' = 'business',
  ) {
    // Agents, Account Managers, consultants, affiliates, partners and admins
    // all have their own surfaces elsewhere in the ecosystem. Only BUSINESS and
    // CUSTOMER identities may be provisioned here.
    if (!isAllowedLinksRole(userInfo.role)) {
      await this.auditIdentity('SSO_ROLE_REJECTED', userInfo, { intent });
      throw new ForbiddenException(
        'MCOM Links supports business and customer accounts only. Agents, Account Managers and affiliates should sign in to the 247GBS Affiliates dashboard. Admins should use the MCOM Links admin login.',
      );
    }

    const role = this.mapCentralRole(userInfo.role, userInfo.permissions);

    if (role === 'CUSTOMER' && !FEATURES.customerAccounts) {
      await this.auditIdentity('SSO_CUSTOMER_DISABLED', userInfo, { intent });
      throw new ForbiddenException(
        'Customer accounts are not enabled yet. You can continue browsing offers without signing in.',
      );
    }

    const email = userInfo.email?.toLowerCase() || '';
    const randomPassword = await hashPassword(
      crypto.randomBytes(32).toString('hex'),
    );

    // Match the canonical CHS identity first. Email is only a one-time bridge
    // for legacy same-role rows that were created before mcomUserId existed.
    const existingByMcom = await this.prisma.user.findUnique({
      where: { mcomUserId: userInfo.sub },
    });
    const existingByEmail = email
      ? await this.prisma.user.findUnique({ where: { email } })
      : null;

    if (existingByMcom && existingByMcom.role !== role) {
      await this.auditIdentity('SSO_ROLE_COLLISION', userInfo, {
        intent,
        existingUserId: existingByMcom.id,
        existingRole: existingByMcom.role,
      });
      throw new ForbiddenException(
        'This Central Hub identity is already linked to a different MCOM Links account type. Contact support.',
      );
    }

    if (existingByEmail) {
      if (existingByEmail.role === 'ADMIN') {
        throw new ForbiddenException(
          'Admin accounts must use the MCOM Links admin login, not Central Hub SSO.',
        );
      }
      if (existingByEmail.role !== role) {
        await this.auditIdentity('SSO_EMAIL_ROLE_COLLISION', userInfo, {
          intent,
          existingUserId: existingByEmail.id,
          existingRole: existingByEmail.role,
        });
        throw new ForbiddenException(
          'This email is already linked to a different MCOM Links account type. Contact support.',
        );
      }
      if (
        existingByEmail.mcomUserId &&
        existingByEmail.mcomUserId !== userInfo.sub
      ) {
        await this.auditIdentity('SSO_EMAIL_LINK_COLLISION', userInfo, {
          intent,
          existingUserId: existingByEmail.id,
        });
        throw new ForbiddenException(
          'This email is already linked to another Central Hub identity. Contact support.',
        );
      }
      if (
        existingByMcom &&
        existingByEmail.id !== existingByMcom.id
      ) {
        throw new ForbiddenException(
          'This Central Hub identity conflicts with an existing MCOM Links account. Contact support.',
        );
      }
    }

    const existing = existingByMcom ?? existingByEmail ?? null;

    // Central Hub does not know about every local purchase (notably MCOM Wallet
    // purchases, which never leave this platform). Preserve a paid local
    // entitlement across re-logins instead of letting the Central snapshot
    // revoke `canAccess_links`.
    let effectivePermissions: Record<string, boolean> = {
      ...(userInfo.permissions || {}),
    };
    if (role === 'BUSINESS' && existing) {
      effectivePermissions = await this.mergePermissionsWithLocalEntitlement(
        existing.id,
        userInfo.permissions,
        this.parsePermissions(existing.mcomPermissions),
      );
    }

    const baseData = {
      mcomUserId: userInfo.sub,
      name: userInfo.name || existing?.name || email,
      role,
      mcomAccessToken: encryptToken(tokenSet.accessToken),
      mcomRefreshToken: tokenSet.refreshToken
        ? encryptToken(tokenSet.refreshToken)
        : existing?.mcomRefreshToken ?? null,
      mcomPermissions: JSON.stringify(effectivePermissions),
    };

    let localUser;
    if (existing) {
      localUser = await this.prisma.user.update({
        where: { id: existing.id },
        data: {
          ...baseData,
          // Changing a verified email is allowed only when it is not owned by
          // another local user (the unique constraint is the final guard).
          email: email || existing.email,
        },
      });
    } else {
      localUser = await this.prisma.user.create({
        data: {
          ...baseData,
          email: email || `${userInfo.sub}@central.mcomsolutions.com`,
          password: randomPassword,
        },
      });
    }

    if (role === 'BUSINESS') {
      await this.linkBusinessProfile(localUser, userInfo, effectivePermissions);
    } else {
      await this.linkCustomerProfile(localUser, userInfo);
    }

    const tokens = issueSessionTokens(this.jwtService, {
      email: localUser.email,
      sub: localUser.id,
      role: localUser.role,
    });

    return {
      ...tokens,
      user: {
        id: localUser.id,
        email: localUser.email,
        name: localUser.name,
        role: localUser.role,
        mcomUserId: localUser.mcomUserId,
        mcomRole: userInfo.role,
        // Customers never receive business permissions.
        permissions: role === 'BUSINESS' ? effectivePermissions : {},
        membershipLevel:
          role === 'BUSINESS' ? userInfo.membershipLevel : undefined,
        membershipStatus:
          role === 'BUSINESS' ? userInfo.membershipStatus : undefined,
      },
    };
  }

  private async linkBusinessProfile(
    localUser: { id: string; name: string | null; email: string },
    userInfo: McomUserInfo,
    effectivePermissions?: Record<string, boolean>,
  ) {
    // Ensure BusinessProfile exists and reflects any active packages from Central
    const linksPackage = (userInfo.packages || []).find(
      (p: any) => p.platform === 'links' && p.status === 'active',
    );
    // `effectivePermissions` includes entitlements settled locally (wallet
    // purchases), so a re-login cannot downgrade a paid business to planless.
    const hasLinksAccess =
      linksPackage || effectivePermissions?.canAccess_links === true;
    if (hasLinksAccess) {
      await this.prisma.businessProfile.upsert({
        where: { userId: localUser.id },
        create: {
          userId: localUser.id,
          name: localUser.name || 'My Business',
          description: 'Business Profile',
          contactEmail: localUser.email,
          plan: linksPackage?.packageName || 'Active',
          subscriptionStatus: 'active',
          planExpiresAt: linksPackage?.expiresAt
            ? new Date(linksPackage.expiresAt)
            : undefined,
        },
        update: {
          plan: linksPackage?.packageName || undefined,
          subscriptionStatus: 'active',
          planExpiresAt: linksPackage?.expiresAt
            ? new Date(linksPackage.expiresAt)
            : undefined,
        },
      });
    }

    // Reuse the canonical CHS business data on every SSO (P1-03).
    await this.syncBusinessProfile(localUser.id, userInfo);
  }

  private async linkCustomerProfile(
    localUser: { id: string; name: string | null; email: string },
    userInfo: McomUserInfo,
  ) {
    const displayName =
      userInfo.name || localUser.name || localUser.email.split('@')[0];

    await this.prisma.customerProfile.upsert({
      where: { userId: localUser.id },
      create: {
        userId: localUser.id,
        chsCustomerId: userInfo.sub,
        displayName,
        lastLoginAt: new Date(),
      },
      update: {
        chsCustomerId: userInfo.sub,
        displayName,
        lastLoginAt: new Date(),
      },
    });
  }

  private async auditIdentity(
    action: string,
    userInfo: McomUserInfo,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          actorRole: (userInfo.role || 'UNKNOWN').toUpperCase(),
          action,
          entityType: 'CHS_IDENTITY',
          entityId: userInfo.sub,
          metadata: JSON.stringify({
            email: userInfo.email,
            ...metadata,
          }),
        },
      });
    } catch (error) {
      this.logger.warn(
        `Failed to audit ${action}: ${(error as Error).message}`,
      );
    }
  }

  /**
   * Reuse the canonical CHS business profile instead of asking the business to
   * enter the same data again. Called during SSO and by the explicit sync
   * endpoint. Only fields present in the CHS payload are written.
   */
  async syncBusinessProfile(
    userId: string,
    userInfo: McomUserInfo,
  ): Promise<void> {
    const bp = (userInfo.businessProfile ?? {}) as Record<string, any>;
    const location = (userInfo.location ?? {}) as Record<string, any>;

    const now = new Date();
    const data: Record<string, any> = {
      chsAccountId: userInfo.sub,
      centralSyncAttemptedAt: now,
      centralSyncedAt: now,
      centralSyncError: null,
    };

    const name = bp.businessName ?? userInfo.name;
    if (name) data.name = name;
    if (bp.description) data.description = bp.description;
    if (bp.logoUrl) {
      data.logoUrl =
        this.centralMediaProxyUrl(bp.logoUrl) ?? bp.logoUrl;
    }
    if (bp.email ?? userInfo.email) data.contactEmail = bp.email ?? userInfo.email;
    if (bp.phone ?? userInfo.phone) data.contactPhone = bp.phone ?? userInfo.phone;
    if (bp.address) data.address = bp.address;

    const postcode = bp.postcode ?? userInfo.postcode ?? location.postcode;
    if (postcode) data.postcode = postcode;
    const city = bp.city?.name ?? location.city ?? userInfo.city;
    if (city) data.city = city;
    const borough = bp.borough?.name ?? location.borough;
    if (borough) data.borough = borough;
    const highStreetId = bp.highStreetId ?? location.highStreetId;
    if (highStreetId) {
      try {
        // Central Hub owns the high street hierarchy. Mirror the selected
        // high street locally before using it as a foreign key, otherwise a
        // business with a Central-assigned high street cannot sign in.
        const localHighStreet =
          await this.geography.ensureLocalHighStreet(highStreetId);
        data.highStreetId = localHighStreet.id;
      } catch (error) {
        this.logger.warn(
          `Could not link Central high street "${highStreetId}" to a local record: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    await this.prisma.businessProfile.updateMany({
      where: { userId },
      data,
    });
  }

  /**
   * Records a failed background/manual location sync so admins can see the
   * latest error without the scheduler hammering Central Hub.
   */
  async recordBusinessSyncFailure(userId: string, error: unknown) {
    const message =
      error instanceof Error ? error.message : String(error ?? 'Unknown error');
    await this.prisma.businessProfile.updateMany({
      where: { userId },
      data: {
        centralSyncAttemptedAt: new Date(),
        centralSyncError: message.slice(0, 500),
      },
    });
  }

  /**
   * Mirrors a CHS customer profile into the optional local customer surface.
   * MCOM Links does not own the canonical customer record; this keeps the
   * display name/avatar in step after a `profile.updated` event.
   */
  async syncCustomerProfile(
    userId: string,
    userInfo: McomUserInfo,
  ): Promise<void> {
    const displayName =
      userInfo.name ||
      [userInfo.firstName, userInfo.lastName].filter(Boolean).join(' ') ||
      userInfo.email?.split('@')[0] ||
      null;
    const avatarUrl =
      (userInfo.avatarUrl as string | undefined) ??
      (userInfo.businessProfile?.logoUrl as string | undefined) ??
      null;

    await this.prisma.customerProfile.upsert({
      where: { userId },
      create: {
        userId,
        chsCustomerId: userInfo.sub,
        displayName,
        avatarUrl,
        lastLoginAt: new Date(),
      },
      update: {
        chsCustomerId: userInfo.sub,
        displayName: displayName ?? undefined,
        avatarUrl: avatarUrl ?? undefined,
        lastLoginAt: new Date(),
      },
    });
  }

  private mapCentralRole(
    centralRole: string,
    _permissions: Record<string, boolean>,
  ): 'BUSINESS' | 'CUSTOMER' {
    const role = centralRole.toUpperCase();
    if (role === 'BUSINESS') return 'BUSINESS';
    if (role === 'CUSTOMER') return 'CUSTOMER';
    // Defense in depth: callers must validate with isAllowedLinksRole first.
    throw new ForbiddenException(
      'MCOM Links only supports business and customer accounts.',
    );
  }

  async syncPermissions(
    userId: string,
    permissions: Record<string, boolean>,
  ): Promise<Record<string, boolean>> {
    const merged = await this.mergePermissionsWithLocalEntitlement(
      userId,
      permissions,
    );

    await this.prisma.user.update({
      where: { id: userId },
      data: { mcomPermissions: JSON.stringify(merged) },
    });

    return merged;
  }

  private decodeJwtPayload(token: string): Record<string, any> | null {
    try {
      const payload = token.split('.')[1];
      if (!payload) return null;
      return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    } catch {
      return null;
    }
  }
}
