import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { hashPassword } from './password.util';

describe('AuthService (Phase 0 login policy)', () => {
  const jwt: any = {
    sign: jest.fn().mockReturnValue('signed-token'),
  };

  async function buildUser(role: string) {
    return {
      id: 'user-1',
      email: `${role.toLowerCase()}@example.com`,
      password: await hashPassword('password123'),
      name: 'Test User',
      role,
      postalCode: null,
    };
  }

  it('allows ADMIN email/password login', async () => {
    const user = await buildUser('ADMIN');
    const prisma: any = {
      user: { findUnique: jest.fn().mockResolvedValue(user) },
    };
    const service = new AuthService(jwt, prisma);

    const result = await service.login({
      email: user.email,
      password: 'password123',
    });

    expect(result.access_token).toBe('signed-token');
    expect(result.user.role).toBe('ADMIN');
    expect(jwt.sign).toHaveBeenCalled();
  });

  it('blocks BUSINESS email/password login (SSO required)', async () => {
    const user = await buildUser('BUSINESS');
    const prisma: any = {
      user: { findUnique: jest.fn().mockResolvedValue(user) },
    };
    const service = new AuthService(jwt, prisma);

    await expect(
      service.login({ email: user.email, password: 'password123' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects invalid credentials before role checks', async () => {
    const user = await buildUser('ADMIN');
    const prisma: any = {
      user: { findUnique: jest.fn().mockResolvedValue(user) },
    };
    const service = new AuthService(jwt, prisma);

    await expect(
      service.login({ email: user.email, password: 'wrong-password' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
