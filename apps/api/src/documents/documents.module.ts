import { Module } from '@nestjs/common';
import { CryptoModule, StorageModule } from '@exam-platform/shared';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { EmailModule } from '../email/email.module';
import { RulesEngineModule } from '../rules-engine/rules-engine.module';
import { WorkflowModule } from '../workflow/workflow.module';
import { DocumentsController, PublicSharesController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { FileStore } from './file-store';
import { FilesService } from './files.service';
import { DocumentSharesService } from './shares.service';
import { LockerService } from './locker.service';
import { LettersController, PublicLetterSignController } from './letters/letters.controller';
import { LetterCosignService } from './letters/cosign.service';
import { LettersService } from './letters/letters.service';
import { FieldAccessModule } from '../field-access/field-access.module';
import { ReverificationController } from './reverification.controller';
import { TextFilesController } from './text-files.controller';
import { ReverificationService } from './reverification.service';
import { PublishedCcaRoots } from './cca-roots.provider';
import { DSC_REVOCATION, DSC_ROOTS, OnlineRevocationChecker } from './signed-pdf';

// P05 shared pieces: the file store and pipeline, person documents (6a), letters and e-sign (6b). Payroll's documents
// keep their own table and reuse the store, the reference format, the verify page and the signing adapter (D10).
@Module({
  imports: [CryptoModule, StorageModule, EmailModule, NotificationsModule, WorkflowModule, RulesEngineModule, AuthModule, FieldAccessModule],
  controllers: [ReverificationController, DocumentsController, PublicSharesController, LettersController, PublicLetterSignController, TextFilesController],
  providers: [{ provide: DSC_ROOTS, useClass: PublishedCcaRoots }, { provide: DSC_REVOCATION, useClass: OnlineRevocationChecker }, FileStore, FilesService, DocumentsService, DocumentSharesService, LockerService, ReverificationService, LettersService, LetterCosignService],
  exports: [FileStore, FilesService, DocumentsService, ReverificationService, LettersService],
})
export class DocumentsModule {}
