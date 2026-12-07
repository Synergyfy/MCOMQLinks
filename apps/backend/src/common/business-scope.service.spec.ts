import { ForbiddenException } from '@nestjs/common';
import { BusinessScopeService } from './business-scope.service';

describe('BusinessScopeService (object-level authorization)', () => {
  function createService() {
    const prisma: any = {
      businessProfile: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
      },
    };
    return { service: new BusinessScopeService(prisma), prisma };
  }

  it('lets an admin access any business', async () => {
    const { service, prisma } = createService();
    await service.assertBusinessAccess(
      { id: 'admin-1', role: 'ADMIN' },
      'biz-1',
    );
    expect(prisma.businessProfile.findFirst).not.toHaveBeenCalled();
  });

  it('lets a business access its own profile', async () => {
    const { service, prisma } = createService();
    prisma.businessProfile.findFirst.mockResolvedValue({ id: 'biz-1' });

    await service.assertBusinessAccess(
      { id: 'user-1', role: 'BUSINESS' },
      'biz-1',
    );

    expect(prisma.businessProfile.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'biz-1', userId: 'user-1' },
      }),
    );
  });

  it('blocks a business from another business', async () => {
    const { service, prisma } = createService();
    prisma.businessProfile.findFirst.mockResolvedValue(null);

    await expect(
      service.assertBusinessAccess(
        { id: 'user-1', role: 'BUSINESS' },
        'biz-2',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it.each(['AGENT', 'ACCOUNT_MANAGER', 'CONSULTANT', 'CUSTOMER'])(
    'blocks the non-business role %s',
    async (role) => {
      const { service } = createService();

      await expect(
        service.assertBusinessAccess({ id: 'user-1', role }, 'biz-1'),
      ).rejects.toBeInstanceOf(ForbiddenException);
    },
  );
});
