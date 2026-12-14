import { IsUUID } from 'class-validator';

export class BookSlotDto {
  @IsUUID()
  slotId!: string;
}
