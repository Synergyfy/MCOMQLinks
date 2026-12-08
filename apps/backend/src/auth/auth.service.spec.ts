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

  it('issues a fresh token pair for a valid refresh token', async () => {
    const user = await buildUser('BUSINESS');
    const refreshJwt: any = {
      sign: jest.fn().mockReturnValue('refreshed-token'),
      verify: jest.fn().mockReturnValue({
        sub: user.id,
        email: user.email,
        role: user.role,
        type: 'refresh',
      }),
    };
    const prisma: any = {
      user: { findUnique: jest.fn().mockResolvedValue(user) },
    };
    const service = new AuthService(refreshJwt, prisma);

    const result = await service.refresh('valid-refresh-token');

    expect(result.access_token).toBe('refreshed-token');
    expect(result.refresh_token).toBe('refreshed-token');
  });

  it('rejects an access token presented as a refresh token', async () => {
    const refreshJwt: any = {
      sign: jest.fn(),
      verify: jest.fn().mockReturnValue({
        sub: 'user-1',
        email: 'user@example.com',
        role: 'BUSINESS',
      }),
    };
    const prisma: any = {
      user: { findUnique: jest.fn() },
    };
    const service = new AuthService(refreshJwt, prisma);

    await expect(service.refresh('access-token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects an expired or invalid refresh token', async () => {
    const refreshJwt: any = {
      sign: jest.fn(),
      verify: jest.fn().mockImplementation(() => {
        throw new Error('jwt expired');
      }),
    };
    const prisma: any = {
      user: { findUnique: jest.fn() },
    };
    const service = new AuthService(refreshJwt, prisma);

    await expect(service.refresh('expired-token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
