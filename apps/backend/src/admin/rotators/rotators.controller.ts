import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { RolesGuard } from '../../auth/roles.guard';
import { Roles } from '../../auth/roles.decorator';
import { GetUser } from '../../auth/get-user.decorator';
import type { AuthenticatedUser } from '../../common/access-control';
import { RotatorsService } from './rotators.service';
import {
  AddRotatorItemDto,
  AddRotatorItemsDto,
  CreateHighStreetDto,
  PauseRotatorDto,
  PreviewRotatorDto,
  ReorderRotatorItemsDto,
  UpdateHighStreetDto,
  UpdateRotatorDto,
  UpdateRotatorItemDto,
} from './dto/rotator.dto';

@ApiTags('Admin: High Streets and Rotators')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class RotatorsController {
  constructor(private readonly rotators: RotatorsService) {}

  // High Streets ------------------------------------------------------------

  @Get('high-streets')
  listHighStreets(
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.rotators.listHighStreets(search, status);
  }

  @Post('high-streets')
  createHighStreet(
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateHighStreetDto,
  ) {
    return this.rotators.createHighStreet(user, dto);
  }

  @Get('high-streets/:id')
  getHighStreet(@Param('id') id: string) {
    return this.rotators.getHighStreet(id);
  }

  @Patch('high-streets/:id')
  updateHighStreet(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateHighStreetDto,
  ) {
    return this.rotators.updateHighStreet(user, id, dto);
  }

  @Post('high-streets/:id/rotator')
  ensureHighStreetRotator(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.rotators.ensureHighStreetRotator(user, id);
  }

  @Get('high-streets/:id/eligible-content')
  getEligibleContent(@Param('id') id: string) {
    return this.rotators.getEligibleContent(id);
  }

  // Rotators ----------------------------------------------------------------

  @Get('rotators')
  listRotators(@Query('highStreetId') highStreetId?: string) {
    return this.rotators.listRotators(highStreetId);
  }

  @Get('rotators/:id')
  getRotator(@Param('id') id: string) {
    return this.rotators.getRotator(id);
  }

  @Patch('rotators/:id')
  updateRotator(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateRotatorDto,
  ) {
    return this.rotators.updateRotator(user, id, dto);
  }

  @Post('rotators/:id/items')
  addItem(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: AddRotatorItemDto,
  ) {
    return this.rotators.addItem(user, id, dto);
  }

  @Post('rotators/:id/items/bulk')
  addItems(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: AddRotatorItemsDto,
  ) {
    return this.rotators.addItems(user, id, dto);
  }

  @Patch('rotators/:id/items/:itemId')
  updateItem(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: UpdateRotatorItemDto,
  ) {
    return this.rotators.updateItem(user, id, itemId, dto);
  }

  @Delete('rotators/:id/items/:itemId')
  removeItem(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
  ) {
    return this.rotators.removeItem(user, id, itemId);
  }

  @Post('rotators/:id/items/reorder')
  reorderItems(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ReorderRotatorItemsDto,
  ) {
    return this.rotators.reorderItems(user, id, dto);
  }

  @Post('rotators/:id/preview')
  preview(
    @Param('id') id: string,
    @Body() dto: PreviewRotatorDto,
  ) {
    return this.rotators.previewRotator(id, dto);
  }

  @Post('rotators/:id/fallback-test')
  testFallback(@Param('id') id: string) {
    return this.rotators.testFallback(id);
  }

  @Post('rotators/:id/activate')
  activate(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.rotators.activateRotator(user, id);
  }

  @Post('rotators/:id/pause')
  pause(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: PauseRotatorDto,
  ) {
    return this.rotators.pauseRotator(user, id, dto.reason);
  }

  @Post('rotators/:id/resume')
  resume(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.rotators.resumeRotator(user, id);
  }

  @Post('rotators/:id/close')
  close(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.rotators.closeRotator(user, id);
  }
}
