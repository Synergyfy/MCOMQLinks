import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import type { AuthenticatedUser } from '../../common/access-control';
import {
  CAMPAIGN_REQUEST_STATUS,
  canTransitionCampaignRequest,
  canTransitionContent,
  canTransitionTask,
  normalizeRole,
  TASK_STATUS,
  USER_ROLES,
} from '../../common/domain.constants';
import { BusinessScopeService } from '../../common/business-scope.service';
import {
  AdminUpdateBusinessDto,
  CreateAssignmentDto,
  CreateTaskDto,
  ReviewDecisionDto,
  ReviewTaskDto,
  SubmitTaskDto,
  UpdateAssignmentDto,
  UpdateTaskDto,
} from './dto/admin-core.dto';

@Injectable()
export class AdminCoreService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly scope: BusinessScopeService,
  ) {}

  // -------------------------------------------------------------------------
  // Businesses
  // -------------------------------------------------------------------------

  listUsers(role?: string) {
    return this.prisma.user.findMany({
      where: {
        role: role
          ? role
          : { in: ['AGENT', 'ACCOUNT_MANAGER', 'ADMIN'] },
      },
      select: { id: true, name: true, email: true, role: true },
      orderBy: { name: 'asc' },
    });
  }

  async listBusinesses(search?: string, status?: string) {    return this.prisma.businessProfile.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { contactEmail: { contains: search, mode: 'insensitive' } },
                { contactPhone: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        highStreet: true,
        user: { select: { id: true, name: true, email: true, role: true } },
        assignments: {
          where: { active: true },
          include: {
            user: { select: { id: true, name: true, email: true, role: true } },
          },
        },
        _count: {
          select: {
            products: true,
            services: true,
            promotionalItems: true,
            campaignRequests: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getBusiness(id: string) {
    const business = await this.prisma.businessProfile.findUnique({
      where: { id },
      include: {
        highStreet: true,
        user: { select: { id: true, name: true, email: true, role: true } },
        assignments: {
          include: {
            user: { select: { id: true, name: true, email: true, role: true } },
          },
        },
        products: { orderBy: { createdAt: 'desc' } },
        services: { orderBy: { createdAt: 'desc' } },
        promotionalItems: {
          include: { offerDetail: true, coupon: true },
          orderBy: { createdAt: 'desc' },
        },
        campaignRequests: { orderBy: { createdAt: 'desc' } },
        tasks: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!business) throw new NotFoundException('Business not found');
    return business;
  }

  async updateBusiness(
    user: AuthenticatedUser,
    id: string,
    dto: AdminUpdateBusinessDto,
  ) {
    const before = await this.prisma.businessProfile.findUnique({
      where: { id },
    });
    if (!before) throw new NotFoundException('Business not found');

    const updated = await this.prisma.businessProfile.update({
      where: { id },
      data: {
        ...dto,
        // Keep legacy subscriptionStatus and the new status column aligned
        // when the caller sets either one.
        ...(dto.status && !dto.subscriptionStatus
          ? { subscriptionStatus: dto.status === 'active' ? 'active' : dto.status }
          : {}),
      },
    });

    await this.audit.record({
      actor: user,
      action: 'admin.business.updated',
      entityType: 'BusinessProfile',
      entityId: id,
      businessId: id,
      before,
      after: updated,
    });

    return updated;
  }

  // -------------------------------------------------------------------------
  // Catalog review
  // -------------------------------------------------------------------------

  listProducts(status?: string) {
    return this.prisma.businessProduct.findMany({
      where: status ? { status } : undefined,
      include: { business: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  listServices(status?: string) {
    return this.prisma.businessService.findMany({
      where: status ? { status } : undefined,
      include: { business: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async setProductStatus(
    user: AuthenticatedUser,
    id: string,
    status: string,
  ) {
    const product = await this.prisma.businessProduct.findUnique({
      where: { id },
    });
    if (!product) throw new NotFoundException('Product not found');
    const updated = await this.prisma.businessProduct.update({
      where: { id },
      data: { status },
    });
    await this.notifications.create({
      userId: (
        await this.prisma.businessProfile.findUnique({
          where: { id: product.businessId },
          select: { userId: true },
        })
      )!.userId,
      type: 'approval',
      title: `Product ${status}`,
      body: `"${product.name}" was marked ${status}.`,
      link: '/dashboard/products',
    });
    await this.audit.record({
      actor: user,
      action: 'admin.product.status_changed',
      entityType: 'BusinessProduct',
      entityId: id,
      businessId: product.businessId,
      before: { status: product.status },
      after: { status },
    });
    return updated;
  }

  async setServiceStatus(
    user: AuthenticatedUser,
    id: string,
    status: string,
  ) {
    const service = await this.prisma.businessService.findUnique({
      where: { id },
    });
    if (!service) throw new NotFoundException('Service not found');
    const updated = await this.prisma.businessService.update({
      where: { id },
      data: { status },
    });
    await this.audit.record({
      actor: user,
      action: 'admin.service.status_changed',
      entityType: 'BusinessService',
      entityId: id,
      businessId: service.businessId,
      before: { status: service.status },
      after: { status },
    });
    return updated;
  }

  // -------------------------------------------------------------------------
  // Promotions and approvals
  // -------------------------------------------------------------------------

  listPromotions(status?: string, businessId?: string) {
    return this.prisma.promotionalItem.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(businessId ? { businessId } : {}),
      },
      include: {
        business: { select: { id: true, name: true } },
        offerDetail: true,
        coupon: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async decidePromotion(
    user: AuthenticatedUser,
    id: string,
    dto: ReviewDecisionDto,
  ) {
    const item = await this.prisma.promotionalItem.findUnique({
      where: { id },
      include: { business: true, coupon: true, offerDetail: true },
    });
    if (!item) throw new NotFoundException('Promotion not found');

    if (!canTransitionContent(item.status, dto.status)) {
      throw new BadRequestException(
        `Cannot move a promotion from "${item.status}" to "${dto.status}"`,
      );
    }

    const approvalStatus =
      dto.status === 'approved'
        ? 'approved'
        : dto.status === 'rejected'
          ? 'rejected'
          : 'changes_requested';

    const updated = await this.prisma.promotionalItem.update({
      where: { id },
      data: {
        status: dto.status,
        approvedAt: dto.status === 'approved' ? new Date() : item.approvedAt,
        approvedById: dto.status === 'approved' ? user.id : item.approvedById,
        rejectionReason:
          dto.status === 'rejected' ? dto.notes ?? 'Not approved' : null,
        changesRequested:
          dto.status === 'changes_required'
            ? dto.notes ?? 'Changes requested'
            : null,
      },
    });

    // Project approved offers/coupons into the legacy Offer table so the
    // Phase 0 storefront keeps serving the same content until Phase 2 moves
    // the rotator onto PromotionalItem.
    if (
      dto.status === 'approved' &&
      (item.itemType === 'OFFER' || item.itemType === 'COUPON')
    ) {
      await this.projectToLegacyOffer(item);
    }

    const pending = await this.prisma.approval.findFirst({
      where: { entityType: 'PROMOTIONAL_ITEM', entityId: id, status: 'pending' },
      orderBy: { createdAt: 'desc' },
    });

    if (pending) {
      await this.prisma.approval.update({
        where: { id: pending.id },
        data: {
          status: approvalStatus,
          reviewerId: user.id,
          decisionNotes: dto.notes,
          changesRequested:
            dto.status === 'changes_required' ? dto.notes : null,
          decidedAt: new Date(),
        },
      });
    } else {
      await this.prisma.approval.create({
        data: {
          entityType: 'PROMOTIONAL_ITEM',
          entityId: id,
          status: approvalStatus,
          reviewerId: user.id,
          decisionNotes: dto.notes,
          changesRequested:
            dto.status === 'changes_required' ? dto.notes : null,
          decidedAt: new Date(),
        },
      });
    }

    await this.notifyBusiness(
      item.businessId,
      item.preparedByAgentId,
      `Promotion ${dto.status.replace('_', ' ')}`,
      dto.notes
        ? `"${item.title}": ${dto.notes}`
        : `"${item.title}" was marked ${dto.status.replace('_', ' ')}.`,
      '/dashboard/offers',
    );

    await this.audit.record({
      actor: user,
      action: 'admin.promotion.decided',
      entityType: 'PromotionalItem',
      entityId: id,
      businessId: item.businessId,
      before: { status: item.status },
      after: { status: updated.status, notes: dto.notes },
    });

    return updated;
  }

  listApprovals(status?: string) {
    return this.prisma.approval.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  // -------------------------------------------------------------------------
  // Campaign requests
  // -------------------------------------------------------------------------

  listCampaignRequests(status?: string) {
    return this.prisma.campaignRequest.findMany({
      where: status ? { status } : undefined,
      include: { business: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async decideCampaignRequest(
    user: AuthenticatedUser,
    id: string,
    dto: ReviewDecisionDto,
  ) {
    const request = await this.prisma.campaignRequest.findUnique({
      where: { id },
      include: { business: true },
    });
    if (!request) throw new NotFoundException('Campaign request not found');

    if (!canTransitionCampaignRequest(request.status, dto.status)) {
      throw new BadRequestException(
        `Cannot move a campaign request from "${request.status}" to "${dto.status}"`,
      );
    }

    const approvalStatus =
      dto.status === 'approved'
        ? 'approved'
        : dto.status === 'rejected'
          ? 'rejected'
          : 'changes_requested';

    const updated = await this.prisma.campaignRequest.update({
      where: { id },
      data: {
        status: dto.status,
        adminNotes: dto.notes,
        reviewedById: user.id,
        decidedAt: new Date(),
      },
    });

    const pending = await this.prisma.approval.findFirst({
      where: {
        entityType: 'CAMPAIGN_REQUEST',
        entityId: id,
        status: 'pending',
      },
      orderBy: { createdAt: 'desc' },
    });
    if (pending) {
      await this.prisma.approval.update({
        where: { id: pending.id },
        data: {
          status: approvalStatus,
          reviewerId: user.id,
          decisionNotes: dto.notes,
          changesRequested:
            dto.status === 'changes_required' ? dto.notes : null,
          decidedAt: new Date(),
        },
      });
    }

    await this.notifications.create({
      userId: request.business.userId,
      type: 'campaign',
      title: `Campaign request ${dto.status.replace('_', ' ')}`,
      body: dto.notes
        ? `"${request.title}": ${dto.notes}`
        : `"${request.title}" was marked ${dto.status.replace('_', ' ')}.`,
      link: '/dashboard/campaigns',
    });

    await this.audit.record({
      actor: user,
      action: 'admin.campaign_request.decided',
      entityType: 'CampaignRequest',
      entityId: id,
      businessId: request.businessId,
      before: { status: request.status },
      after: { status: updated.status, notes: dto.notes },
    });

    return updated;
  }

  // -------------------------------------------------------------------------
  // Assignments
  // -------------------------------------------------------------------------

  listAssignments(businessId?: string) {
    return this.prisma.businessAssignment.findMany({
      where: businessId ? { businessId } : undefined,
      include: {
        business: { select: { id: true, name: true } },
        user: { select: { id: true, name: true, email: true, role: true } },
      },
      orderBy: [{ businessId: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async createAssignment(
    admin: AuthenticatedUser,
    dto: CreateAssignmentDto,
  ) {
    const [business, assignee] = await Promise.all([
      this.prisma.businessProfile.findUnique({
        where: { id: dto.businessId },
      }),
      this.prisma.user.findUnique({ where: { id: dto.userId } }),
    ]);
    if (!business) throw new NotFoundException('Business not found');
    if (!assignee) throw new NotFoundException('User not found');

    const assigneeRole = normalizeRole(assignee.role);
    if (
      assigneeRole !== dto.role &&
      !(
        dto.role === 'ACCOUNT_MANAGER' &&
        assigneeRole === USER_ROLES.ADMIN
      )
    ) {
      throw new BadRequestException(
        `User role "${assignee.role}" cannot be assigned as ${dto.role}`,
      );
    }

    if (dto.isPrimary) {
      await this.prisma.businessAssignment.updateMany({
        where: {
          businessId: dto.businessId,
          role: dto.role,
          isPrimary: true,
        },
        data: { isPrimary: false },
      });
    }

    const assignment = await this.prisma.businessAssignment.upsert({
      where: {
        businessId_userId_role: {
          businessId: dto.businessId,
          userId: dto.userId,
          role: dto.role,
        },
      },
      create: {
        businessId: dto.businessId,
        userId: dto.userId,
        role: dto.role,
        isPrimary: dto.isPrimary ?? false,
        assignedById: admin.id,
        active: true,
      },
      update: {
        active: true,
        isPrimary: dto.isPrimary ?? false,
        assignedById: admin.id,
      },
    });

    await this.notifications.create({
      userId: dto.userId,
      type: 'assignment',
      title: 'New business assignment',
      body: `You were assigned to ${business.name} as ${dto.role.replace('_', ' ')}.`,
      link: '/agent/portfolio',
    });

    await this.audit.record({
      actor: admin,
      action: 'admin.assignment.created',
      entityType: 'BusinessAssignment',
      entityId: assignment.id,
      businessId: dto.businessId,
      after: assignment,
    });

    return assignment;
  }

  async updateAssignment(
    admin: AuthenticatedUser,
    id: string,
    dto: UpdateAssignmentDto,
  ) {
    const existing = await this.prisma.businessAssignment.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('Assignment not found');

    if (dto.isPrimary) {
      await this.prisma.businessAssignment.updateMany({
        where: {
          businessId: existing.businessId,
          role: existing.role,
          isPrimary: true,
          NOT: { id },
        },
        data: { isPrimary: false },
      });
    }

    const updated = await this.prisma.businessAssignment.update({
      where: { id },
      data: { isPrimary: dto.isPrimary, active: dto.active },
    });

    await this.audit.record({
      actor: admin,
      action: 'admin.assignment.updated',
      entityType: 'BusinessAssignment',
      entityId: id,
      businessId: existing.businessId,
      before: existing,
      after: updated,
    });

    return updated;
  }

  // -------------------------------------------------------------------------
  // Tasks
  // -------------------------------------------------------------------------

  listTasks(status?: string, assignedToId?: string, businessId?: string) {
    return this.prisma.task.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(assignedToId ? { assignedToId } : {}),
        ...(businessId ? { businessId } : {}),
      },
      include: {
        business: { select: { id: true, name: true } },
        assignedTo: { select: { id: true, name: true, email: true, role: true } },
        createdBy: { select: { id: true, name: true } },
        submissions: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createTask(admin: AuthenticatedUser, dto: CreateTaskDto) {
    if (dto.assignedToId) {
      const assignee = await this.prisma.user.findUnique({
        where: { id: dto.assignedToId },
      });
      if (!assignee) throw new NotFoundException('Assignee not found');
    }

    const task = await this.prisma.task.create({
      data: {
        businessId: dto.businessId,
        assignedToId: dto.assignedToId,
        createdById: admin.id,
        title: dto.title,
        description: dto.description ?? '',
        type: dto.type ?? 'GENERAL',
        priority: dto.priority ?? 'normal',
        status: TASK_STATUS.OPEN,
        dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
      },
    });

    if (dto.assignedToId) {
      await this.notifications.create({
        userId: dto.assignedToId,
        type: 'task',
        title: 'New task assigned',
        body: dto.title,
        link: '/agent/tasks',
      });
    }

    await this.audit.record({
      actor: admin,
      action: 'admin.task.created',
      entityType: 'Task',
      entityId: task.id,
      businessId: dto.businessId,
      after: task,
    });

    return task;
  }

  async updateTask(
    admin: AuthenticatedUser,
    id: string,
    dto: UpdateTaskDto,
  ) {
    const task = await this.prisma.task.findUnique({ where: { id } });
    if (!task) throw new NotFoundException('Task not found');

    const updated = await this.prisma.task.update({
      where: { id },
      data: {
        title: dto.title,
        description: dto.description,
        assignedToId: dto.assignedToId,
        priority: dto.priority,
        dueAt: dto.dueAt ? new Date(dto.dueAt) : undefined,
        status:
          dto.status && canTransitionTask(task.status, dto.status)
            ? dto.status
            : undefined,
      },
    });

    await this.audit.record({
      actor: admin,
      action: 'admin.task.updated',
      entityType: 'Task',
      entityId: id,
      businessId: task.businessId,
      before: task,
      after: updated,
    });

    return updated;
  }

  async reviewTask(
    reviewer: AuthenticatedUser,
    id: string,
    dto: ReviewTaskDto,
  ) {
    const task = await this.prisma.task.findUnique({ where: { id } });
    if (!task) throw new NotFoundException('Task not found');
    if (task.status !== TASK_STATUS.SUBMITTED) {
      throw new BadRequestException('Only submitted tasks can be reviewed');
    }

    // Account Managers may review tasks for businesses they are assigned to.
    const reviewerRole = normalizeRole(reviewer.role);
    if (
      reviewerRole !== USER_ROLES.ADMIN &&
      reviewerRole !== USER_ROLES.ACCOUNT_MANAGER
    ) {
      throw new ForbiddenException(
        'Only an Admin or Account Manager may review submitted work',
      );
    }
    if (reviewerRole === USER_ROLES.ACCOUNT_MANAGER) {
      if (!task.businessId) {
        throw new ForbiddenException('Task is not linked to a business');
      }
      await this.scope.assertAccountManager(reviewer, task.businessId);
    }

    const nextStatus =
      dto.decision === 'approve'
        ? TASK_STATUS.COMPLETED
        : TASK_STATUS.CHANGES_REQUIRED;

    const updated = await this.prisma.task.update({
      where: { id },
      data: {
        status: nextStatus,
        reviewedById: reviewer.id,
        reviewNotes: dto.notes,
        completedAt: dto.decision === 'approve' ? new Date() : null,
      },
    });

    await this.prisma.taskSubmission.updateMany({
      where: { taskId: id, status: 'submitted' },
      data: {
        status:
          dto.decision === 'approve' ? 'approved' : 'changes_requested',
        reviewNotes: dto.notes,
        reviewedById: reviewer.id,
        reviewedAt: new Date(),
      },
    });

    if (task.assignedToId) {
      await this.notifications.create({
        userId: task.assignedToId,
        type: 'task',
        title:
          dto.decision === 'approve'
            ? 'Task approved'
            : 'Task changes requested',
        body: dto.notes ?? task.title,
        link: '/agent/tasks',
      });
    }

    await this.audit.record({
      actor: reviewer,
      action: 'admin.task.reviewed',
      entityType: 'Task',
      entityId: id,
      businessId: task.businessId,
      before: { status: task.status },
      after: { status: updated.status, notes: dto.notes },
    });

    return updated;
  }

  // Workspace-side task actions live here too so both share one state machine.

  async listWorkspaceTasks(
    user: AuthenticatedUser,
    status?: string,
  ): Promise<any[]> {
    if (this.scope.isAdmin(user)) {
      return this.listTasks(status);
    }

    if (normalizeRole(user.role) === USER_ROLES.ACCOUNT_MANAGER) {
      const assignments = await this.prisma.businessAssignment.findMany({
        where: { userId: user.id, active: true },
        select: { businessId: true },
      });
      return this.prisma.task.findMany({
        where: {
          ...(status ? { status } : {}),
          OR: [
            { assignedToId: user.id },
            { businessId: { in: assignments.map((a) => a.businessId) } },
          ],
        },
        include: {
          business: { select: { id: true, name: true } },
          submissions: { orderBy: { createdAt: 'desc' } },
        },
        orderBy: { createdAt: 'desc' },
      });
    }

    return this.prisma.task.findMany({
      where: { assignedToId: user.id, ...(status ? { status } : {}) },
      include: {
        business: { select: { id: true, name: true } },
        submissions: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async acceptTask(user: AuthenticatedUser, id: string) {
    const task = await this.findOwnTask(user, id);
    if (!canTransitionTask(task.status, TASK_STATUS.ACCEPTED)) {
      throw new BadRequestException('This task cannot be accepted');
    }
    const updated = await this.prisma.task.update({
      where: { id },
      data: { status: TASK_STATUS.ACCEPTED, acceptedAt: new Date() },
    });
    await this.audit.record({
      actor: user,
      action: 'workspace.task.accepted',
      entityType: 'Task',
      entityId: id,
      businessId: task.businessId,
      before: { status: task.status },
      after: { status: updated.status },
    });
    return updated;
  }

  async submitTask(
    user: AuthenticatedUser,
    id: string,
    dto: SubmitTaskDto,
  ) {
    const task = await this.findOwnTask(user, id);
    if (
      ![
        TASK_STATUS.ACCEPTED,
        TASK_STATUS.IN_PROGRESS,
        TASK_STATUS.CHANGES_REQUIRED,
      ].includes(task.status as any)
    ) {
      throw new BadRequestException('This task cannot be submitted');
    }
    if (!canTransitionTask(task.status, TASK_STATUS.SUBMITTED)) {
      throw new BadRequestException('Invalid status transition');
    }

    const [updated] = await this.prisma.$transaction([
      this.prisma.task.update({
        where: { id },
        data: {
          status: TASK_STATUS.SUBMITTED,
          submittedAt: new Date(),
        },
      }),
      this.prisma.taskSubmission.create({
        data: {
          taskId: id,
          submittedById: user.id,
          notes: dto.notes,
          assetUrl: dto.assetUrl,
          status: 'submitted',
        },
      }),
    ]);

    await this.audit.record({
      actor: user,
      action: 'workspace.task.submitted',
      entityType: 'Task',
      entityId: id,
      businessId: task.businessId,
      before: { status: task.status },
      after: { status: updated.status },
    });

    return updated;
  }

  private async findOwnTask(user: AuthenticatedUser, id: string) {
    const task = await this.prisma.task.findUnique({ where: { id } });
    if (!task) throw new NotFoundException('Task not found');

    if (normalizeRole(user.role) === USER_ROLES.ACCOUNT_MANAGER) {
      if (task.assignedToId === user.id) return task;
      if (task.businessId) {
        await this.scope.assertAccountManager(user, task.businessId);
        return task;
      }
    }

    if (task.assignedToId !== user.id) {
      throw new ForbiddenException('This task is not assigned to you');
    }
    return task;
  }

  // -------------------------------------------------------------------------
  // Audit
  // -------------------------------------------------------------------------

  listAuditLogs(businessId?: string, entityType?: string, limit = 200) {
    return this.prisma.auditLog.findMany({
      where: {
        ...(businessId ? { businessId } : {}),
        ...(entityType ? { entityType } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 500),
    });
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  private async projectToLegacyOffer(item: {
    id: string;
    businessId: string;
    business: { name: string };
    legacyOfferId: string | null;
    itemType: string;
    title: string;
    shortDescription: string;
    imageUrl: string | null;
    destinationUrl: string | null;
    ctaType: string;
    startDate: Date;
    endDate: Date | null;
    coupon: { code: string } | null;
    offerDetail: { redemptionInstructions: string | null } | null;
  }) {
    const data = {
      businessId: item.businessId,
      businessName: item.business.name,
      headline: item.title,
      description: item.shortDescription || item.title,
      imageUrl:
        item.imageUrl ||
        'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=600&h=400&fit=crop',
      startDate: item.startDate,
      endDate: item.endDate ?? new Date('2030-12-31T23:59:59Z'),
      ctaLabel: item.itemType === 'COUPON' ? 'Redeem Coupon' : 'Claim Offer',
      ctaType: item.ctaType,
      leadDestination: item.destinationUrl ?? '',
      redemptionCode: item.coupon?.code ?? null,
      redemptionInstructions:
        item.offerDetail?.redemptionInstructions ?? null,
      status: 'approved',
    };

    if (item.legacyOfferId) {
      await this.prisma.offer.update({
        where: { id: item.legacyOfferId },
        data,
      });
      return;
    }

    const offer = await this.prisma.offer.create({ data });
    await this.prisma.promotionalItem.update({
      where: { id: item.id },
      data: { legacyOfferId: offer.id },
    });
  }

  private async notifyBusiness(
    businessId: string,
    preparedByAgentId: string | null,
    title: string,
    body: string,
    link: string,
  ) {
    const business = await this.prisma.businessProfile.findUnique({
      where: { id: businessId },
      select: { userId: true },
    });
    const recipients = new Set<string>();
    if (business?.userId) recipients.add(business.userId);
    if (preparedByAgentId) recipients.add(preparedByAgentId);
    await this.notifications.createMany(
      [...recipients].map((userId) => ({
        userId,
        type: 'approval',
        title,
        body,
        link,
      })),
    );
  }
}
