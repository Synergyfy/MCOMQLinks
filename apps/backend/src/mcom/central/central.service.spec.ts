import { ForbiddenException } from '@nestjs/common';
import {
  isAllowedLinksRole,
  McomCentralService,
} from './central.service';

describe('McomCentralService (business-only SSO gate)', () => {
  function createService(existingUser: any = null) {
    const prisma: any = {
      user: {
        findFirst: jest.fn().mockResolvedValue(existingUser),
        update: jest.fn(),
        create: jest.fn(),
      },
      businessProfile: {
        upsert: jest.fn(),
      },
    };
    const jwt: any = { sign: jest.fn().mockReturnValue('token') };
    return { service: new McomCentralService(prisma, jwt), prisma };
  }

  const tokenSet = {
    accessToken: 'access',
    refreshToken: 'refresh',
    expiresIn: 3600,
  };

  it('allows BUSINESS through the Central Hub gate', () => {
    expect(isAllowedLinksRole('BUSINESS')).toBe(true);
    expect(isAllowedLinksRole('business')).toBe(true);
  });

  it.each([
    'AGENT',
    'CONSULTANT',
    'ACCOUNT_MANAGER',
    'PARTNER',
    'CUSTOMER',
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
});
