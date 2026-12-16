import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CustomObjectsModule } from '../custom-objects/custom-objects.module';
import { DocumentsModule } from '../documents/documents.module';
import { RequestTypesModule } from '../request-types/request-types.module';
import { PublicWebFormsController, WebFormsController } from './web-forms.controller';
import { WebFormsService } from './web-forms.service';

// Answer 3332 (2): public web forms that send entries for a custom object or a request type, reviewed by HR.
@Module({
  imports: [AuthModule, DocumentsModule, CustomObjectsModule, RequestTypesModule],
  controllers: [WebFormsController, PublicWebFormsController],
  providers: [WebFormsService],
})
export class WebFormsModule {}
