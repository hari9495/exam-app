import { ConflictException } from '@nestjs/common';
import { issueEach } from './bulk-issue';

describe('the shared bulk letter loop', () => {
  it('issues each item; a refusal keeps its message, anything else a plain one, and the rest still go', async () => {
    const warn = jest.fn();
    const out = await issueEach(['a', 'b', 'c'], async (x) => {
      if (x === 'a') throw new ConflictException('Already has its letter.');
      if (x === 'b') throw new Error('disk full at /secret/path');
    }, { warn } as never);
    expect(out).toEqual({ issued: 1, failed: [{ item: 'a', message: 'Already has its letter.' }, { item: 'b', message: 'The letter could not be made.' }] });
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
