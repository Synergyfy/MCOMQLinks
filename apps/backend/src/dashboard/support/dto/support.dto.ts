import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { SUPPORT_THREAD_STATUSES } from '../../../common/domain.constants';

export class CreateSupportMessageDto {
  @IsString()
  @IsNotEmpty()
  text: string;

  @IsString()
  @IsNotEmpty()
  sender: 'user' | 'agent';

  @IsString()
  @IsOptional()
  time?: string;
}

export class SupportMessageDto {
  id: string;
  text: string;
  sender: string;
  time: string;
  userId?: string;
  createdAt: Date;
}

export class CreateSupportThreadDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  subject: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  message: string;
}

export class CreateSupportReplyDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  text: string;
}

export class UpdateSupportThreadStatusDto {
  @IsIn(SUPPORT_THREAD_STATUSES)
  status: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  reason?: string;
}
