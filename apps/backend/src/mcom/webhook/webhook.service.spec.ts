import { WebhookService } from './webhook.service';

describe('WebhookService', () => {
  const prisma: any = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    businessProfile: {
      upsert: jest.fn(),
      updateMany: jest.fn(),
    },
    customerProfile: {
      updateMany: jest.fn(),
    },
    plan: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
    mcomWebhookEvent: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn((operations: Promise<unknown>[]) =>
      Promise.all(operations),
    ),
  };

  const central: any = {
    fetchEcosystemProfile: jest.fn(),
    syncBusinessProfile: jest.fn(),
    syncCustomerProfile: jest.fn(),
  };

  let service: WebhookService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.mcomWebhookEvent.findUnique.mockResolvedValue(null);
    prisma.mcomWebhookEvent.upsert.mockResolvedValue({});
    prisma.mcomWebhookEvent.update.mockResolvedValue({});
    prisma.user.update.mockResolvedValue({});
    prisma.businessProfile.upsert.mockResolvedValue({});
    prisma.businessProfile.updateMany.mockResolvedValue({ count: 1 });
    prisma.customerProfile.updateMany.mockResolvedValue({ count: 1 });
    prisma.$transaction.mockImplementation((operations: Promise<unknown>[]) =>
      Promise.all(operations),
    );
    service = new WebhookService(prisma, central);
  });

  it('pulls and applies a business profile on profile.updated', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'local-1',
      email: 'owner@acme.test',
      name: 'Acme',
      role: 'BUSINESS',
    });
    const profile = {
      sub: 'usr_1',
      role: 'BUSINESS',
      name: 'Acme Ltd',
      businessProfile: { businessName: 'Acme Ltd' },
    };
    central.fetchEcosystemProfile.mockResolvedValue(profile);

    await service.handleProfileEvent({
      event: 'profile.updated',
      data: { eventId: 'evt-1', userId: 'usr_1' },
    });

    expect(central.fetchEcosystemProfile).toHaveBeenCalledWith('usr_1');
    expect(central.syncBusinessProfile).toHaveBeenCalledWith(
      'local-1',
      profile,
    );
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'local-1' },
      data: { name: 'Acme Ltd' },
    });
    expect(prisma.mcomWebhookEvent.update).toHaveBeenCalledWith({
      where: { eventId: 'evt-1' },
      data: {
        status: 'processed',
        processedAt: expect.any(Date),
        error: null,
      },
    });
  });

  it('ignores an already-processed profile event', async () => {
    prisma.mcomWebhookEvent.findUnique.mockResolvedValue({
      status: 'processed',
    });

    await service.handleProfileEvent({
      event: 'profile.updated',
      data: { eventId: 'evt-1', userId: 'usr_1' },
    });

    expect(central.fetchEcosystemProfile).not.toHaveBeenCalled();
  });

  it('marks a business suspended on profile.deleted', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'local-1',
      mcomPermissions: JSON.stringify({ canAccess_links: true }),
    });

    await service.handleProfileEvent({
      event: 'profile.deleted',
      data: { eventId: 'evt-2', userId: 'usr_1' },
    });

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'local-1' },
      data: {
        mcomPermissions: '{}',
        autoRenew: false,
      },
    });
    expect(prisma.businessProfile.updateMany).toHaveBeenCalledWith({
      where: { userId: 'local-1' },
      data: { status: 'suspended', subscriptionStatus: 'suspended' },
    });
  });

  it('activates the mapped local plan on membership.updated', async () => {
    prisma.user.findUnique.mockImplementation(({ where }: any) =>
      Promise.resolve(
        where.mcomUserId
          ? { id: 'local-1', email: 'owner@acme.test', name: 'Acme' }
          : { mcomPermissions: null },
      ),
    );
    prisma.plan.findUnique.mockResolvedValue({
      id: 'plan-1',
      name: 'Links Pro',
    });

    await service.handleMembershipEvent({
      event: 'membership.updated',
      data: {
        eventId: 'evt-3',
        userId: 'usr_1',
        membership: {
          planId: 'plan-1',
          planName: 'Links Pro',
          status: 'active',
          expiresAt: '2027-01-01T00:00:00.000Z',
        },
        package: {
          platform: 'MCOM Links',
          packageName: 'Links Pro',
          externalPlanId: 'plan-1',
          status: 'active',
          expiresAt: '2027-01-01T00:00:00.000Z',
        },
      },
    });

    expect(prisma.businessProfile.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'local-1' },
        update: expect.objectContaining({
          activePlanId: 'plan-1',
          plan: 'Links Pro',
          subscriptionStatus: 'active',
        }),
      }),
    );
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'local-1' },
      data: {
        autoRenew: true,
        mcomPermissions: JSON.stringify({ canAccess_links: true }),
      },
    });
  });

  it('downgrades to the default plan on an expired membership', async () => {
    prisma.user.findUnique.mockImplementation(({ where }: any) =>
      Promise.resolve(
        where.mcomUserId
          ? { id: 'local-1', email: 'owner@acme.test', name: 'Acme' }
          : { mcomPermissions: JSON.stringify({ canAccess_links: true }) },
      ),
    );
    prisma.plan.findFirst.mockResolvedValue({
      id: 'free',
      name: 'Free',
      isDefault: true,
    });

    await service.handleMembershipEvent({
      event: 'membership.updated',
      data: {
        eventId: 'evt-4',
        userId: 'usr_1',
        membership: { planName: 'Links Pro', status: 'expired' },
        package: {
          platform: 'MCOM Links',
          packageName: 'Links Pro',
          status: 'expired',
        },
      },
    });

    expect(prisma.businessProfile.updateMany).toHaveBeenCalledWith({
      where: { userId: 'local-1' },
      data: {
        activePlanId: 'free',
        plan: 'Free',
        planExpiresAt: null,
        subscriptionStatus: 'expired',
      },
    });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'local-1' },
      data: {
        autoRenew: false,
        mcomPermissions: JSON.stringify({}),
      },
    });
  });
});
