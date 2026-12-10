import { ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import { BaseExceptionFilter, HttpAdapterHost } from '@nestjs/core';
import { HttpExceptionFilter } from './http-exception.filter';
import { TooManyLoginAttemptsException } from './auth/login-protection.service';

describe('HttpExceptionFilter Retry-After (W-013 F-3)', () => {
  const setHeader = jest.fn();
  const host = {
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => ({ originalUrl: '/api/v1/auth/login' }), getResponse: () => ({ setHeader }) }),
  } as unknown as ArgumentsHost;
  const filter = new HttpExceptionFilter({ httpAdapter: {} } as HttpAdapterHost);
  let superCatch: jest.SpyInstance;

  beforeEach(() => {
    setHeader.mockClear();
    superCatch = jest.spyOn(BaseExceptionFilter.prototype, 'catch').mockImplementation(() => undefined);
  });
  afterEach(() => superCatch.mockRestore());

  it('puts the wait in a Retry-After header on a sign-in lockout and keeps the body field', async () => {
    const e = new TooManyLoginAttemptsException(900);
    await filter.catch(e, host);
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '900');
    expect(superCatch).toHaveBeenCalledWith(e, host);
    expect(e.getResponse()).toMatchObject({ statusCode: 429, retryAfterSeconds: 900 });
  });

  it('rounds a part second up so the header is never 0', async () => {
    await filter.catch(new TooManyLoginAttemptsException(0.2), host);
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '1');
  });

  it('adds no header to other errors, including other 429s', async () => {
    await filter.catch(new HttpException('slow down', HttpStatus.TOO_MANY_REQUESTS), host);
    await filter.catch(new HttpException('bad', HttpStatus.BAD_REQUEST), host);
    expect(setHeader).not.toHaveBeenCalled();
  });
});
