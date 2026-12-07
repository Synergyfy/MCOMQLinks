import { USER_ROLES, type UserRole } from './domain.constants';

export interface AuthenticatedUser {
  id: string;
  role: string;
  name?: string | null;
}

export function isAdmin(user: AuthenticatedUser): boolean {
  return user?.role === USER_ROLES.ADMIN;
}

export function hasRole(
  user: AuthenticatedUser,
  ...roles: UserRole[]
): boolean {
  return roles.includes(user?.role as UserRole);
}
