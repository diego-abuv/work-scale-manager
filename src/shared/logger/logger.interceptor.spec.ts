import { CallHandler, ExecutionContext } from '@nestjs/common';
import {
  firstValueFrom,
  lastValueFrom,
  Observable,
  of,
  throwError,
} from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoggerService } from './logger.service.js';
import { LogInterceptor } from './logger.interceptor.js';

interface RequestStub {
  method: string;
  url: string;
  ip?: string;
  socket?: { remoteAddress?: string };
}

function createContext(
  request: RequestStub,
  statusCode = 200,
): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => ({ statusCode }),
    }),
  } as unknown as ExecutionContext;
}

function createHandler(observable: Observable<unknown>): CallHandler {
  return { handle: () => observable };
}

describe('LogInterceptor', () => {
  const logger = {
    log: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };
  let interceptor: LogInterceptor;

  beforeEach(() => {
    vi.clearAllMocks();
    interceptor = new LogInterceptor(logger as unknown as LoggerService);
  });

  it('logs successful requests', async () => {
    const context = createContext(
      { method: 'GET', url: '/companies', ip: '127.0.0.1' },
      201,
    );

    await firstValueFrom(
      interceptor.intercept(context, createHandler(of('ok'))),
    );

    expect(logger.log).toHaveBeenCalledWith(
      expect.stringContaining('GET /companies 201'),
    );
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('logs client errors as warnings', async () => {
    const context = createContext(
      { method: 'GET', url: '/companies/x', ip: '127.0.0.1' },
      404,
    );

    await firstValueFrom(
      interceptor.intercept(context, createHandler(of('ok'))),
    );

    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('GET /companies/x 404'),
    );
  });

  it('logs server errors as errors', async () => {
    const context = createContext(
      { method: 'POST', url: '/companies', ip: '127.0.0.1' },
      200,
    );

    await expect(
      lastValueFrom(
        interceptor.intercept(
          context,
          createHandler(throwError(() => ({ status: 500, message: 'boom' }))),
        ),
      ),
    ).rejects.toEqual({ status: 500, message: 'boom' });

    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining('POST /companies 500'),
    );
  });

  it('logs client error statuses from thrown errors as warnings', async () => {
    const context = createContext(
      { method: 'PATCH', url: '/companies/x', ip: '127.0.0.1' },
      200,
    );

    await expect(
      lastValueFrom(
        interceptor.intercept(
          context,
          createHandler(throwError(() => ({ status: 400 }))),
        ),
      ),
    ).rejects.toEqual({ status: 400 });

    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('PATCH /companies/x 400'),
    );
  });

  it('defaults unknown thrown errors to 500 and empty message', async () => {
    const context = createContext(
      { method: 'DELETE', url: '/companies/x', ip: '127.0.0.1' },
      200,
    );

    await expect(
      lastValueFrom(
        interceptor.intercept(context, createHandler(throwError(() => ({})))),
      ),
    ).rejects.toEqual({});

    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining('DELETE /companies/x 500'),
    );
  });

  it('falls back to the socket remote address', async () => {
    const context = createContext({
      method: 'GET',
      url: '/health',
      socket: { remoteAddress: '10.0.0.2' },
    });

    await firstValueFrom(interceptor.intercept(context, createHandler(of(1))));

    expect(logger.log).toHaveBeenCalledWith(
      expect.stringContaining('[10.0.0.2]'),
    );
  });

  it('falls back to unknown when no ip is available', async () => {
    const context = createContext({ method: 'GET', url: '/health' });

    await firstValueFrom(interceptor.intercept(context, createHandler(of(1))));

    expect(logger.log).toHaveBeenCalledWith(
      expect.stringContaining('[unknown]'),
    );
  });
});
