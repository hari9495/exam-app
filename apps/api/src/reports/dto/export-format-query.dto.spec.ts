import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ExportFormatQueryDto } from './export-format-query.dto';

// W-022: exporting the chosen people sends invitationIds; the whitelist pipe refused the request before.
const check = (q: Record<string, string>) => validate(plainToInstance(ExportFormatQueryDto, q), { whitelist: true, forbidNonWhitelisted: true });
const id = '3bb28124-704a-4ef6-ad45-e1746571aa4e';

describe('ExportFormatQueryDto', () => {
  it('accepts a format with or without the chosen people', async () => {
    expect(await check({ format: 'csv' })).toHaveLength(0);
    expect(await check({ format: 'csv', invitationIds: `${id},${id}` })).toHaveLength(0);
  });

  it('negative: refuses a bad format or a list that is not ids', async () => {
    expect((await check({ format: 'doc' })).length).toBeGreaterThan(0);
    expect((await check({ format: 'csv', invitationIds: "x' OR 1=1" })).length).toBeGreaterThan(0);
  });
});
