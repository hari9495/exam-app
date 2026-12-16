import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, IsUUID, Length, Matches, MaxLength } from 'class-validator';

// Answer 3303 (7) petty cash request bodies. Amounts travel as decimal strings.
const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const MONEY = /^\d{1,12}(\.\d{1,2})?$/;

export class PettyBoxDto {
  @IsString()
  @trim()
  @Length(2, 80, { message: 'Name the box, e.g. Pune office.' })
  name!: string;

  @IsUUID()
  holderEmployeeId!: string;
}

export class PettyTopUpDto {
  @Matches(MONEY, { message: 'Enter the amount, for example 5000.' })
  amount!: string;

  @IsOptional()
  @IsString()
  @trim()
  @MaxLength(300)
  note?: string;
}

export class PettyDecideDto {
  @IsIn(['approve', 'reject'])
  decision!: 'approve' | 'reject';

  @IsOptional()
  @IsString()
  @trim()
  @MaxLength(300)
  note?: string;
}

export class PettySpendDto {
  @Matches(MONEY, { message: 'Enter the amount, for example 250.' })
  amount!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Enter the date of the bill.' })
  onDate!: string;

  @IsString()
  @Length(1, 40)
  categoryCode!: string;

  @IsString()
  @trim()
  @Length(3, 300, { message: 'Say what it was for.' })
  description!: string;
}

export class PettyReconcileDto {
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  period!: string;

  @Matches(MONEY, { message: 'Enter the cash counted in the box.' })
  counted!: string;

  @IsOptional()
  @IsString()
  @trim()
  @MaxLength(500)
  reason?: string;
}
