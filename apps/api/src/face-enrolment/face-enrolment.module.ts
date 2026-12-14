import { Module } from '@nestjs/common';
import { StorageModule } from '@exam-platform/shared';
import { FaceRetentionService } from './face-retention.service';
import { PhoneCheckinPhotosService } from './phone-checkin-photos.service';
import { ID_PHOTOS } from '../assessments/integrity/id-review.service';

@Module({
  imports: [StorageModule],
  // Answer 3222: the phone check-in's transient ID photo for the ID review queue.
  providers: [FaceRetentionService, PhoneCheckinPhotosService, { provide: ID_PHOTOS, useExisting: PhoneCheckinPhotosService }],
  exports: [FaceRetentionService, PhoneCheckinPhotosService, ID_PHOTOS],
})
export class FaceEnrolmentModule {}
