import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { GROUP_STATUS } from '../common/domain.constants';

@Injectable()
export class GroupsService {
  constructor(private readonly prisma: PrismaService) {}

  async listPublic() {
    return this.prisma.group.findMany({
      where: { status: GROUP_STATUS.ACTIVE },
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        imageUrl: true,
        highStreet: { select: { id: true, name: true, slug: true } },
        _count: { select: { memberships: true } },
      },
      orderBy: { name: 'asc' },
    });
  }
}
