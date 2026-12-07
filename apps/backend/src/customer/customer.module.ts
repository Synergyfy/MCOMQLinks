import { Module } from '@nestjs/common';
import { TrackingModule } from '../tracking/tracking.module';
import { CustomerController } from './customer.controller';
import { CustomerService } from './customer.service';
import { CustomerCouponsService } from './customer-coupons.service';
import { CustomerDataService } from './customer-data.service';

@Module({
  imports: [TrackingModule],
  controllers: [CustomerController],
  providers: [CustomerService, CustomerCouponsService, CustomerDataService],
  exports: [CustomerService, CustomerCouponsService, CustomerDataService],
})
export class CustomerModule {}
