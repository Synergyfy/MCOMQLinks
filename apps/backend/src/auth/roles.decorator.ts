import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '../common/domain.constants';

export type { UserRole };

export const ROLES_KEY = 'roles';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
