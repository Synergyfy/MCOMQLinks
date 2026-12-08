import { ForbiddenException } from '@nestjs/common';
import {
  isAllowedLinksRole,
  McomCentralService,
} from './central.service';
import { FEATURES } from '../../config/feature-flags';

describe('McomCentralService (business and customer SSO gate)', () => {
  function createService(existingUser: any = null) {
    const prisma: any = {
      user: {
        findUnique: jest.fn().mockResolvedValue(existingUser),
        findFirst: jest.fn().mockResolvedValue(existingUser),
        update: jest.fn().mockImplementation(({ data }) => ({
          id: existingUser?.id ?? 'user-1',
          ...data,
        })),
        create: jest.fn().mockImplementation(({ data }) => ({
          id: 'user-1',
          ...data,
        })),
      },
      businessProfile: {
        upsert: jest.fn(),
        updateMany: jest.fn(),
        findUnique: jest.fn().mockResolvedValue(null),
      },
      membership: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      customerProfile: {
        upsert: jest.fn(),
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({}),
      },
    };
    const jwt: any = { sign: jest.fn().mockReturnValue('token') };
    const geography: any = { ensureLocalHighStreet: jest.fn() };
    return {
      service: new McomCentralService(prisma, jwt, geography),
      prisma,
    };
  }

  afterEach(() => {
    FEATURES.customerAccounts = false;
  });

  const tokenSet = {
    accessToken: 'access',
    refreshToken: 'refresh',
    expiresIn: 3600,
  };

  it('allows BUSINESS and CUSTOMER through the Central Hub gate', () => {
    expect(isAllowedLinksRole('BUSINESS')).toBe(true);
    expect(isAllowedLinksRole('business')).toBe(true);
    expect(isAllowedLinksRole('CUSTOMER')).toBe(true);
    expect(isAllowedLinksRole('customer')).toBe(true);
  });

  it.each([
    'AGENT',
    'CONSULTANT',
    'ACCOUNT_MANAGER',
    'PARTNER',
    'ADMIN',
  ])('rejects %s at the Central Hub gate', (role) => {
    expect(isAllowedLinksRole(role)).toBe(false);
  });

  it('refuses to provision an agent identity as a local user', async () => {
    const { service, prisma } = createService();

    await expect(
      service.linkUserFromCentral(
        {
          sub: 'central-1',
          email: 'agent@example.com',
          role: 'AGENT',
          name: 'Field Agent',
          membershipLevel: '',
          membershipStatus: '',
          permissions: {},
          packages: [],
        },
        tokenSet,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('refuses to let a local admin sign in through Central Hub', async () => {
    const { service } = createService({ id: 'admin-1', role: 'ADMIN' });

    await expect(
      service.linkUserFromCentral(
        {
          sub: 'central-1',
          email: 'admin@example.com',
          role: 'BUSINESS',
          name: 'Admin',
          membershipLevel: '',
          membershipStatus: '',
          permissions: {},
          packages: [],
        },
        tokenSet,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refuses customer sign-in while the feature flag is disabled', async () => {
    const { service } = createService();

    await expect(
      service.linkUserFromCentral(
        {
          sub: 'customer-1',
          email: 'customer@example.com',
          role: 'CUSTOMER',
          name: 'Customer',
          membershipLevel: '',
          membershipStatus: '',
          permissions: {},
          packages: [],
        },
        tokenSet,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('creates a customer profile and never a business profile', async () => {
    FEATURES.customerAccounts = true;
    const { service, prisma } = createService();

    await service.linkUserFromCentral(
      {
        sub: 'customer-1',
        email: 'customer@example.com',
        role: 'CUSTOMER',
        name: 'Customer',
        membershipLevel: '',
        membershipStatus: '',
        permissions: {},
        packages: [],
      },
      tokenSet,
    );

    expect(prisma.customerProfile.upsert).toHaveBeenCalled();
    expect(prisma.businessProfile.upsert).not.toHaveBeenCalled();
  });

  it('rejects a cross-role email collision instead of merging identities', async () => {
    FEATURES.customerAccounts = true;
    const { service, prisma } = createService({
      id: 'business-1',
      role: 'BUSINESS',
      email: 'shared@example.com',
      mcomUserId: 'business-central',
    });
    prisma.user.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'business-1',
        role: 'BUSINESS',
        email: 'shared@example.com',
        mcomUserId: 'business-central',
      });

    await expect(
      service.linkUserFromCentral(
        {
          sub: 'customer-central',
          email: 'shared@example.com',
          role: 'CUSTOMER',
          name: 'Customer',
          membershipLevel: '',
          membershipStatus: '',
          permissions: {},
          packages: [],
        },
        tokenSet,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('keeps paid local membership access when re-authenticating via Central Hub', async () => {
    const existing = {
      id: 'business-1',
      role: 'BUSINESS',
      email: 'paid@example.com',
      mcomUserId: 'central-paid',
      // Central's snapshot does not know about the local wallet purchase.
      mcomPermissions: JSON.stringify({ canAccessMall: true }),
    };
    const { service, prisma } = createService(existing);
    prisma.membership.findUnique.mockResolvedValue({
      isActive: true,
      expiresAt: new Date(Date.now() + 30 * 86400000),
    });

    const result = await service.linkUserFromCentral(
      {
        sub: 'central-paid',
        email: 'paid@example.com',
        role: 'BUSINESS',
        name: 'Paid Business',
        membershipLevel: '',
        membershipStatus: '',
        permissions: { canAccessMall: true },
        packages: [],
      },
      tokenSet,
    );

    expect(result.user.permissions).toMatchObject({
      canAccessMall: true,
      canAccess_links: true,
    });
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          mcomPermissions: expect.stringContaining('"canAccess_links":true'),
        }),
      }),
    );
  });

  it('does not grant access when the local membership has expired', async () => {
    const existing = {
      id: 'business-1',
      role: 'BUSINESS',
      email: 'expired@example.com',
      mcomUserId: 'central-expired',
      mcomPermissions: JSON.stringify({ canAccess_links: true }),
    };
    const { service, prisma } = createService(existing);
    prisma.membership.findUnique.mockResolvedValue({
      isActive: true,
      expiresAt: new Date(Date.now() - 86400000),
    });

    const result = await service.linkUserFromCentral(
      {
        sub: 'central-expired',
        email: 'expired@example.com',
        role: 'BUSINESS',
        name: 'Expired Business',
        membershipLevel: '',
        membershipStatus: '',
        permissions: { canAccessMall: true },
        packages: [],
      },
      tokenSet,
    );

    expect(result.user.permissions).not.toHaveProperty('canAccess_links');
  });

  it('preserves a Central-granted links permission on a new session', async () => {
    const { service } = createService();

    const result = await service.linkUserFromCentral(
      {
        sub: 'central-new',
        email: 'new@example.com',
        role: 'BUSINESS',
        name: 'New Business',
        membershipLevel: '',
        membershipStatus: '',
        permissions: { canAccess_links: true },
        packages: [],
      },
      tokenSet,
    );

    expect(result.user.permissions).toMatchObject({
      canAccess_links: true,
    });
  });
});
