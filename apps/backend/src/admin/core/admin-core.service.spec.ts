import { BadRequestException } from '@nestjs/common';
import { AdminCoreService } from './admin-core.service';

describe('AdminCoreService (Phase 1 review and assignment rules)', () => {
  const admin = { id: 'admin-1', role: 'ADMIN', name: 'Admin' };

  function createService(overrides: Partial<any> = {}) {
    const prisma: any = {
      promotionalItem: {
        findUnique: jest.fn(),
        update: jest
          .fn()
          .mockImplementation(async ({ data }) => ({ id: 'promo-1', ...data })),
      },
      approval: {
        findFirst: jest.fn().mockResolvedValue({ id: 'approval-1' }),
        update: jest.fn().mockResolvedValue({}),
        create: jest.fn().mockResolvedValue({}),
      },
      businessProfile: {
        findUnique: jest.fn().mockResolvedValue({ userId: 'biz-user' }),
      },
      offer: {
        create: jest.fn().mockResolvedValue({ id: 'offer-1' }),
        update: jest.fn().mockResolvedValue({}),
      },
      user: {
        findUnique: jest.fn(),
      },
      businessAssignment: {
        upsert: jest.fn().mockImplementation(async ({ create }) => ({ id: 'a-1', ...create })),
        updateMany: jest.fn().mockResolvedValue({}),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      task: {
        findUnique: jest.fn(),
        update: jest.fn().mockImplementation(async ({ data }) => ({ id: 'task-1', ...data })),
      },
      taskSubmission: {
        updateMany: jest.fn().mockResolvedValue({}),
      },
      auditLog: { create: jest.fn() },
      ...overrides,
    };
    const audit: any = { record: jest.fn().mockResolvedValue(undefined) };
    const notifications: any = {
      create: jest.fn().mockResolvedValue(undefined),
      createMany: jest.fn().mockResolvedValue(undefined),
    };
    const projection: any = {
      project: jest.fn().mockResolvedValue('offer-1'),
    };
    const rotatorCache: any = {
      invalidateAll: jest.fn(),
      invalidate: jest.fn(),
    };
    return {
      service: new AdminCoreService(
        prisma,
        audit,
        notifications,
        projection,
        rotatorCache,
      ),
      prisma,
      audit,
      notifications,
      projection,
      rotatorCache,
    };
  }

  it('approves a submitted promotion, records the decision and projects it to Offer', async () => {
    const { service, prisma, notifications, projection } = createService();
    prisma.promotionalItem.findUnique.mockResolvedValue({
      id: 'promo-1',
      businessId: 'biz-1',
      business: { name: 'Bella' },
      itemType: 'OFFER',
      title: 'Spring offer',
      shortDescription: '20% off',
      imageUrl: null,
      destinationUrl: 'https://example.com',
      ctaType: 'claim',
      startDate: new Date(),
      endDate: null,
      legacyOfferId: null,
      coupon: null,
      offerDetail: null,
      status: 'submitted',
      preparedByAgentId: null,
    });

    await service.decidePromotion(admin as any, 'promo-1', {
      status: 'approved',
      notes: 'Looks good',
    });

    expect(prisma.promotionalItem.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'approved' }),
      }),
    );
    expect(prisma.approval.update).toHaveBeenCalled();
    expect(projection.project).toHaveBeenCalledWith('promo-1');
    expect(notifications.create).toHaveBeenCalled();
  });

  it('blocks an invalid promotion decision', async () => {
    const { service, prisma } = createService();
    prisma.promotionalItem.findUnique.mockResolvedValue({
      id: 'promo-1',
      businessId: 'biz-1',
      business: { name: 'Bella' },
      status: 'draft',
      title: 'Draft offer',
      coupon: null,
      offerDetail: null,
    });

    await expect(
      service.decidePromotion(admin as any, 'promo-1', {
        status: 'approved',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });


  it('pauses an approved promotion and withdraws the live offer', async () => {
    const { service, prisma } = createService();
    prisma.promotionalItem.findUnique.mockResolvedValue({
      id: 'promo-1',
      businessId: 'biz-1',
      business: { name: 'Bella' },
      title: 'Spring offer',
      status: 'approved',
      legacyOfferId: 'offer-1',
    });
    prisma.promotionalItem.update.mockResolvedValue({
      id: 'promo-1',
      status: 'paused',
    });

    await service.pausePromotion(admin as any, 'promo-1', 'Content review');

    expect(prisma.promotionalItem.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'paused',
          pauseReason: 'Content review',
        }),
      }),
    );
    expect(prisma.offer.update).toHaveBeenCalledWith({
      where: { id: 'offer-1' },
      data: { status: 'paused' },
    });
  });

  it('resumes a paused promotion and restores the live offer', async () => {
    const { service, prisma } = createService();
    prisma.promotionalItem.findUnique.mockResolvedValue({
      id: 'promo-1',
      businessId: 'biz-1',
      business: { name: 'Bella' },
      title: 'Spring offer',
      status: 'paused',
      legacyOfferId: 'offer-1',
    });
    prisma.promotionalItem.update.mockResolvedValue({
      id: 'promo-1',
      status: 'active',
    });

    await service.resumePromotion(admin as any, 'promo-1');

    expect(prisma.promotionalItem.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'active' }),
      }),
    );
    expect(prisma.offer.update).toHaveBeenCalledWith({
      where: { id: 'offer-1' },
      data: { status: 'approved' },
    });
  });

});
