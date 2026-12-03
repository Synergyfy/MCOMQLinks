import { BadRequestException } from '@nestjs/common';
import { BusinessService } from './business.service';

describe('BusinessService (Phase 1 ownership and workflow)', () => {
  const businessUser = {
    id: 'user-1',
    role: 'BUSINESS',
    name: 'Bella',
  };

  function createService(overrides: Partial<any> = {}) {
    const prisma: any = {
      businessProfile: {
        findUnique: jest.fn().mockResolvedValue({ id: 'biz-1' }),
      },
      promotionalItem: {
        create: jest
          .fn()
          .mockImplementation(async ({ data }) => ({ id: 'promo-1', ...data })),
        findUnique: jest.fn(),
        update: jest
          .fn()
          .mockImplementation(async ({ data }) => ({ id: 'promo-1', ...data })),
      },
      approval: {
        create: jest.fn().mockResolvedValue({}),
      },
      user: {
        findMany: jest.fn().mockResolvedValue([{ id: 'admin-1' }]),
      },
      campaignRequest: {
        findUnique: jest.fn(),
        update: jest
          .fn()
          .mockImplementation(async ({ data }) => ({ id: 'cr-1', ...data })),
      },
      ...overrides,
    };

    const scope: any = {
      isBusiness: jest.fn().mockImplementation((u) => u.role === 'BUSINESS'),
      resolveBusinessId: jest.fn().mockResolvedValue('biz-1'),
      assertBusinessAccess: jest.fn().mockResolvedValue(undefined),
    };
    const audit: any = { record: jest.fn().mockResolvedValue(undefined) };
    const notifications: any = {
      create: jest.fn().mockResolvedValue(undefined),
      createMany: jest.fn().mockResolvedValue(undefined),
    };

    return {
      service: new BusinessService(prisma, scope, audit, notifications),
      prisma,
      scope,
      audit,
      notifications,
    };
  }

  it('creates a promotion as a draft owned by the resolved business', async () => {
    const { service, prisma, audit } = createService();

    await service.createPromotion(businessUser as any, {
      itemType: 'COUPON',
      title: '£10 off',
      coupon: { code: 'TENOFF' },
    } as any);

    expect(prisma.promotionalItem.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          businessId: 'biz-1',
          status: 'draft',
          createdById: 'user-1',
          coupon: { create: expect.objectContaining({ code: 'TENOFF' }) },
        }),
      }),
    );
    expect(audit.record).toHaveBeenCalled();
  });

  it('ignores a client-supplied businessId and always uses the session business', async () => {
    const { service, prisma } = createService();

    await service.createPromotion(businessUser as any, {
      businessId: 'biz-2',
      itemType: 'OFFER',
      title: 'Scoped correctly',
    } as any);

    expect(prisma.promotionalItem.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ businessId: 'biz-1' }),
      }),
    );
  });

  it('submits a draft and records an approval request', async () => {
    const { service, prisma, notifications } = createService();
    prisma.promotionalItem.findUnique.mockResolvedValue({
      id: 'promo-1',
      title: 'Spring offer',
      status: 'draft',
      businessId: 'biz-1',
      business: { name: 'Bella' },
      preparedByAgentId: null,
    });
    prisma.promotionalItem.update.mockResolvedValue({
      id: 'promo-1',
      status: 'submitted',
    });

    await service.submitPromotion(businessUser as any, 'promo-1');

    expect(prisma.promotionalItem.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'submitted' }) }),
    );
    expect(prisma.approval.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          entityType: 'PROMOTIONAL_ITEM',
          entityId: 'promo-1',
          status: 'pending',
        }),
      }),
    );
    expect(notifications.createMany).toHaveBeenCalled();
  });

  it('blocks resubmitting content that is already approved', async () => {
    const { service, prisma } = createService();
    prisma.promotionalItem.findUnique.mockResolvedValue({
      id: 'promo-1',
      status: 'approved',
      businessId: 'biz-1',
      business: { name: 'Bella' },
    });

    await expect(
      service.submitPromotion(businessUser as any, 'promo-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('blocks editing approved content and requires a change request', async () => {
    const { service, prisma } = createService();
    prisma.promotionalItem.findUnique.mockResolvedValue({
      id: 'promo-1',
      status: 'approved',
      businessId: 'biz-1',
      offerDetail: null,
      coupon: null,
    });

    await expect(
      service.updatePromotion(businessUser as any, 'promo-1', {
        title: 'New title',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('submits a campaign request and notifies admins', async () => {
    const { service, prisma, notifications } = createService();
    prisma.campaignRequest.findUnique.mockResolvedValue({
      id: 'cr-1',
      status: 'draft',
      businessId: 'biz-1',
      title: 'Spring weekend',
    });
    prisma.campaignRequest.update.mockResolvedValue({
      id: 'cr-1',
      status: 'submitted',
    });

    await service.submitCampaignRequest(businessUser as any, 'cr-1');

    expect(prisma.campaignRequest.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'submitted' }) }),
    );
    expect(notifications.createMany).toHaveBeenCalled();
  });
});
