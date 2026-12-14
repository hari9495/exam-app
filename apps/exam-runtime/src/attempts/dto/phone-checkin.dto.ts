import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

// Phone check-in (answer 3221): what the phone sends. Photos are data URIs (JPEG or PNG, checked by their bytes).
export class PhoneOpenDto {
  @IsString()
  @MaxLength(100)
  token!: string;
}

export class PhoneKeyDto {
  @IsString()
  @MaxLength(100)
  key!: string;
}

export class PhonePhotoDto extends PhoneKeyDto {
  @IsIn(['selfie', 'id_front', 'id_back', 'room'])
  kind!: 'selfie' | 'id_front' | 'id_back' | 'room';

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3)
  index?: number;

  @IsString()
  @MaxLength(7_200_000)
  photo!: string;
}
