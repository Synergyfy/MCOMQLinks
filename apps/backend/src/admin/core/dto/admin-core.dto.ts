import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ASSIGNMENT_ROLE_LIST } from '../../../common/domain.constants';

export class AdminUpdateBusinessDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ enum: ['active', 'suspended', 'pending', 'archived'] })
  @IsIn(['active', 'suspended', 'pending', 'archived'])
  @IsOptional()
  status?: string;

  @ApiPropertyOptional({ enum: ['active', 'suspended', 'pending'] })
  @IsIn(['active', 'suspended', 'pending'])
  @IsOptional()
  subscriptionStatus?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  highStreetId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  borough?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  city?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  postcode?: string;
}

export class ReviewDecisionDto {
  @ApiProperty({ enum: ['approved', 'rejected', 'changes_required'] })
  @IsIn(['approved', 'rejected', 'changes_required'])
  status: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateAssignmentDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  businessId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  userId: string;

  @ApiProperty({ enum: ASSIGNMENT_ROLE_LIST })
  @IsIn(ASSIGNMENT_ROLE_LIST)
  role: string;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  isPrimary?: boolean;
}

export class UpdateAssignmentDto {
  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  isPrimary?: boolean;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  active?: boolean;
}

export class CreateTaskDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  businessId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  assignedToId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  type?: string;

  @ApiPropertyOptional({ enum: ['low', 'normal', 'high', 'urgent'] })
  @IsIn(['low', 'normal', 'high', 'urgent'])
  @IsOptional()
  priority?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  dueAt?: string;
}

export class UpdateTaskDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  title?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  assignedToId?: string;

  @ApiPropertyOptional()
  @IsIn(['low', 'normal', 'high', 'urgent'])
  @IsOptional()
  priority?: string;

  @ApiPropertyOptional()
  @IsDateString()
  @IsOptional()
  dueAt?: string;

  @ApiPropertyOptional()
  @IsIn(['cancelled'])
  @IsOptional()
  status?: string;
}

export class SubmitTaskDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  assetUrl?: string;
}

export class ReviewTaskDto {
  @ApiProperty({ enum: ['approve', 'changes_requested'] })
  @IsIn(['approve', 'changes_requested'])
  decision: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;
}
