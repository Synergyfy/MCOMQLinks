import { Module } from '@nestjs/common';
import { TrackingModule } from '../tracking/tracking.module';
import { CustomerController } from './customer.controller';
import { CustomerService } from './customer.service';
import { CustomerDataService } from './customer-data.service';

@Module({
  imports: [TrackingModule],
  controllers: [CustomerController],
  providers: [CustomerService, CustomerDataService],
  exports: [CustomerService, CustomerDataService],
})
export class CustomerModule {}
