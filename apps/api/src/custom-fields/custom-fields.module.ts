import { Module } from '@nestjs/common';
import { CryptoModule } from '@exam-platform/shared';
import { CustomFieldsConfigController } from './custom-fields-config.controller';
import { CustomFieldsService } from './custom-fields.service';

@Module({
  imports: [CryptoModule],
  controllers: [CustomFieldsConfigController],
  providers: [CustomFieldsService],
  exports: [CustomFieldsService],
})
export class CustomFieldsModule {}
