import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { OffersService } from './offers.service';

describe('OffersService (Phase 0 ownership and status rules)', () => {
  const profile = { id: 'biz-1', name: 'Bella Boutique' };

  function createService(overrides: Partial<any> = {}) {
    const prisma: any = {
      businessProfile: {
        findUnique: jest.fn().mockResolvedValue(profile),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      offer: {
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockImplementation(async ({ data }) => ({ id: 'offer-1', ...data })),
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue(null),
        update: jest.fn().mockImplementation(async ({ data }) => ({ id: 'offer-1', ...data })),
        delete: jest.fn(),
      },
      activity: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      ...overrides,
    };
    const purchase: any = {
      getActiveMembership: jest.fn().mockResolvedValue(null),
    };
    return { service: new OffersService(prisma, purchase), prisma, purchase };
  }

  const validDto = {
    headline: '10% off',
    description: 'A test offer',
    imageUrl: 'https://example.com/image.jpg',
    endDate: '2030-01-01T00:00:00.000Z',
    status: 'submitted' as const,
  };

  it('creates offers with the resolved businessId and allows submitted status', async () => {
    const { service, prisma } = createService();

    await service.create('user-1', validDto as any);

    expect(prisma.offer.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        businessId: 'biz-1',
        businessName: 'Bella Boutique',
        status: 'submitted',
        headline: '10% off',
      }),
    });
  });

  it('rejects business attempts to self-approve on create', async () => {
    const { service, prisma } = createService();

    await expect(
      service.create('user-1', { ...validDto, status: 'approved' } as any),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.offer.create).not.toHaveBeenCalled();
  });

  it('scopes reads by businessId (with legacy name fallback)', async () => {
    const { service, prisma } = createService();

    await service.findAll('user-1');

    expect(prisma.offer.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: [
            { businessId: 'biz-1' },
            { businessId: null, businessName: 'Bella Boutique' },
          ],
        }),
      }),
    );
  });

  it('rejects access to another business offer even if the name matches', async () => {
    const { service, prisma } = createService();
    prisma.offer.findUnique.mockResolvedValue({
      id: 'offer-1',
      businessId: 'biz-other',
      businessName: 'Bella Boutique',
    });

    await expect(service.findOne('user-1', 'offer-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('does not allow a business to set an admin-only status on update', async () => {
    const { service, prisma } = createService();
    prisma.offer.findUnique.mockResolvedValue({
      id: 'offer-1',
      businessId: 'biz-1',
      businessName: 'Bella Boutique',
    });

    await expect(
      service.update('user-1', 'offer-1', { status: 'approved' } as any),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
