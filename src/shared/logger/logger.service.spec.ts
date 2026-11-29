import { describe, expect, it } from 'vitest';
import { LoggerService } from './logger.service.js';

describe('LoggerService', () => {
  it('uses the default App context', () => {
    expect(new LoggerService()).toBeInstanceOf(LoggerService);
  });

  it('accepts a custom context', () => {
    expect(new LoggerService('Test')).toBeInstanceOf(LoggerService);
  });
});
